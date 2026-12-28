import { Alert, Box, Button, Card, CardContent, CardHeader, Stack, Switch, Typography } from '@mui/material';
import { useId } from 'react';
import { ApiError } from '../api/client';
import {
  useDevicePush,
  useDisableDevicePush,
  useEnableDevicePush,
  useNotificationSettings,
  useSendTestNotification,
  useUpdateNotificationConsent,
} from '../api/queries';
import type { NotificationConsent, NotificationSettingsResponse, NotificationType } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { EmptyState, ErrorAlert, PageHeader } from '../components/common';
import { useNotify } from '../components/Notifier';
import { CardSkeleton, RowsSkeleton, SkeletonArea } from '../components/skeletons';
import { isPushSupported, testResultView } from '../lib/push';

const PREPARING = '알림 기능을 준비 중이에요';

const TYPE_TEXT: Record<NotificationType, { label: string; description: string }> = {
  EX_DIVIDEND: {
    label: '배당락일 전날',
    description: '보유 종목의 배당락일 전 거래일에 알려요. 배당을 받으려면 이날까지 사야 해요. 지금 수량으로 받을 세후 금액도 보여요.',
  },
  DIVIDEND_PAID: {
    label: '배당 지급일',
    description: '지급 예정일에 받을 세후 금액을 알려요. 입금을 확인한 것은 아니고, 미국 주식은 더 늦게 들어올 수 있어요.',
  },
  DIVIDEND_CUT: {
    label: '배당 감소',
    description: '보유 종목의 배당이 평소보다 10% 이상 줄면 알려요.',
  },
  BATCH_FAILED: {
    label: '배치 실패',
    description: '데이터 수집 작업이 실패하면 알려요. (관리자)',
  },
};

/** 알림 설정: 이 브라우저의 푸시 등록(기기)과 알림 종류별 동의(계정) */
export function NotificationsPage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useNotificationSettings();
  // 알림 API가 아직 없는 서버(배포 순서 차이)
  const missingApi = error instanceof ApiError && error.status === 404;

  return (
    <>
      <PageHeader title="알림 설정" subtitle="배당 일정과 배당 감소를 휴대폰·컴퓨터 알림으로 받아요." />
      <Box sx={{ maxWidth: 720 }}>
        {isLoading ? (
          <SkeletonArea label="알림 설정">
            <Stack spacing={3}>
              {[2, 3].map((rows) => (
                <CardSkeleton key={rows}>
                  <RowsSkeleton rows={rows} />
                </CardSkeleton>
              ))}
            </Stack>
          </SkeletonArea>
        ) : missingApi ? (
          <Card>
            <EmptyState title={PREPARING} description="준비가 끝나면 여기에서 켤 수 있어요." />
          </Card>
        ) : error ? (
          <ErrorAlert error={error} onRetry={() => refetch()} />
        ) : (
          data && (
            <Stack spacing={3}>
              {!data.enabled && (
                <Alert severity="info">
                  {PREPARING}. 받을 알림은 미리 골라 둘 수 있고, 준비가 끝나면 기기 알림을 켜 주세요.
                </Alert>
              )}
              {user && <DeviceCard userId={user.id} settings={data} />}
              <ConsentCard types={data.types} />
            </Stack>
          )
        )}
      </Box>
    </>
  );
}

function DeviceCard({ userId, settings }: { userId: number; settings: NotificationSettingsResponse }) {
  const notify = useNotify();
  const supported = isPushSupported();
  const { data: on = false, isLoading } = useDevicePush(userId);
  const enable = useEnableDevicePush(userId);
  const disable = useDisableDevicePush(userId);
  const test = useSendTestNotification();
  const denied = supported && Notification.permission === 'denied';
  const busy = isLoading || enable.isPending || disable.isPending;
  // 끄기는 언제나 할 수 있고, 켜기는 서버와 브라우저가 모두 가능할 때만
  const canTurnOn = supported && !denied && settings.enabled && !!settings.publicKey;
  const result = test.data && testResultView(test.data);

  const toggle = (next: boolean) => {
    test.reset();
    if (!next) {
      disable.mutate(undefined, {
        onSuccess: () => notify('이 기기의 알림을 껐어요.'),
        onError: (e) => notify(e.message, 'error'),
      });
      return;
    }
    if (!settings.publicKey) return;
    enable.mutate(settings.publicKey, {
      onSuccess: (permission) => {
        if (permission === 'granted') notify('이 기기에서 알림을 켰어요.');
        else if (permission === 'default') notify('알림을 허용해야 켤 수 있어요.', 'info');
      },
      // 브라우저가 내는 영어 오류 대신 안내 문구를 보인다
      onError: (e) =>
        notify(e instanceof ApiError ? e.message : '알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.', 'error'),
    });
  };

  return (
    <Card>
      <CardHeader title="이 기기" slotProps={{ title: { variant: 'h6' } }} />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          <SwitchRow
            label="이 기기에서 알림 받기"
            description="지금 쓰는 브라우저에만 적용돼요. 알림을 받을 기기마다 켜 주세요."
            checked={on}
            disabled={busy || (!on && !canTurnOn)}
            onChange={toggle}
          />
          {!supported && <Alert severity="warning">이 브라우저는 알림을 지원하지 않아요.</Alert>}
          {denied && (
            <Alert severity="warning">
              알림이 차단되어 있어요. 주소창 옆 사이트 설정(홈 화면 앱은 기기 설정의 알림)에서 허용한 뒤 새로고침해
              주세요.
            </Alert>
          )}
          <Box>
            <Button
              variant="outlined"
              onClick={() => test.mutate()}
              disabled={!settings.enabled}
              loading={test.isPending}
            >
              시험 알림 보내기
            </Button>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              알림을 켠 내 모든 기기에 보내요.
            </Typography>
          </Box>
          {result && <Alert severity={result.severity}>{result.message}</Alert>}
          {test.error && <ErrorAlert error={test.error} />}
          <Typography variant="caption" color="text.secondary">
            iPhone·iPad는 Safari 공유 버튼의 "홈 화면에 추가"로 설치한 앱에서만 받을 수 있어요. 잠금 화면에 종목
            이름과 배당 금액이 보일 수 있어요. 로그아웃하면 이 기기의 알림은 꺼져요.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

function ConsentCard({ types }: { types: NotificationConsent[] }) {
  return (
    <Card>
      <CardHeader
        title="받을 알림"
        subheader="계정에 저장돼요. 배당 알림은 아침 8시 30분(한국 시간)에 보내요."
        slotProps={{ title: { variant: 'h6' }, subheader: { variant: 'body2' } }}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          {types.map((consent) => (
            <ConsentRow key={consent.type} consent={consent} />
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

function ConsentRow({ consent }: { consent: NotificationConsent }) {
  const notify = useNotify();
  const update = useUpdateNotificationConsent();
  // 서버에 새 종류가 먼저 생기면 코드 그대로 보인다
  const text = TYPE_TEXT[consent.type] ?? { label: consent.type, description: '' };

  return (
    <SwitchRow
      label={text.label}
      description={text.description}
      checked={consent.agreed}
      disabled={update.isPending}
      onChange={(agreed) =>
        update.mutate(
          { type: consent.type, agreed },
          {
            onSuccess: () => notify(`${text.label} 알림을 ${agreed ? '받기로' : '받지 않기로'} 저장했어요.`),
            onError: (e) => notify(e.message, 'error'),
          },
        )
      }
    />
  );
}

/** 왼쪽에 이름·설명, 오른쪽에 스위치. 좁은 화면에서는 설명만 줄바꿈한다 */
function SwitchRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography id={`${id}-label`} sx={{ fontWeight: 600 }}>
          {label}
        </Typography>
        <Typography id={`${id}-description`} variant="body2" color="text.secondary">
          {description}
        </Typography>
      </Box>
      <Switch
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        slotProps={{
          input: { 'aria-labelledby': `${id}-label`, 'aria-describedby': `${id}-description` },
        }}
      />
    </Stack>
  );
}
