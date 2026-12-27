import type { PurchaseHistoryItem } from '../../src/api/types';
import {
  accountSharesOn,
  convertShares,
  hasSplitAfter,
  originalPurchaseLabel,
  purchaseView,
  sharesOn,
  splitRatioLabel,
  toCurrentPrices,
  validateStockSplit,
} from '../../src/lib/stockSplit';
import { splitPurchases, stockSplits } from '../fixtures';

const splits = stockSplits();
const [after, before] = splitPurchases().items;

const bar = (date: string, price: string) => ({
  date,
  openingPrice: price,
  closingPrice: price,
  highestPrice: price,
  lowestPrice: price,
});

describe('convertShares', () => {
  it('적용일 당일은 분할 후로 보고, 거꾸로도 바꾼다', () => {
    expect(convertShares(2, splits, '2026-05-03', '2026-05-04')).toBe(6);
    expect(convertShares(6, splits, '2026-05-04', '2026-05-03')).toBe(2);
    expect(convertShares(6, splits, '2026-05-04', '2026-05-05')).toBe(6);
  });

  it('병합과 여러 번의 분할을 곱한다', () => {
    const many = [...splits, { effectiveDate: '2026-07-01', ratioFrom: '10', ratioTo: '1' }];
    expect(convertShares(10, many, '2026-01-01', '2026-12-31')).toBe(3);
  });
});

describe('toCurrentPrices', () => {
  it('적용일 전 가격만 비율만큼 바꾼다', () => {
    const result = toCurrentPrices([bar('2026-05-01', '330000'), bar('2026-05-04', '120000')], splits);
    expect(result.map((p) => p.closingPrice)).toEqual(['110000', '120000']);
    expect(result[0]).toEqual(bar('2026-05-01', '110000'));
  });

  it('분할이 없거나 응답에 없으면 받은 배열 그대로', () => {
    const prices = [bar('2026-05-01', '330000')];
    expect(toCurrentPrices(prices, [])).toBe(prices);
    expect(toCurrentPrices(prices)).toBe(prices);
  });
});

describe('purchaseView', () => {
  it('분할로 수량이 달라지면 adjusted 값', () => {
    expect(purchaseView(before)).toEqual({ amount: '6', price: '100000', split: true });
  });

  it('수량이 같으면 단가의 자릿수가 달라도 저장값', () => {
    expect(purchaseView({ amount: '3', price: '189.12', adjustedAmount: '3', adjustedPrice: '189.123456' })).toEqual({
      amount: '3',
      price: '189.12',
      split: false,
    });
  });

  it('adjusted 값이 없는 응답은 저장값', () => {
    expect(purchaseView({ amount: '3', price: '70000' })).toEqual({ amount: '3', price: '70000', split: false });
  });
});

describe('originalPurchaseLabel', () => {
  it('분할한 매수분은 매수 당시 값을 알려 준다', () => {
    expect(originalPurchaseLabel(before, 'KRW')).toBe('매수 당시 2주 · 300,000원');
    expect(originalPurchaseLabel(after, 'KRW')).toBeNull();
  });

  it('분할 뒤에 다시 저장된 행은 "분할 전"이라고 한다', () => {
    const restated: PurchaseHistoryItem = { ...before, basisDate: '2026-06-10' };
    expect(originalPurchaseLabel(restated, 'USD')).toBe('분할 전 2주 · $300,000.00');
  });
});

describe('매도일 기준 수량', () => {
  it('매도일 뒤에 분할이 있는지 본다', () => {
    expect(hasSplitAfter(splits, '2026-05-03')).toBe(true);
    expect(hasSplitAfter(splits, '2026-05-04')).toBe(false);
    expect(hasSplitAfter(undefined, '2026-01-01')).toBe(false);
  });

  it('저장 수량을 그날 기준으로 바꾼다', () => {
    expect(sharesOn(before, splits, '2026-03-10')).toBe(2);
    expect(sharesOn(before, splits, '2026-05-04')).toBe(6);
    // 분할 뒤에 산 매수분을 분할 전 기준으로
    expect(sharesOn(after, splits, '2026-05-01')).toBe(0.333333);
  });

  it('계좌의 미매도 매수분 중 그날까지 산 것만 더한다', () => {
    const items = [after, before, { ...before, saleDate: '2026-03-02' }];
    expect(accountSharesOn(items, 1, splits, '2026-03-10')).toBe(2);
    expect(accountSharesOn(items, 2, splits, '2026-03-10')).toBe(0);
  });
});

it('splitRatioLabel은 분할과 병합을 주식 수로 보여 준다', () => {
  expect(splitRatioLabel({ ratioFrom: '1', ratioTo: '3' })).toBe('1주 → 3주');
  expect(splitRatioLabel({ ratioFrom: '10', ratioTo: '1' })).toBe('10주 → 1주');
});

describe('validateStockSplit', () => {
  const valid = { securityId: 'US0378331005', effectiveDate: '2026-05-04', ratioFrom: '1', ratioTo: '1.5' };

  it('올바르면 null', () => {
    expect(validateStockSplit(valid)).toBeNull();
  });

  it('종목·적용일·비율을 확인한다', () => {
    expect(validateStockSplit({ ...valid, securityId: null })).toBe('종목을 선택하세요.');
    expect(validateStockSplit({ ...valid, effectiveDate: null })).toBe('적용일을 입력하세요.');
    for (const ratioTo of ['', '0', '-1', '1.1234567', 'abc', '123456789012345']) {
      expect(validateStockSplit({ ...valid, ratioTo })).toMatch(/^주식 수는/);
    }
  });
});
