import { sanitizeInt, sanitizeWon } from '../../src/lib/numberInput';

describe('sanitizeWon', () => {
  it('숫자가 아닌 글자를 지우고 14자리까지만 남긴다', () => {
    expect(sanitizeWon('1,234,567원')).toBe('1234567');
    expect(sanitizeWon('-12.5')).toBe('125');
    expect(sanitizeWon('1234567890123456789')).toBe('12345678901234');
    expect(sanitizeWon('')).toBe('');
  });
});

describe('sanitizeInt', () => {
  it('숫자만 남기고 기본 4자리, 정한 자릿수까지만 둔다', () => {
    expect(sanitizeInt('2026년')).toBe('2026');
    expect(sanitizeInt('20261')).toBe('2026');
    expect(sanitizeInt('-1.25', 2)).toBe('12');
    expect(sanitizeInt('')).toBe('');
  });
});
