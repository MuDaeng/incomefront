/** 'YYYY-MM-DD'에 days일을 더한 날짜 (UTC 날짜 계산이라 시간대 영향 없음, 음수면 뺌) */
export const addIsoDays = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
