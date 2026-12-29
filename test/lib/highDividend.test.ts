import {
  defaultHighDividendYear,
  HIGH_DIVIDEND_MEMO_MAX,
  validateHighDividendCompany,
} from '../../src/lib/highDividend';

describe('defaultHighDividendYear', () => {
  it.each([
    [2025, 2026],
    [2027, 2027],
    [2031, 2029],
  ])('%i년이면 %i년', (current, expected) => {
    expect(defaultHighDividendYear(current)).toBe(expected);
  });
});

describe('validateHighDividendCompany', () => {
  it('종목 선택, 국내 종목, 메모 길이를 검사한다', () => {
    expect(validateHighDividendCompany({ currency: null, memo: '' })).toBe('종목을 선택하세요.');
    expect(validateHighDividendCompany({ currency: 'USD', memo: '' })).toBe('국내 종목만 등록할 수 있어요.');
    expect(validateHighDividendCompany({ currency: 'KRW', memo: 'a'.repeat(HIGH_DIVIDEND_MEMO_MAX + 1) })).toBe(
      '메모는 255자 이하여야 합니다.',
    );
    expect(validateHighDividendCompany({ currency: 'KRW', memo: 'a'.repeat(HIGH_DIVIDEND_MEMO_MAX) })).toBeNull();
  });
});
