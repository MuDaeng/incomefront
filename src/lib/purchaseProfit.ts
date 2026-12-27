import type { PurchaseHistoryItem } from '../api/types';
import { toNumber } from './format';
import { purchaseView } from './stockSplit';

export interface PurchaseProfit {
  /** 수익금 = (현재가 − 매수가) × 수량, 종목 통화 */
  profit: number;
  /** 수익률(%) = (현재가 − 매수가) / 매수가 × 100. 매수가가 0이면 null */
  rate: number | null;
}

/**
 * 매수분 하나의 현재가 대비 평가 손익 (종목 통화 기준, 환차익·배당 제외). 현재가는 현재 주식 수 기준이어야 한다.
 * 분할한 종목은 분할을 반영한 수량으로 계산하되, 원금은 저장값(amount × price)이다.
 * 판 매수분은 더 이상 현재가를 따라가지 않고 매도가도 저장하지 않으므로 null, 현재가를 모를 때도 null
 */
export function purchaseProfit(
  item: Pick<PurchaseHistoryItem, 'amount' | 'price' | 'saleDate' | 'adjustedAmount' | 'adjustedPrice'>,
  currentPrice: number | null,
): PurchaseProfit | null {
  if (item.saleDate || currentPrice === null) return null;
  const view = purchaseView(item);
  const quantity = toNumber(view.amount);
  const price = view.split ? (toNumber(item.amount) * toNumber(item.price)) / quantity : toNumber(item.price);
  const diff = currentPrice - price;
  return { profit: diff * quantity, rate: price > 0 ? (diff / price) * 100 : null };
}
