import { purchaseProfit } from '../../src/lib/purchaseProfit';

describe('purchaseProfit', () => {
  const lot = { amount: '3', price: '70000', saleDate: null };

  it('현재가와 매수가의 차이로 수익금과 수익률을 계산한다', () => {
    expect(purchaseProfit(lot, 77000)).toEqual({ profit: 21000, rate: 10 });
    expect(purchaseProfit(lot, 63000)).toEqual({ profit: -21000, rate: -10 });
    expect(purchaseProfit(lot, 70000)).toEqual({ profit: 0, rate: 0 });
  });

  it('판 매수분이거나 현재가를 모르면 null', () => {
    expect(purchaseProfit({ ...lot, saleDate: '2026-05-01' }, 77000)).toBeNull();
    expect(purchaseProfit(lot, null)).toBeNull();
  });

  it('매수가가 0이면 수익률만 null', () => {
    expect(purchaseProfit({ ...lot, price: '0' }, 100)).toEqual({ profit: 300, rate: null });
  });
});
