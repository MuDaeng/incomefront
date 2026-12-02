import dayjs from 'dayjs';

export interface DateRange {
  from?: string;
  to?: string;
}

/** 기간 프리셋의 이전/다음 이동 단위 (rolling-year = from·to를 1년씩 이동) */
export type PeriodStep = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'rolling-year';

const ISO = 'YYYY-MM-DD';

/**
 * `range.from`이 속한 기간의 바로 이전(-1)/다음(+1) 기간.
 * day·rolling-year 외에는 단위 전체(주 월~일, 달 1일~말일, 분기, 해)를 돌려준다.
 */
export function shiftPeriod(range: DateRange, step: PeriodStep, direction: -1 | 1): DateRange {
  const base = dayjs(range.from ?? range.to);
  switch (step) {
    case 'day': {
      const d = base.add(direction, 'day').format(ISO);
      return { from: d, to: d };
    }
    case 'week': {
      const monday = base.subtract((base.day() + 6) % 7, 'day').add(direction * 7, 'day');
      return { from: monday.format(ISO), to: monday.add(6, 'day').format(ISO) };
    }
    case 'month': {
      const start = base.startOf('month').add(direction, 'month');
      return { from: start.format(ISO), to: start.endOf('month').format(ISO) };
    }
    case 'quarter': {
      const monthStart = base.startOf('month');
      const start = monthStart
        .month(monthStart.month() - (monthStart.month() % 3))
        .add(direction * 3, 'month');
      return { from: start.format(ISO), to: start.add(2, 'month').endOf('month').format(ISO) };
    }
    case 'year': {
      const start = base.startOf('year').add(direction, 'year');
      return { from: start.format(ISO), to: start.endOf('year').format(ISO) };
    }
    case 'rolling-year':
      return {
        from: range.from && dayjs(range.from).add(direction, 'year').format(ISO),
        to: range.to && dayjs(range.to).add(direction, 'year').format(ISO),
      };
  }
}

/** 다음 기간. 이번 기간(`current`, 프리셋 원래 범위)에 닿으면 `current`에서 멈춘다 */
export function nextPeriod(range: DateRange, step: PeriodStep, current: DateRange): DateRange {
  const next = shiftPeriod(range, step, 1);
  return next.from && current.from && next.from >= current.from ? current : next;
}

/** 이번 기간보다 앞에 있을 때만 다음 기간으로 갈 수 있다 */
export function canGoNext(range: DateRange, current: DateRange): boolean {
  return !!range.from && !!current.from && range.from < current.from;
}
