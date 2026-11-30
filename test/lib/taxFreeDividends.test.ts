import { TAX_FREE_MEMO_MAX, taxFreeRangeLabel, validateTaxFreeDividend } from '../../src/lib/taxFreeDividends';

const valid = { currency: 'KRW' as const, from: '2026-01-01', to: '2030-12-31', memo: '자본준비금 감액배당' };

describe('validateTaxFreeDividend', () => {
  it('국내 종목·시작일이 있고 기간 순서가 맞으면 null', () => {
    expect(validateTaxFreeDividend(valid)).toBeNull();
    expect(validateTaxFreeDividend({ ...valid, to: null, memo: '' })).toBeNull();
    expect(validateTaxFreeDividend({ ...valid, to: valid.from })).toBeNull();
  });

  it('종목·시작일이 없으면 안내', () => {
    expect(validateTaxFreeDividend({ ...valid, currency: null })).toBe('종목을 선택하세요.');
    expect(validateTaxFreeDividend({ ...valid, from: null })).toBe('시작 기준일을 입력하세요.');
  });

  it('미국 종목은 지정할 수 없다', () => {
    expect(validateTaxFreeDividend({ ...valid, currency: 'USD' })).toMatch(/^국내 종목만/);
  });

  it('시작일이 마지막일보다 늦거나 메모가 너무 길면 안내', () => {
    expect(validateTaxFreeDividend({ ...valid, from: '2031-01-01' })).toBe('시작일은 종료일과 같거나 이전이어야 합니다.');
    expect(validateTaxFreeDividend({ ...valid, memo: 'a'.repeat(TAX_FREE_MEMO_MAX + 1) })).toMatch(/255자 이하/);
    expect(validateTaxFreeDividend({ ...valid, memo: ` ${'a'.repeat(TAX_FREE_MEMO_MAX)} ` })).toBeNull();
  });
});

describe('taxFreeRangeLabel', () => {
  it('끝이 없으면 "끝 없음"', () => {
    expect(taxFreeRangeLabel('2026-01-01', '2030-12-31')).toBe('2026.01.01 ~ 2030.12.31');
    expect(taxFreeRangeLabel('2026-01-01', null)).toBe('2026.01.01 ~ 끝 없음');
  });
});
