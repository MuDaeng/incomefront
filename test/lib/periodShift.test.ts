import { canGoNext, nextPeriod, shiftPeriod } from '../../src/lib/periodShift';

describe('shiftPeriod', () => {
  it('day는 하루씩 옮긴다', () => {
    expect(shiftPeriod({ from: '2026-12-02', to: '2026-12-02' }, 'day', -1)).toEqual({
      from: '2026-12-01',
      to: '2026-12-01',
    });
    expect(shiftPeriod({ from: '2026-01-01', to: '2026-01-01' }, 'day', -1)).toEqual({
      from: '2025-12-31',
      to: '2025-12-31',
    });
  });

  it('week는 월~일 한 주 전체로 옮긴다', () => {
    // 2026-12-02는 수요일, 이번주 = 11/30(월) ~ 오늘
    expect(shiftPeriod({ from: '2026-11-30', to: '2026-12-02' }, 'week', -1)).toEqual({
      from: '2026-11-23',
      to: '2026-11-29',
    });
    // 일요일에서 시작해도 그 주의 월요일 기준
    expect(shiftPeriod({ from: '2026-11-29', to: '2026-11-29' }, 'week', 1)).toEqual({
      from: '2026-11-30',
      to: '2026-12-06',
    });
  });

  it('month는 1일~말일 전체로 옮기고 연도를 넘는다', () => {
    expect(shiftPeriod({ from: '2026-12-01', to: '2026-12-02' }, 'month', -1)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(shiftPeriod({ from: '2026-01-01', to: '2026-01-31' }, 'month', -1)).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
  });

  it('quarter는 분기 전체로 옮긴다', () => {
    expect(shiftPeriod({ from: '2026-10-01', to: '2026-12-02' }, 'quarter', -1)).toEqual({
      from: '2026-07-01',
      to: '2026-09-30',
    });
    expect(shiftPeriod({ from: '2026-01-01', to: '2026-03-31' }, 'quarter', -1)).toEqual({
      from: '2025-10-01',
      to: '2025-12-31',
    });
  });

  it('year는 1/1~12/31 전체로 옮긴다', () => {
    expect(shiftPeriod({ from: '2026-01-01', to: '2026-12-02' }, 'year', -1)).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    });
  });

  it('rolling-year는 시작일·종료일을 1년씩 옮긴다', () => {
    expect(shiftPeriod({ from: '2025-12-03', to: '2026-12-02' }, 'rolling-year', -1)).toEqual({
      from: '2024-12-03',
      to: '2025-12-02',
    });
  });
});

describe('nextPeriod / canGoNext', () => {
  it('이번 기간에 닿으면 프리셋 원래 범위에서 멈춘다', () => {
    const current = { from: '2026-10-01', to: '2026-12-02' };
    const prev = { from: '2026-07-01', to: '2026-09-30' };
    expect(canGoNext(prev, current)).toBe(true);
    expect(nextPeriod(prev, 'quarter', current)).toEqual(current);
    expect(canGoNext(current, current)).toBe(false);
  });

  it('이번 기간 전까지는 다음 기간 전체로 옮긴다', () => {
    const current = { from: '2026-12-02', to: '2026-12-02' };
    expect(nextPeriod({ from: '2026-11-30', to: '2026-11-30' }, 'day', current)).toEqual({
      from: '2026-12-01',
      to: '2026-12-01',
    });
  });

  it('작년은 작년이 이번 기간이라 다음으로 가지 않는다', () => {
    const lastYear = { from: '2025-01-01', to: '2025-12-31' };
    expect(canGoNext(lastYear, lastYear)).toBe(false);
    expect(canGoNext({ from: '2024-01-01', to: '2024-12-31' }, lastYear)).toBe(true);
  });
});
