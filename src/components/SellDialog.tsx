import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Stack,
  TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { Dayjs } from 'dayjs';
import { useState } from 'react';
import { useSellBalance } from '../api/queries';
import type { PurchaseHistoryItem, SecurityInfo, StockSplit } from '../api/types';
import { formatDate, formatPrice, formatQuantity, isPositiveDecimal, toNumber } from '../lib/format';
import { purchaseCost } from '../lib/purchaseProfit';
import { hasSplitAfter, purchaseView, sharesOn } from '../lib/stockSplit';
import { KeyValue } from './common';
import { useNotify } from './Notifier';
import { SaleTermsFields, useSaleTerms } from './SaleTermsFields';

export function SellDialog({
  security,
  purchase,
  splits,
  onClose,
}: {
  security: SecurityInfo;
  purchase: PurchaseHistoryItem | null;
  /** 종목의 분할 이력 (GET /daily-securities). 아직 모르면 undefined */
  splits?: StockSplit[];
  onClose: () => void;
}) {
  return (
    <Dialog open={!!purchase} onClose={onClose} fullWidth maxWidth="xs">
      {purchase && <SellForm security={security} purchase={purchase} splits={splits} onClose={onClose} />}
    </Dialog>
  );
}

function SellForm({
  security,
  purchase,
  splits,
  onClose,
}: {
  security: SecurityInfo;
  purchase: PurchaseHistoryItem;
  splits?: StockSplit[];
  onClose: () => void;
}) {
  const notify = useNotify();
  const sell = useSellBalance();
  // null이면 전량 (매도일에 따라 보유 수량이 바뀌면 따라간다)
  const [input, setInput] = useState<string | null>(null);
  const [saleDate, setSaleDate] = useState<Dayjs | null>(dayjs());

  const purchaseDay = dayjs(purchase.purchaseDate);
  const dateError = !!saleDate && saleDate.isBefore(purchaseDay, 'day');
  // 서버는 매도일 기준 주식 수로 검증한다. 매도일 뒤에 분할이 있으면 수량·단가를 매도일 기준으로 바꿔 보여 준다
  const view = purchaseView(purchase);
  const date = saleDate?.isValid() && !dateError ? saleDate.format('YYYY-MM-DD') : null;
  const beforeSplit = !!date && hasSplitAfter(splits, date);
  const held = beforeSplit ? String(sharesOn(purchase, splits!, date)) : view.amount;
  const price = beforeSplit ? purchaseCost(purchase) / toNumber(held) : view.price;
  const terms = useSaleTerms({ securityId: security.id, currency: security.currency, saleDate: date });
  const amount = input ?? held;
  // 분할한 종목에서 매도일 기준 수량을 화면이 확신할 수 없으면 초과 여부는 서버 오류로 알린다
  const unsure = beforeSplit || (!splits && view.split && !!date && date < dayjs().format('YYYY-MM-DD'));

  const tooMany = !unsure && isPositiveDecimal(amount) && Number(amount) > Number(held);
  const amountError = (amount !== '' && !isPositiveDecimal(amount)) || tooMany;
  const canSubmit =
    isPositiveDecimal(amount) && !tooMany && !!saleDate?.isValid() && !dateError && terms.valid && !sell.isPending;

  const submit = () => {
    if (!canSubmit || !saleDate) return;
    sell.mutate(
      {
        securityId: security.id,
        purchaseDate: purchase.purchaseDate,
        sequence: purchase.sequence,
        amount,
        saleDate: saleDate.format('YYYY-MM-DD'),
        ...terms.body,
      },
      {
        onSuccess: () => {
          notify(`${security.name} ${formatQuantity(amount)}주 매도를 등록했습니다.`);
          onClose();
        },
      },
    );
  };

  return (
    <>
      <DialogTitle>매도 등록</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <Stack sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
            <KeyValue label="종목" value={security.name} />
            <KeyValue label="매수일" value={formatDate(purchase.purchaseDate)} />
            <KeyValue label="매수 단가" value={formatPrice(price, security.currency)} />
            <KeyValue label={beforeSplit ? '보유 수량 (매도일 기준)' : '보유 수량'} value={`${formatQuantity(held)}주`} />
          </Stack>
          <TextField
            label="매도 수량"
            value={amount}
            onChange={(e) => setInput(e.target.value.trim())}
            error={amountError}
            helperText={
              tooMany
                ? '매도 수량이 보유 수량보다 많습니다.'
                : amountError
                  ? '0보다 큰 숫자를 입력하세요.'
                  : beforeSplit
                    ? '매도일 뒤에 주식 분할이 있어요. 매도일 기준 주식 수를 입력하세요.'
                    : '일부만 매도하면 남은 수량은 계속 보유합니다.'
            }
            slotProps={{
              htmlInput: { inputMode: 'decimal' },
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <Button size="small" onClick={() => setInput(null)}>
                      전량
                    </Button>
                  </InputAdornment>
                ),
              },
            }}
          />
          <DatePicker
            label="매도일"
            value={saleDate}
            onChange={setSaleDate}
            minDate={purchaseDay}
            disableFuture
            format="YYYY.MM.DD"
            slotProps={{
              textField: {
                fullWidth: true,
                error: dateError,
                helperText: dateError ? '매도일은 매수일과 같거나 이후여야 합니다.' : ' ',
              },
            }}
          />
          <SaleTermsFields terms={terms} />
          {sell.error && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
              {sell.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit">
          취소
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={submit}
          disabled={!canSubmit}
          loading={sell.isPending}
        >
          매도
        </Button>
      </DialogActions>
    </>
  );
}
