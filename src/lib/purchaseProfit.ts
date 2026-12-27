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
 * 매수분 하나의 원금 (종목 통화): 서버의 purchaseAmount, 없으면(백엔드 배포 전) 저장값 amount × price.
 * 표시용 price는 자릿수가 잘려 있고 분할 반영 단가는 반올림이라 원금을 다시 곱해 만들지 않는다
 */
export const purchaseCost = (
  item: Pick<PurchaseHistoryItem, 'amount' | 'price' | 'purchaseAmount'>,
): number =>
  item.purchaseAmount === undefined
    ? toNumber(item.amount) * toNumber(item.price)
    : toNumber(item.purchaseAmount);

/**
 * 매수분 하나의 현재가 대비 평가 손익 (종목 통화 기준, 환차익·배당 제외). 현재가는 현재 주식 수 기준이어야 한다.
 * 분할한 종목은 분할을 반영한 수량으로 계산하되, 원금은 분할과 상관없이 그대로다(purchaseCost).
 * 판 매수분은 현재가를 따라가지 않으므로 null (매매손익은 서버 값을 쓴다), 현재가를 모를 때도 null
 */
export function purchaseProfit(
  item: Pick<
    PurchaseHistoryItem,
    'amount' | 'price' | 'purchaseAmount' | 'saleDate' | 'adjustedAmount' | 'adjustedPrice'
  >,
  currentPrice: number | null,
): PurchaseProfit | null {
  if (item.saleDate || currentPrice === null) return null;
  const cost = purchaseCost(item);
  const profit = currentPrice * toNumber(purchaseView(item).amount) - cost;
  return { profit, rate: cost > 0 ? (profit / cost) * 100 : null };
}
