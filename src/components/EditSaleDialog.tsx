import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Stack,
  TextField,
} from '@mui/material';
import { type KeyboardEvent, useState } from 'react';
import { useUpdateSale } from '../api/queries';
import type { PurchaseHistoryItem, SecurityInfo } from '../api/types';
import {
  formatDate,
  formatExchangeRate,
  formatPrice,
  formatQuantity,
  isPositiveDecimal,
  toNumber,
} from '../lib/format';
import { isFieldEnter } from '../lib/keyboard';
import { purchaseView } from '../lib/stockSplit';
import { KeyValue } from './common';
import { useNotify } from './Notifier';

/**
 * 매도 행 하나의 매도가·매도 환율 수정 (출고 행은 매도가가 없어 열지 않는다).
 * 저장된 매도가가 있으면 지워서 매도일 종가 추정으로 되돌릴 수도 있다.
 */
export function EditSaleDialog({
  security,
  purchase,
  onClose,
}: {
  security: SecurityInfo;
  purchase: PurchaseHistoryItem | null;
  onClose: () => void;
}) {
  const update = useUpdateSale();

  const close = () => {
    if (update.isPending) return;
    update.reset();
    onClose();
  };

  return (
    <Dialog open={!!purchase} onClose={close} fullWidth maxWidth="xs">
      {purchase && (
        // 매수분이 바뀔 때마다 입력값을 새로 초기화
        <EditSaleForm
          key={`${purchase.purchaseDate}-${purchase.sequence}`}
          security={security}
          purchase={purchase}
          update={update}
          onClose={close}
        />
      )}
    </Dialog>
  );
}

function EditSaleForm({
  security,
  purchase,
  update,
  onClose,
}: {
  security: SecurityInfo;
  purchase: PurchaseHistoryItem;
  update: ReturnType<typeof useUpdateSale>;
  onClose: () => void;
}) {
  const notify = useNotify();
  const isUsd = security.currency === 'USD';
  const hasStoredPrice = !!purchase.salePrice && !purchase.salePriceEstimated;
  // saleExchangeRateDate가 null이면 저장된 매도 환율, 있으면 그날 종가 환율로 대체 중
  const hasStoredRate = !!purchase.saleExchangeRate && !purchase.saleExchangeRateDate;
  // 저장값의 뒤 0만 없앤다 (자릿수를 자르면 환율만 고쳐 저장할 때 단가가 바뀐다)
  const initialPrice = hasStoredPrice ? String(toNumber(purchase.salePrice)) : '';
  const initialRate = hasStoredRate ? (purchase.saleExchangeRate ?? '') : '';
  const [price, setPrice] = useState(initialPrice);
  const [rate, setRate] = useState(initialRate);
  const priceError = price !== '' && !isPositiveDecimal(price);
  const rateError = rate !== '' && !isPositiveDecimal(rate);
  const changed = price !== initialPrice || rate !== initialRate;
  const canSave = changed && !priceError && !rateError && !update.isPending;

  const send = (values: { salePrice: string | null; saleExchangeRate?: string | null }) => {
    update.mutate(
      {
        securityId: security.id,
        purchaseDate: purchase.purchaseDate,
        sequence: purchase.sequence,
        ...values,
      },
      {
        onSuccess: () => {
          notify(`${formatDate(purchase.purchaseDate)} 매수분의 매도 정보를 수정했습니다.`);
          update.reset();
          onClose();
        },
      },
    );
  };

  const save = () => {
    if (canSave) send({ salePrice: price || null, ...(isUsd && { saleExchangeRate: rate || null }) });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!isFieldEnter(e)) return;
    e.preventDefault();
    save();
  };

  const priceHelper = priceError
    ? '0보다 큰 숫자를 입력하세요.'
    : !hasStoredPrice && purchase.salePrice
      ? `지금은 종가 추정 ${formatPrice(purchase.salePrice, security.currency)} 적용 중`
      : '비우면 매도일 종가로 추정해요.';
  const rateHelper = rateError
    ? '0보다 큰 숫자를 입력하세요.'
    : !hasStoredRate && purchase.saleExchangeRate
      ? `지금은 ${formatDate(purchase.saleExchangeRateDate)} 종가 환율 ${formatExchangeRate(purchase.saleExchangeRate)} 적용 중`
      : '비우면 매도일 환율로 계산해요.';

  return (
    <>
      <DialogTitle>매도가 수정</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Stack sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
            <KeyValue label="종목" value={security.name} />
            <KeyValue label="매수일" value={`${formatDate(purchase.purchaseDate)} #${purchase.sequence}`} />
            <KeyValue label="매도일" value={formatDate(purchase.saleDate)} />
            <KeyValue label="매수 단가" value={formatPrice(purchaseView(purchase).price, security.currency)} />
            <KeyValue label="수량" value={`${formatQuantity(purchaseView(purchase).amount)}주`} />
          </Stack>
          <TextField
            label="매도 단가 (1주)"
            value={price}
            autoFocus
            onChange={(e) => setPrice(e.target.value.trim())}
            onKeyDown={onKeyDown}
            error={priceError}
            helperText={priceHelper}
            fullWidth
            slotProps={{
              htmlInput: { inputMode: 'decimal' },
              input: { endAdornment: <InputAdornment position="end">{isUsd ? 'USD' : '원'}</InputAdornment> },
            }}
          />
          {isUsd && (
            <TextField
              label="매도 환율"
              value={rate}
              onChange={(e) => setRate(e.target.value.trim())}
              onKeyDown={onKeyDown}
              error={rateError}
              helperText={rateHelper}
              fullWidth
              slotProps={{
                htmlInput: { inputMode: 'decimal' },
                input: { endAdornment: <InputAdornment position="end">원</InputAdornment> },
              }}
            />
          )}
          {update.error && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
              {update.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      {/* 좁은 화면에서는 버튼이 다음 줄로 넘어간다 */}
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', rowGap: 1 }}>
        {hasStoredPrice && (
          <Button color="error" onClick={() => send({ salePrice: null })} disabled={update.isPending}>
            추정값으로 되돌리기
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose} color="inherit" disabled={update.isPending}>
          취소
        </Button>
        <Button variant="contained" onClick={save} disabled={!canSave} loading={update.isPending}>
          저장
        </Button>
      </DialogActions>
    </>
  );
}
