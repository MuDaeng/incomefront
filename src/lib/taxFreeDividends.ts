import type { Currency } from '../api/types';
import { formatDate } from './format';

/** 메모 최대 길이 (백엔드 tax-free-dividend.schema.ts와 같게) */
export const TAX_FREE_MEMO_MAX = 255;

export interface TaxFreeDividendForm {
  currency: Currency | null;
  /** 'YYYY-MM-DD' */
  from: string | null;
  /** 'YYYY-MM-DD', 없으면 끝 없음 */
  to: string | null;
  memo: string;
}

/**
 * 감액배당(비과세) 기간 등록 폼 검증 (백엔드 스키마와 같은 규칙). 문제가 없으면 null.
 * 종목 선택·시작일 필수, 국내(KRW) 종목만, 시작일 ≤ 마지막일, 메모 255자 이하
 */
export function validateTaxFreeDividend(form: TaxFreeDividendForm): string | null {
  if (!form.currency) return '종목을 선택하세요.';
  if (form.currency !== 'KRW') return '국내 종목만 지정할 수 있어요. (미국 배당 원천징수는 그대로)';
  if (!form.from) return '시작 지급일을 입력하세요.';
  if (form.to && form.from > form.to) return '시작일은 종료일과 같거나 이전이어야 합니다.';
  if (form.memo.trim().length > TAX_FREE_MEMO_MAX) return `메모는 ${TAX_FREE_MEMO_MAX}자 이하여야 합니다.`;
  return null;
}

/** 'YYYY.MM.DD ~ YYYY.MM.DD', 끝이 없으면 'YYYY.MM.DD ~ 끝 없음' */
export function taxFreeRangeLabel(from: string, to: string | null): string {
  return `${formatDate(from)} ~ ${to ? formatDate(to) : '끝 없음'}`;
}
