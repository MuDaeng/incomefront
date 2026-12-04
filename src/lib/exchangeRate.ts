import { toNumber } from './format';

/** 기준 환율 대비 현재 환율 변동률(%). 둘 중 하나라도 없거나 기준이 0 이하면 null */
export function exchangeRateChange(
  start: string | null | undefined,
  current: string | null | undefined,
): number | null {
  if (!start || !current) return null;
  const s = toNumber(start);
  const c = toNumber(current);
  if (!(s > 0) || Number.isNaN(c)) return null;
  return (c / s - 1) * 100;
}
