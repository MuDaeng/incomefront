import type { DividendForecastType, MonthlyExpenseKind } from '../api/types';

/** 차트 공통 색상 (라이트/다크 모두에서 구분되는 톤) */
export const CHART_COLORS = [
  '#1B9E77',
  '#E6862A',
  '#4C72B0',
  '#C44E52',
  '#8172B3',
  '#2CA6A4',
  '#9A9A9A',
];

export const KRW_COLOR = CHART_COLORS[0];
export const USD_COLOR = CHART_COLORS[1];

/** 기간 수익률 종목별 수익 기여: 평가손익(KRW_COLOR)·배당금(USD_COLOR)에 쌓는 매매손익 */
export const REALIZED_COLOR = CHART_COLORS[2];

/** 자산 구성 카드 원금 탭: 실제 원금 / 세후 배당금 */
export const PRINCIPAL_COLOR = CHART_COLORS[2];
export const DIVIDEND_COLOR = CHART_COLORS[1];

/** 예금 시뮬레이터 항목별 선 색 (항목 id 순서). CHART_COLORS는 파랑·보라가 비슷해 여러 선을 겹치면 구분되지 않는다 */
export const DEPOSIT_COLORS = ['#1B9E77', '#7A5AF0', '#D9771E', '#2A86D8', '#A08A00', '#C2569B'];

/** 예상 배당 월별 막대: 상태별 색 (시장 색과 따로), 추정은 확정 색을 옅게 */
export const FORECAST_COLORS: Record<DividendForecastType, string> = {
  PAID: CHART_COLORS[0],
  CONFIRMED: CHART_COLORS[2],
  ESTIMATED: `${CHART_COLORS[2]}66`,
};

/** 지출 내역 월별 막대: 종류별 색 (빨강은 시장 색이라 쓰지 않는다) */
export const EXPENSE_KIND_COLORS: Record<MonthlyExpenseKind, string> = {
  NATIONAL_PENSION: CHART_COLORS[4],
  HEALTH_INSURANCE: CHART_COLORS[5],
  LIVING: CHART_COLORS[1],
  UTILITY: CHART_COLORS[2],
  FIXED: CHART_COLORS[0],
  OTHER: CHART_COLORS[6],
};
