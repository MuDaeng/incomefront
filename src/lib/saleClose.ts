import type { DailyPrice, StockSplit } from '../api/types';
import { toNumber } from './format';
import { convertShares } from './stockSplit';

/** 매도일 종가를 찾을 때 거슬러 올라가는 일수 (연휴 포함) */
export const SALE_CLOSE_LOOKBACK_DAYS = 14;

/**
 * 매도일(이전 최근) 종가를 매도일 주식 수 기준 1주당 값으로 (서버의 매도가 추정과 같은 규칙).
 * 종가를 받은 날과 매도일 사이에 분할이 있으면 환산한다. 그런 시세가 없으면 null
 */
export function closeForSale(
  prices: readonly DailyPrice[],
  splits: readonly StockSplit[] | undefined,
  saleDate: string,
): { date: string; price: number } | null {
  const bar = prices.filter((p) => p.date <= saleDate).at(-1);
  if (!bar) return null;
  // 1주당 금액은 수량과 반대로 움직이므로 from과 to를 바꿔 넘긴다
  return { date: bar.date, price: convertShares(toNumber(bar.closingPrice), splits ?? [], saleDate, bar.date) };
}
