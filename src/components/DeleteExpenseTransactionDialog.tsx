import { Alert } from '@mui/material';
import { useDeleteExpenseTransaction } from '../api/queries';
import type { ExpenseTransaction } from '../api/types';
import { formatKrw, formatOccurredAt } from '../lib/format';
import { KeyValue } from './common';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';

/** 저장된 지출 거래 한 건 삭제 확인. 같은 기간 파일을 다시 등록하면 이 거래도 다시 들어온다 */
export function DeleteExpenseTransactionDialog({
  transaction,
  onClose,
}: {
  transaction: ExpenseTransaction | null;
  onClose: () => void;
}) {
  const remove = useDeleteExpenseTransaction();

  return (
    <ConfirmDeleteDialog
      target={transaction}
      title="지출 거래 삭제"
      description="저장된 지출 거래를 삭제합니다. 월별 합계와 세금 적립 채우기에서도 빠집니다."
      details={(t) => (
        <>
          <KeyValue label="일시" value={formatOccurredAt(t.occurredAt)} />
          <KeyValue label="내용" value={t.content || '-'} />
          <KeyValue label="금액" value={formatKrw(t.amount)} />
        </>
      )}
      notice={() => <Alert severity="info">같은 기간 파일을 다시 등록하면 이 거래도 다시 들어옵니다.</Alert>}
      mutation={remove}
      run={(t, options) => remove.mutate(t.id, options)}
      successMessage={(t) => `${formatOccurredAt(t.occurredAt)} ${t.content || t.category} 거래를 삭제했습니다.`}
      onClose={onClose}
    />
  );
}
