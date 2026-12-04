import { exchangeRateChange } from '../../src/lib/exchangeRate';

describe('exchangeRateChange', () => {
  it('기준 대비 현재 환율 변동률(%)', () => {
    expect(exchangeRateChange('1400', '1428')).toBeCloseTo(2);
    expect(exchangeRateChange('1500', '1470')).toBeCloseTo(-2);
  });

  it('값이 없거나 기준이 0이면 null', () => {
    expect(exchangeRateChange(null, '1400')).toBeNull();
    expect(exchangeRateChange('1400', null)).toBeNull();
    expect(exchangeRateChange('0', '1400')).toBeNull();
  });
});
