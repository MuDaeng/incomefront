import { Alert } from '@mui/material';
import { useDeletePurchase } from '../api/queries';
import type { PurchaseHistoryItem, SecurityInfo } from '../api/types';
import { formatDate, formatPrice, formatQuantity } from '../lib/format';
import { purchaseView } from '../lib/stockSplit';
import { KeyValue } from './common';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';

/** 오등록한 매수분 삭제 확인. 매도된 매수분도 삭제할 수 있다 */
export function DeletePurchaseDialog({
  security,
  purchase,
  isLast,
  onClose,
  onDeleted,
}: {
  security: SecurityInfo;
  purchase: PurchaseHistoryItem | null;
  /** 이 종목의 마지막 매수분이면 삭제 후 보유 종목에서도 빠진다 */
  isLast: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const remove = useDeletePurchase();

  return (
    <ConfirmDeleteDialog
      target={purchase}
      title="매수 내역 삭제"
      description="잘못 등록한 매수 내역을 삭제합니다. 삭제하면 되돌릴 수 없습니다."
      details={(p) => (
        <>
          <KeyValue label="종목" value={security.name} />
          <KeyValue label="매수일" value={`${formatDate(p.purchaseDate)} #${p.sequence}`} />
          <KeyValue label="매수 단가" value={formatPrice(purchaseView(p).price, security.currency)} />
          <KeyValue label="수량" value={`${formatQuantity(purchaseView(p).amount)}주`} />
          {p.saleDate && <KeyValue label="매도일" value={formatDate(p.saleDate)} />}
        </>
      )}
      notice={(p) => (
        <>
          {p.saleDate && <Alert severity="warning">매도 기록도 함께 삭제됩니다.</Alert>}
          {isLast && (
            <Alert severity="info">이 종목의 마지막 매수 내역이라 통합잔고의 보유 종목에서도 빠집니다.</Alert>
          )}
        </>
      )}
      mutation={remove}
      run={(p, options) =>
        remove.mutate({ securityId: security.id, purchaseDate: p.purchaseDate, sequence: p.sequence }, options)
      }
      successMessage={(p) => `${formatDate(p.purchaseDate)} 매수 내역을 삭제했습니다.`}
      onClose={onClose}
      onDeleted={onDeleted}
    />
  );
}
