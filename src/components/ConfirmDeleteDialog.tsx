import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
} from '@mui/material';
import type { ReactNode } from 'react';
import { useNotify } from './Notifier';

/**
 * 삭제 확인 대화상자 공통 골격. target이 null이면 닫힌다.
 * 안내 문구 → 회색 상세 박스(details가 있을 때) → 추가 안내(Alert) → 오류 Alert → 취소·삭제 순서다.
 * 삭제에 성공하면 성공 알림을 띄우고 mutation을 reset한 뒤 닫는다.
 */
export function ConfirmDeleteDialog<T>({
  target,
  title,
  description,
  details,
  notice,
  mutation,
  run,
  successMessage,
  onClose,
  onDeleted,
}: {
  target: T | null;
  title: string;
  /** 안내 문구. target에 따라 달라지면 함수로 넘긴다 */
  description: ReactNode | ((target: T) => ReactNode);
  /** 회색 박스 안에 들어갈 KeyValue 목록. 생략하면 박스를 그리지 않는다 */
  details?: (target: T) => ReactNode;
  /** 상세 박스 아래 추가 안내(Alert). 필요 없으면 생략 */
  notice?: (target: T) => ReactNode;
  mutation: { isPending: boolean; error: Error | null; reset: () => void };
  /** 삭제 요청을 보낸다. 성공하면 options.onSuccess를 호출해야 한다 */
  run: (target: T, options: { onSuccess: () => void }) => void;
  successMessage: (target: T) => string;
  onClose: () => void;
  /** 닫은 뒤 호출 */
  onDeleted?: () => void;
}) {
  const notify = useNotify();

  const close = () => {
    if (mutation.isPending) return;
    mutation.reset();
    onClose();
  };

  const submit = () => {
    if (!target) return;
    run(target, {
      onSuccess: () => {
        notify(successMessage(target));
        mutation.reset();
        onClose();
        onDeleted?.();
      },
    });
  };

  return (
    <Dialog open={target !== null} onClose={close} fullWidth maxWidth="xs">
      {target !== null && (
        <>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              <DialogContentText>
                {typeof description === 'function' ? description(target) : description}
              </DialogContentText>
              {details && <Stack sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>{details(target)}</Stack>}
              {notice?.(target)}
              {mutation.error && (
                <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
                  {mutation.error.message}
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={close} color="inherit" disabled={mutation.isPending}>
              취소
            </Button>
            <Button variant="contained" color="error" onClick={submit} loading={mutation.isPending}>
              삭제
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
