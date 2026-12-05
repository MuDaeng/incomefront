import type { CumulativeShareFields } from '../api/types';
import { DIVIDEND_COLOR, PRINCIPAL_COLOR } from './chart';
import { toNumber } from './format';

export interface PrincipalSlice {
  id: 'principal' | 'dividend';
  label: string;
  value: number;
  color: string;
}

export interface PrincipalLegendRow {
  id: 'principal' | 'dividend';
  label: string;
  /** 금액(원, 음수 가능) */
  amount: string;
  /** 원금 대비 %: 서버 값 그대로 (원금 0이면 null) */
  share: string | null;
  color: string;
}

export interface PrincipalAllocation {
  /** 원금(매입금액 합계) */
  purchaseAmount: string;
  /** 파이차트에 그릴 조각 (0 이하는 뺀다) */
  slices: PrincipalSlice[];
  /** 범례 두 줄: 실제 원금, 배당금(세후) */
  rows: PrincipalLegendRow[];
}

/**
 * 원금 구성 파이차트 데이터와 범례 행.
 * 실제 원금(원금 − 세후 배당 누계)이 0 이하면 배당금 한 조각만 그려 100%로 보이게 하고,
 * 범례의 금액·% 는 서버 값 그대로 적는다(음수 포함). % 는 다시 계산하지 않는다.
 */
export function principalAllocation(
  total: CumulativeShareFields & { purchaseAmount: string },
): PrincipalAllocation {
  const rows: PrincipalLegendRow[] = [
    {
      id: 'principal',
      label: '실제 원금',
      amount: total.cumulativePrincipalAmount,
      share: total.cumulativePrincipalShare,
      color: PRINCIPAL_COLOR,
    },
    {
      id: 'dividend',
      label: '배당금(세후)',
      amount: total.cumulativeAfterTaxDividendAmount,
      share: total.cumulativeDividendShare,
      color: DIVIDEND_COLOR,
    },
  ];
  const slices = rows
    .map((r) => ({ id: r.id, label: r.label, value: toNumber(r.amount), color: r.color }))
    .filter((s) => s.value > 0);
  return { purchaseAmount: total.purchaseAmount, slices, rows };
}
