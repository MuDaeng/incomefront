import { Box, Button, Card, CardContent, Chip, Grid, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import { type ReactNode, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useDividendForecast, useDividendGoal, useUpdateDividendGoal } from '../api/queries';
import { forecastError, goalProgress } from '../lib/dividendForecast';
import { formatKrw, formatPercent } from '../lib/format';
import { ErrorAlert, KeyValue } from './common';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { DividendGoalDialog } from './DividendGoalDialog';
import { SkeletonArea } from './skeletons';

/** 배당금 페이지의 예상 탭 (대시보드 카드에서 목표를 설정·수정하러 가는 곳) */
const FORECAST_TAB_PATH = '/dividends?tab=forecast';

/**
 * 월 배당 목표와 달성률. 목표는 전체 계좌 기준이라 계좌 필터와 상관없이 전체 예상 배당으로 계산한다.
 * 목표가 있을 때만 예상 배당을 부른다. editable이면 여기서 설정·수정·삭제하고(예상 탭),
 * 아니면 예상 탭으로 안내한다(대시보드).
 */
export function DividendGoalCard({ editable = false }: { editable?: boolean }) {
  const goal = useDividendGoal();
  const amount = goal.data?.monthlyAmount ?? null;
  const forecast = useDividendForecast(undefined, amount !== null);
  const remove = useUpdateDividendGoal();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  if (goal.isLoading) {
    return (
      <GoalFrame>
        <SkeletonArea label="월 배당 목표">
          <Skeleton width="60%" sx={{ maxWidth: 320 }} />
        </SkeletonArea>
      </GoalFrame>
    );
  }
  if (goal.error) {
    // 목표 API가 아직 없는 서버(배포 전)에서는 카드를 숨긴다
    if (goal.error instanceof ApiError && goal.error.status === 404) return null;
    return (
      <GoalFrame>
        <ErrorAlert error={goal.error} onRetry={() => goal.refetch()} />
      </GoalFrame>
    );
  }

  const editProps = editable
    ? { onClick: () => setEditing(true) }
    : { component: RouterLink, to: FORECAST_TAB_PATH };
  const progress = amount !== null && forecast.data ? goalProgress(forecast.data.afterTaxMonthlyAverage, amount) : null;

  return (
    <GoalFrame>
      {amount === null ? (
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            월 배당 목표를 정하면 달성률을 볼 수 있어요.
          </Typography>
          <Button size="small" {...editProps}>
            목표 정하기
          </Button>
        </Stack>
      ) : (
        <>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="h6" component="h2">
              월 배당 목표
            </Typography>
            <Stack direction="row" spacing={0.5}>
              <Button size="small" {...editProps}>
                {editable ? '수정' : '목표 수정'}
              </Button>
              {editable && (
                <Button size="small" color="error" onClick={() => setDeleting(amount)}>
                  삭제
                </Button>
              )}
            </Stack>
          </Stack>

          {forecast.isLoading ? (
            <SkeletonArea label="달성률">
              <Skeleton width="40%" sx={{ maxWidth: 200, fontSize: '1.5rem' }} />
              <Skeleton variant="rounded" height={10} sx={{ my: 1 }} />
              <Skeleton width="60%" sx={{ maxWidth: 320 }} />
            </SkeletonArea>
          ) : forecast.error || !progress ? (
            <Box sx={{ mt: 1 }}>
              <Box sx={{ mb: 1, maxWidth: 360 }}>
                <KeyValue label="한 달 목표" value={formatKrw(amount)} />
              </Box>
              <ErrorAlert error={forecastError(forecast.error)} onRetry={() => forecast.refetch()} />
            </Box>
          ) : (
            <>
              <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center' }}>
                <Typography variant="h5" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  달성률 {formatPercent(progress.percent, 1)}
                </Typography>
                {progress.reached && <Chip size="small" color="primary" label="목표 달성" />}
              </Stack>
              <LinearProgress
                variant="determinate"
                value={Math.min(100, progress.percent)}
                aria-label="목표 달성률"
                sx={{ my: 1.5, height: 10, borderRadius: 5 }}
              />
              <Grid container columnSpacing={4}>
                <Grid size={{ xs: 12, md: 4 }}>
                  <KeyValue label="한 달 목표" value={formatKrw(amount)} />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <KeyValue label="예상 월평균 (세후)" value={formatKrw(forecast.data?.afterTaxMonthlyAverage)} />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <KeyValue
                    label={progress.reached && progress.difference > 0 ? '넘는 금액' : '모자라는 금액'}
                    value={formatKrw(progress.difference)}
                  />
                </Grid>
              </Grid>
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
                전체 계좌 기준 · 이번 달부터 12개월 예상 배당의 세후 월평균
              </Typography>
            </>
          )}
        </>
      )}

      {editing && <DividendGoalDialog current={amount} onClose={() => setEditing(false)} />}
      <ConfirmDeleteDialog
        target={deleting}
        title="월 배당 목표 삭제"
        description="월 배당 목표를 삭제합니다. 예상 배당은 그대로 남아요."
        details={(target) => <KeyValue label="한 달 목표" value={formatKrw(target)} />}
        mutation={remove}
        run={(_, options) => remove.mutate({ monthlyAmount: null }, options)}
        successMessage={() => '월 배당 목표를 삭제했습니다.'}
        onClose={() => setDeleting(null)}
      />
    </GoalFrame>
  );
}

function GoalFrame({ children }: { children: ReactNode }) {
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
