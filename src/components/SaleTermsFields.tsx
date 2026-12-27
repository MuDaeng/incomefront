import { InputAdornment, TextField } from '@mui/material';
import { useState } from 'react';
import { useDailyPrices } from '../api/queries';
import type { Currency } from '../api/types';
import { formatDate, isPositiveDecimal, toPriceInput } from '../lib/format';
import { addIsoDays } from '../lib/isoDate';
import { closeForSale, SALE_CLOSE_LOOKBACK_DAYS } from '../lib/saleClose';
import { useDebounced } from '../lib/useDebounced';

/**
 * 매도 대화상자의 매도 단가·매도 환율 입력 상태. 단가는 직접 고치기 전까지 매도일(이전 최근) 종가를 보여 주고,
 * 고친 값은 매도일을 바꿔도 남는다. 종가 기본값은 실제 체결가가 아니라서 요청에 넣지 않는다(서버가 추정으로 둔다)
 */
export function useSaleTerms({
  securityId,
  currency,
  saleDate,
}: {
  securityId: string;
  currency: Currency;
  /** 'YYYY-MM-DD', 아직 올바른 날짜가 아니면 null */
  saleDate: string | null;
}) {
  // 날짜를 타이핑하는 동안 칸마다 시세를 조회하지 않도록 늦춘다 (GET /daily-securities는 IP당 분당 30회)
  const lookupDate = useDebounced(saleDate, 300);
  const dayPrice = useDailyPrices(
    lookupDate ? securityId : undefined,
    lookupDate ? addIsoDays(lookupDate, -SALE_CLOSE_LOOKBACK_DAYS) : undefined,
    lookupDate ?? undefined,
  );
  // null이면 직접 고치지 않은 것 (종가를 따라간다)
  const [priceInput, setPrice] = useState<string | null>(null);
  const [rate, setRate] = useState('');

  const close =
    saleDate && lookupDate === saleDate && dayPrice.data
      ? closeForSale(dayPrice.data.prices, dayPrice.data.splits, saleDate)
      : null;
  const price = priceInput ?? (close ? toPriceInput(close.price, currency) : '');
  const isUsd = currency === 'USD';
  const priceError = !!priceInput && !isPositiveDecimal(priceInput);
  const rateError = isUsd && rate !== '' && !isPositiveDecimal(rate);

  return {
    isUsd,
    price,
    setPrice,
    priceError,
    /** 종가 기본값을 보여 주는 중이면 그 종가의 날짜 */
    closeDate: priceInput === null ? close?.date : undefined,
    rate,
    setRate,
    rateError,
    valid: !priceError && !rateError,
    /** 매도 요청에 더할 값 (직접 입력한 것만) */
    body: {
      ...(priceInput && { salePrice: priceInput }),
      ...(isUsd && rate && { saleExchangeRate: rate }),
    },
  };
}

export function SaleTermsFields({ terms }: { terms: ReturnType<typeof useSaleTerms> }) {
  return (
    <>
      <TextField
        label="매도 단가 (1주)"
        value={terms.price}
        onChange={(e) => terms.setPrice(e.target.value.trim())}
        error={terms.priceError}
        helperText={
          terms.priceError
            ? '0보다 큰 숫자를 입력하세요.'
            : terms.closeDate
              ? `${formatDate(terms.closeDate)} 종가예요. 고치지 않으면 "추정"으로 저장해요.`
              : '비우면 매도일 종가로 추정해요.'
        }
        slotProps={{
          htmlInput: { inputMode: 'decimal' },
          input: { endAdornment: <InputAdornment position="end">{terms.isUsd ? 'USD' : '원'}</InputAdornment> },
        }}
      />
      {terms.isUsd && (
        <TextField
          label="매도 환율 (선택)"
          value={terms.rate}
          onChange={(e) => terms.setRate(e.target.value.trim())}
          error={terms.rateError}
          helperText={terms.rateError ? '0보다 큰 숫자를 입력하세요.' : '비우면 매도일 환율로 계산해요.'}
          slotProps={{
            htmlInput: { inputMode: 'decimal' },
            input: { endAdornment: <InputAdornment position="end">원</InputAdornment> },
          }}
        />
      )}
    </>
  );
}
