import { ApiError } from '../api/client';
import type {
  DividendForecastExcludedReason,
  DividendForecastItem,
  DividendForecastSummary,
  DividendForecastType,
} from '../api/types';
import type { TaxMode } from './dividendTax';
import { toNumber, truncateDecimals } from './format';

export const FORECAST_TYPES: readonly DividendForecastType[] = ['PAID', 'CONFIRMED', 'ESTIMATED'];

export const FORECAST_TYPE_LABEL: Record<DividendForecastType, string> = {
  PAID: '받음',
  CONFIRMED: '확정',
  ESTIMATED: '추정',
};

export const EXCLUDED_REASON_LABEL: Record<DividendForecastExcludedReason, string> = {
  UNKNOWN_CYCLE: '지급 기록이 한 번뿐이라 언제 또 받을지 알 수 없어요',
  PAYMENT_STOPPED: '한동안 배당이 없어서 계산에서 뺐어요',
};

export type ForecastAmounts = Record<DividendForecastType, number> & { total: number };

/**
 * 한 달 또는 12개월 합계를 상태별 원화 금액으로. 세전은 서버 합계 그대로,
 * 세후는 상태별 합계가 없어 items의 afterTaxKrwAmount를 더한다 (전체 합은 서버 값).
 */
export function forecastAmounts(
  summary: DividendForecastSummary,
  items: readonly DividendForecastItem[],
  mode: TaxMode,
): ForecastAmounts {
  if (mode === 'pre') {
    return {
      PAID: toNumber(summary.paidKrwAmount),
      CONFIRMED: toNumber(summary.confirmedKrwAmount),
      ESTIMATED: toNumber(summary.estimatedKrwAmount),
      total: toNumber(summary.krwAmount),
    };
  }
  const amounts: ForecastAmounts = {
    PAID: 0,
    CONFIRMED: 0,
    ESTIMATED: 0,
    total: toNumber(summary.afterTaxKrwAmount),
  };
  for (const item of items) amounts[item.type] += toNumber(item.afterTaxKrwAmount);
  return amounts;
}

/** 추정 지급일 'YYYY-MM-DD' → '예상 1월 15일쯤' */
export const expectedDateLabel = (date: string): string => {
  const [, month, day] = date.split('-');
  return `예상 ${Number(month)}월 ${Number(day)}일쯤`;
};

export interface GoalProgress {
  /** 달성률(%), 소수 1자리 아래 버림 (다 못 채웠는데 100%로 보이지 않게) */
  percent: number;
  reached: boolean;
  /** 목표와 월평균의 차이(원, 0 이상): reached면 넘는 금액, 아니면 모자라는 금액 */
  difference: number;
}

/** 월 배당 목표 달성률 = 세후 월평균 ÷ 목표 */
export function goalProgress(monthlyAverage: string, goal: string): GoalProgress {
  const average = toNumber(monthlyAverage);
  const target = toNumber(goal);
  return {
    percent: truncateDecimals((average * 100) / target, 1),
    reached: average >= target,
    difference: Math.abs(target - average),
  };
}

/** 목표 금액 최대 자릿수 (백엔드 1 ~ 999,999,999,999) */
export const GOAL_MAX_DIGITS = 12;

/** 숫자만 든 입력값을 저장할 값으로. 0이거나 비었으면 null */
export const toGoalAmount = (input: string): string | null => {
  const n = Number(input);
  return n > 0 ? String(n) : null;
};

/**
 * 예상 배당 조회 오류. 404 중 "Cannot GET …"(아직 배포 전인 서버)은 쉬운 말로 바꾸고,
 * 환율 없음 같은 서버 안내는 그대로 둔다
 */
export const forecastError = (error: unknown): unknown =>
  error instanceof ApiError && error.status === 404 && error.message.startsWith('Cannot ')
    ? new Error('예상 배당은 아직 준비 중이에요. 잠시 뒤 다시 확인해 주세요.')
    : error;
