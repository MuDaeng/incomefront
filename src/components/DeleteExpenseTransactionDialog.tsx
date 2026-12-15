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
import { useDeleteExpenseTransaction } from '../api/queries';
import type { ExpenseTransaction } from '../api/types';
import { formatKrw, formatOccurredAt } from '../lib/format';
import { KeyValue } from './common';
import { useNotify } from './Notifier';

/** 저장된 지출 거래 한 건 삭제 확인. 같은 기간 파일을 다시 등록하면 이 거래도 다시 들어온다 */
export function DeleteExpenseTransactionDialog({
  transaction,
  onClose,
}: {
  transaction: ExpenseTransaction | null;
  onClose: () => void;
}) {
  const notify = useNotify();
  const remove = useDeleteExpenseTransaction();

  const close = () => {
    if (remove.isPending) return;
    remove.reset();
    onClose();
  };

  const submit = () => {
    if (!transaction) return;
    remove.mutate(transaction.id, {
      onSuccess: () => {
        notify(`${formatOccurredAt(transaction.occurredAt)} ${transaction.content || transaction.category} 거래를 삭제했습니다.`);
        remove.reset();
        onClose();
      },
    });
  };

  return (
    <Dialog open={!!transaction} onClose={close} fullWidth maxWidth="xs">
      {transaction && (
        <>
          <DialogTitle>지출 거래 삭제</DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              <DialogContentText>저장된 지출 거래를 삭제합니다. 월별 합계와 세금 적립 채우기에서도 빠집니다.</DialogContentText>
              <Stack sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
                <KeyValue label="일시" value={formatOccurredAt(transaction.occurredAt)} />
                <KeyValue label="내용" value={transaction.content || '-'} />
                <KeyValue label="금액" value={formatKrw(transaction.amount)} />
              </Stack>
              <Alert severity="info">같은 기간 파일을 다시 등록하면 이 거래도 다시 들어옵니다.</Alert>
              {remove.error && (
                <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
                  {remove.error.message}
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={close} color="inherit" disabled={remove.isPending}>
              취소
            </Button>
            <Button variant="contained" color="error" onClick={submit} loading={remove.isPending}>
              삭제
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
