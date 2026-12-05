import { principalAllocation } from '../../src/lib/principalAllocation';

const total = (o: Partial<Parameters<typeof principalAllocation>[0]> = {}) => ({
  purchaseAmount: '100000',
  cumulativePrincipalAmount: '88000',
  cumulativeAfterTaxDividendAmount: '12000',
  cumulativePrincipalShare: '88.00',
  cumulativeDividendShare: '12.00',
  ...o,
});

describe('principalAllocation', () => {
  it('실제 원금과 세후 배당금 두 조각·두 줄을 서버 값으로 만든다', () => {
    const a = principalAllocation(total());
    expect(a.purchaseAmount).toBe('100000');
    expect(a.slices.map((s) => [s.id, s.label, s.value])).toEqual([
      ['principal', '실제 원금', 88000],
      ['dividend', '배당금(세후)', 12000],
    ]);
    expect(a.rows.map((r) => [r.label, r.amount, r.share])).toEqual([
      ['실제 원금', '88000', '88.00'],
      ['배당금(세후)', '12000', '12.00'],
    ]);
    expect(a.rows[0].color).toBe(a.slices[0].color);
    expect(a.rows[1].color).toBe(a.slices[1].color);
  });

  it('실제 원금이 0 이하면 배당금 한 조각만 그리고 범례는 서버 값(음수 포함)을 그대로 적는다', () => {
    const a = principalAllocation(
      total({
        cumulativePrincipalAmount: '-20000',
        cumulativeAfterTaxDividendAmount: '120000',
        cumulativePrincipalShare: '-20.00',
        cumulativeDividendShare: '120.00',
      }),
    );
    expect(a.slices.map((s) => [s.id, s.value])).toEqual([['dividend', 120000]]);
    expect(a.rows.map((r) => [r.amount, r.share])).toEqual([
      ['-20000', '-20.00'],
      ['120000', '120.00'],
    ]);

    const zero = principalAllocation(total({ cumulativePrincipalAmount: '0', cumulativePrincipalShare: '0.00' }));
    expect(zero.slices.map((s) => s.id)).toEqual(['dividend']);
  });

  it('배당 누계가 0이면 실제 원금 한 조각만 그린다', () => {
    const a = principalAllocation(
      total({ cumulativePrincipalAmount: '100000', cumulativeAfterTaxDividendAmount: '0' }),
    );
    expect(a.slices.map((s) => s.id)).toEqual(['principal']);
  });

  it('원금이 0이라 share가 null이면 범례 share는 null로 두고, 그릴 조각이 없다', () => {
    const a = principalAllocation({
      purchaseAmount: '0',
      cumulativePrincipalAmount: '0',
      cumulativeAfterTaxDividendAmount: '0',
      cumulativePrincipalShare: null,
      cumulativeDividendShare: null,
    });
    expect(a.slices).toEqual([]);
    expect(a.rows.map((r) => r.share)).toEqual([null, null]);
    expect(a.rows.map((r) => r.amount)).toEqual(['0', '0']);
  });
});
