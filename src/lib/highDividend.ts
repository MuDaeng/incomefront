import type { Currency } from '../api/types';

/** 분리과세가 적용되는 배당 지급 연도 (백엔드 high-dividend-company.schema.ts와 같게) */
export const HIGH_DIVIDEND_YEARS = [2026, 2027, 2028, 2029] as const;

/** 메모 최대 길이 (백엔드 스키마와 같게) */
export const HIGH_DIVIDEND_MEMO_MAX = 255;

/** 고배당기업 목록을 확인하는 곳 (KIND 기업 밸류업 정보). 고정 주소라 링크로 둔다 */
export const HIGH_DIVIDEND_SOURCE_URL = 'https://kind.krx.co.kr/valueup/dividend.do?method=valueupHighDividendMain';

/** 등록 창의 처음 연도: 올해, 대상 연도 밖이면 가장 가까운 대상 연도 */
export function defaultHighDividendYear(currentYear: number): number {
  const first = HIGH_DIVIDEND_YEARS[0];
  const last = HIGH_DIVIDEND_YEARS[HIGH_DIVIDEND_YEARS.length - 1];
  return Math.min(last, Math.max(first, currentYear));
}

/** 등록 폼 검증 (백엔드와 같은 규칙, ETF·리츠 여부는 서버가 거절한다). 문제가 없으면 null */
export function validateHighDividendCompany(form: { currency: Currency | null; memo: string }): string | null {
  if (!form.currency) return '종목을 선택하세요.';
  if (form.currency !== 'KRW') return '국내 종목만 등록할 수 있어요.';
  if (form.memo.trim().length > HIGH_DIVIDEND_MEMO_MAX) return `메모는 ${HIGH_DIVIDEND_MEMO_MAX}자 이하여야 합니다.`;
  return null;
}
