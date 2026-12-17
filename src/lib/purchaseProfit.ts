import type { PurchaseHistoryItem } from '../api/types';
import { toNumber } from './format';

export interface PurchaseProfit {
  /** 수익금 = (현재가 − 매수가) × 수량, 종목 통화 */
  profit: number;
  /** 수익률(%) = (현재가 − 매수가) / 매수가 × 100. 매수가가 0이면 null */
  rate: number | null;
}

/**
 * 매수분 하나의 현재가 대비 평가 손익 (종목 통화 기준, 환차익·배당 제외).
 * 판 매수분은 더 이상 현재가를 따라가지 않고 매도가도 저장하지 않으므로 null, 현재가를 모를 때도 null
 */
export function purchaseProfit(
  item: Pick<PurchaseHistoryItem, 'amount' | 'price' | 'saleDate'>,
  currentPrice: number | null,
): PurchaseProfit | null {
  if (item.saleDate || currentPrice === null) return null;
  const price = toNumber(item.price);
  const diff = currentPrice - price;
  return { profit: diff * toNumber(item.amount), rate: price > 0 ? (diff / price) * 100 : null };
}
