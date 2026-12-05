import type { BalanceItem } from '../api/types';
import { toNumber } from './format';
import type { SortState, SortValue } from './tableSort';

/** 통합잔고 보유 종목 표에서 정렬할 수 있는 열 (현재가는 원화·달러가 섞여 정렬하지 않는다) */
export type HoldingsSortKey = 'name' | 'amount' | 'averagePrice' | 'evaluation' | 'profit' | 'returnRate';

/** 처음 정렬: 평가금액 내림차순 */
export const DEFAULT_HOLDINGS_SORT: SortState<HoldingsSortKey> = { key: 'evaluation', direction: 'desc' };

/** 열별 정렬 값. 금액은 모두 원화 환산 값으로 비교한다 */
export const HOLDINGS_SORT_VALUES: Record<HoldingsSortKey, (item: BalanceItem) => SortValue> = {
  name: (i) => i.name,
  amount: (i) => toNumber(i.amount),
  averagePrice: (i) => toNumber(i.krwAveragePrice),
  evaluation: (i) => toNumber(i.krwEvaluationAmount),
  profit: (i) => toNumber(i.krwEvaluationAmount) - toNumber(i.krwPurchaseAmount),
  returnRate: (i) => toNumber(i.returnRate),
};
