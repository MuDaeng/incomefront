import { closeForSale } from '../../src/lib/saleClose';

const bar = (date: string, closingPrice: string) => ({
  date,
  openingPrice: closingPrice,
  closingPrice,
  highestPrice: closingPrice,
  lowestPrice: closingPrice,
});

describe('closeForSale', () => {
  const prices = [bar('2026-04-30', '330000'), bar('2026-05-07', '120000')];

  it('매도일 이전 최근 종가를 고른다', () => {
    expect(closeForSale(prices, [], '2026-05-09')).toEqual({ date: '2026-05-07', price: 120000 });
    expect(closeForSale(prices, undefined, '2026-04-30')).toEqual({ date: '2026-04-30', price: 330000 });
    expect(closeForSale(prices, [], '2026-04-29')).toBeNull();
  });

  it('종가를 받은 날과 매도일 사이에 분할이 있으면 매도일 기준으로 바꾼다', () => {
    const splits = [{ effectiveDate: '2026-05-04', ratioFrom: '1', ratioTo: '3' }];
    expect(closeForSale(prices, splits, '2026-05-05')).toEqual({ date: '2026-04-30', price: 110000 });
    expect(closeForSale(prices, splits, '2026-05-03')).toEqual({ date: '2026-04-30', price: 330000 });
  });
});
