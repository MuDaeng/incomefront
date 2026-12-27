import { purchaseCost, purchaseProfit } from '../../src/lib/purchaseProfit';

describe('purchaseCost', () => {
  it('purchaseAmount가 있으면 그 값, 없으면 amount × price', () => {
    expect(purchaseCost({ amount: '3', price: '0.33', purchaseAmount: '1.000000' })).toBe(1);
    expect(purchaseCost({ amount: '3', price: '70000' })).toBe(210000);
  });
});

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

  it('분할한 매수분은 분할 반영 수량과 저장 원금으로 계산한다', () => {
    // 300,000원 2주 → 1:3 분할 → 6주, 현재가 120,000원
    const split = { amount: '2', price: '300000', adjustedAmount: '6', adjustedPrice: '100000', saleDate: null };
    expect(purchaseProfit(split, 120000)).toEqual({ profit: 120000, rate: 20 });
  });

  it('원금은 purchaseAmount를 쓴다 (price는 잘린 표시값)', () => {
    expect(purchaseProfit({ ...lot, purchaseAmount: '200000' }, 77000)).toEqual({ profit: 31000, rate: 15.5 });
  });

  it('매수가가 0이면 수익률만 null', () => {
    expect(purchaseProfit({ ...lot, price: '0' }, 100)).toEqual({ profit: 300, rate: null });
  });
});
