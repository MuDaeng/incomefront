import type { DailyPrice, PurchaseHistoryItem, StockSplit } from '../api/types';
import { formatPrice, formatQuantity, toNumber } from './format';

/** 저장·표시하는 환산 값의 소수 자릿수 (백엔드와 같은 6자리) */
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** 모든 분할(오늘까지 적용분)을 반영한 "현재"를 뜻하는 날짜 */
const CURRENT = '9999-12-31';

/**
 * from 날짜 기준 주식 수를 to 날짜 기준으로 바꾼다 (백엔드 convertShares와 같은 규칙, 적용일 당일은 분할 후).
 * 1주당 금액은 수량과 반대로 움직이므로 from과 to를 바꿔 넘긴다
 */
export function convertShares(shares: number, splits: readonly StockSplit[], from: string, to: string): number {
  const [start, end] = from <= to ? [from, to] : [to, from];
  let before = 1;
  let after = 1;
  for (const split of splits) {
    if (start < split.effectiveDate && split.effectiveDate <= end) {
      before *= toNumber(split.ratioFrom);
      after *= toNumber(split.ratioTo);
    }
  }
  // 곱한 뒤 나눠야 나누어떨어지는 값에 오차가 생기지 않는다
  return from <= to ? (shares * after) / before : (shares * before) / after;
}

/** 분할을 반영하지 않은 일별 시세(그날 실제 가격)를 현재 주식 수 기준으로 바꾼다. 분할이 없으면 받은 배열 그대로 */
export function toCurrentPrices(prices: DailyPrice[], splits?: readonly StockSplit[]): DailyPrice[] {
  if (!splits || splits.length === 0) return prices;
  return prices.map((p) => {
    const convert = (value: string) => String(round6(convertShares(toNumber(value), splits, CURRENT, p.date)));
    return {
      date: p.date,
      openingPrice: convert(p.openingPrice),
      closingPrice: convert(p.closingPrice),
      highestPrice: convert(p.highestPrice),
      lowestPrice: convert(p.lowestPrice),
    };
  });
}

/** 매수분을 화면에 보일 수량·단가 */
export interface PurchaseView {
  amount: string;
  price: string;
  /** 분할 때문에 저장값(amount·price)과 다른지 */
  split: boolean;
}

/**
 * 분할을 반영한 매수분의 수량·단가 (보유분은 오늘, 매도분은 매도일 기준).
 * 분할이 끼지 않았거나 백엔드 응답에 아직 adjusted 값이 없으면 저장값 그대로다.
 * 원금은 이 단가로 계산하지 않는다 (amount × price)
 */
export function purchaseView(
  item: Pick<PurchaseHistoryItem, 'amount' | 'price' | 'adjustedAmount' | 'adjustedPrice'>,
): PurchaseView {
  const { amount, price, adjustedAmount, adjustedPrice } = item;
  // 분할이 없어도 adjustedPrice는 저장 단가보다 소수 자리가 많을 수 있어, 수량이 달라졌는지로 판단한다
  if (adjustedAmount === undefined || toNumber(adjustedAmount) === toNumber(amount)) {
    return { amount, price, split: false };
  }
  return { amount: adjustedAmount, price: adjustedPrice ?? price, split: true };
}

/** 분할 전 저장값 안내: "매수 당시 2주 · $100.00". 분할 뒤에 다시 저장된 행은 "분할 전 …". 분할이 없으면 null */
export function originalPurchaseLabel(item: PurchaseHistoryItem, currency: 'KRW' | 'USD'): string | null {
  if (!purchaseView(item).split) return null;
  const restated = !!item.basisDate && item.basisDate !== item.purchaseDate;
  return `${restated ? '분할 전' : '매수 당시'} ${formatQuantity(item.amount)}주 · ${formatPrice(item.price, currency)}`;
}

/** 매도일 뒤에 적용된 분할이 있어, 매도일 기준 주식 수가 오늘 기준과 다른지 */
export const hasSplitAfter = (splits: readonly StockSplit[] | undefined, date: string): boolean =>
  !!splits?.some((split) => split.effectiveDate > date);

/** 매수분 하나의 date 기준 수량 (저장 수량을 그 기준 날짜에서 환산, 백엔드 매도 검증과 같다) */
export const sharesOn = (
  item: Pick<PurchaseHistoryItem, 'purchaseDate' | 'basisDate' | 'amount'>,
  splits: readonly StockSplit[],
  date: string,
): number => round6(convertShares(toNumber(item.amount), splits, item.basisDate ?? item.purchaseDate, date));

/** 그 계좌의 미매도 매수분 중 date까지 산 것의 date 기준 수량 합 (계좌별 일괄매도의 대상) */
export const accountSharesOn = (
  items: readonly PurchaseHistoryItem[],
  accountId: number,
  splits: readonly StockSplit[],
  date: string,
): number =>
  round6(
    items
      .filter((i) => !i.saleDate && i.accountId === accountId && i.purchaseDate <= date)
      .reduce((sum, i) => sum + sharesOn(i, splits, date), 0),
  );

/** '1주 → 3주' (분할), '10주 → 1주' (병합) */
export const splitRatioLabel = (split: Pick<StockSplit, 'ratioFrom' | 'ratioTo'>): string =>
  `${formatQuantity(split.ratioFrom)}주 → ${formatQuantity(split.ratioTo)}주`;

/** 분할 비율 입력: 0보다 크고 소수 6자리·14글자 이하 (백엔드 스키마와 같은 규칙) */
const isSplitRatio = (value: string) => /^\d+(\.\d{1,6})?$/.test(value) && Number(value) > 0 && value.length <= 14;

/** 분할 등록 폼 검증. 문제가 없으면 null */
export function validateStockSplit({
  securityId,
  effectiveDate,
  ratioFrom,
  ratioTo,
}: {
  securityId: string | null;
  effectiveDate: string | null;
  ratioFrom: string;
  ratioTo: string;
}): string | null {
  if (!securityId) return '종목을 선택하세요.';
  if (!effectiveDate) return '적용일을 입력하세요.';
  if (!isSplitRatio(ratioFrom) || !isSplitRatio(ratioTo)) return '주식 수는 0보다 큰 숫자(소수 6자리까지)로 입력하세요.';
  return null;
}
