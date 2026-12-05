import type { BalanceItem } from '../../src/api/types';
import { DEFAULT_HOLDINGS_SORT, HOLDINGS_SORT_VALUES } from '../../src/lib/holdingsSort';
import { applySort } from '../../src/lib/tableSort';
import { integratedBalance } from '../fixtures';

const base = integratedBalance().items[0];
const item = (overrides: Partial<BalanceItem>): BalanceItem => ({ ...base, ...overrides });

describe('holdingsSort', () => {
  it('처음에는 평가금액 내림차순', () => {
    expect(DEFAULT_HOLDINGS_SORT).toEqual({ key: 'evaluation', direction: 'desc' });
  });

  it('열별 값은 원화 환산 금액·숫자로 비교한다', () => {
    const i = item({
      amount: '10',
      krwAveragePrice: '1300',
      krwPurchaseAmount: '13000',
      krwEvaluationAmount: '15000',
      returnRate: '-3.50',
    });
    expect(HOLDINGS_SORT_VALUES.name(i)).toBe('삼성전자');
    expect(HOLDINGS_SORT_VALUES.amount(i)).toBe(10);
    expect(HOLDINGS_SORT_VALUES.averagePrice(i)).toBe(1300);
    expect(HOLDINGS_SORT_VALUES.evaluation(i)).toBe(15000);
    expect(HOLDINGS_SORT_VALUES.profit(i)).toBe(2000);
    expect(HOLDINGS_SORT_VALUES.returnRate(i)).toBe(-3.5);
  });

  it('수량은 문자열 순서가 아니라 숫자로 정렬한다', () => {
    const rows = [item({ name: 'a', amount: '9' }), item({ name: 'b', amount: '10' })];
    const sorted = applySort(rows, { key: 'amount', direction: 'desc' }, HOLDINGS_SORT_VALUES);
    expect(sorted.map((r) => r.name)).toEqual(['b', 'a']);
  });
});
