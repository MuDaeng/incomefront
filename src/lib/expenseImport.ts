import {
  InvalidInputError,
  InvalidSpreadsheetError,
  readSheet,
  SheetNotFoundError,
  type SheetData,
} from 'read-excel-file/universal-single-thread';
import type { ImportExpenseTransactionsRequest, MonthlyExpenseKind } from '../api/types';
import { EXPENSE_KINDS } from './taxReserve';

/** 뱅크샐러드 "데이터 내보내기" 엑셀에서 거래를 읽는 시트 */
export const BANKSALAD_SHEET = '가계부 내역';

/** 한 번에 등록할 수 있는 최대 거래 수 (백엔드 MAX_IMPORT_TRANSACTIONS) */
export const MAX_IMPORT_TRANSACTIONS = 3_000;

const NOT_BANKSALAD = '뱅크샐러드 내보내기 파일이 아닙니다.';

const COLUMNS = {
  date: '날짜',
  time: '시간',
  type: '타입',
  category: '대분류',
  subcategory: '소분류',
  content: '내용',
  amount: '금액',
  currency: '화폐',
  paymentMethod: '결제수단',
} as const;
type Column = keyof typeof COLUMNS;
/** 없으면 뱅크샐러드 파일이 아닌 것으로 보는 열 (화폐는 있을 때만 확인한다) */
const REQUIRED_COLUMNS: Column[] = ['date', 'time', 'type', 'category', 'subcategory', 'content', 'amount', 'paymentMethod'];

/** 저장하는 지출 타입. 이체(카드대금·내 계좌 이체)는 카드 사용과 겹치고 수입은 지출이 아니라 제외한다 */
const EXPENSE_TYPE = '지출';

/** 백엔드 문자열 길이 한도 */
const CATEGORY_MAX = 50;
const CONTENT_MAX = 200;
const PAYMENT_METHOD_MAX = 100;

const DAY_MS = 86_400_000;
const DAY_SECONDS = 86_400;
const pad = (n: number) => String(n).padStart(2, '0');

/** 파일에서 읽은 지출 한 건. 금액은 원 단위 정수, 지출은 양수이고 환불은 음수 */
export interface ExpenseImportRow {
  /** 파일의 행 번호 (헤더가 1행). 목록 key와 오류 위치로 쓴다 */
  row: number;
  /** 'YYYY-MM-DDTHH:mm:ss' (KST 벽시계 시각) */
  occurredAt: string;
  category: string;
  subcategory: string | null;
  content: string;
  amount: number;
  paymentMethod: string;
  kind: MonthlyExpenseKind;
}

export interface ParsedExpenseFile {
  /** 타입이 지출인 거래 (금액 0은 뺐다), 파일 순서 */
  rows: ExpenseImportRow[];
  /** 지출이 아니라서 뺀 행 수 (이체·수입) */
  excludedCount: number;
  /** 금액이 0이라서 뺀 지출 행 수 */
  zeroAmountCount: number;
  /** rows의 가장 이른 날짜와 늦은 날짜 'YYYY-MM-DD' */
  from: string;
  to: string;
}

export type ParseExpenseFileResult = { ok: true; data: ParsedExpenseFile } | { ok: false; error: string };

/** 세무서에 낸 세금 납부를 가르는 내용 단어 (예: "관악(145)부가세", "관악(145)종합세") */
const TAX_PAYMENT_KEYWORDS = ['부가세', '종합세', '세무서'];

/** 대분류가 금융일 때 소분류에 이 단어가 있으면 저축·투자로 돈을 옮긴 것이다 (예: "증권/투자") */
const SAVINGS_SUBCATEGORY_KEYWORDS = ['증권', '투자', '저축', '예금', '적금'];

/**
 * 예금·적금·증권 계좌로 옮긴 돈인지. 뱅크샐러드가 지출로 적지만 쓴 돈이 아니라 내 자산으로 이동한 것이라,
 * 미리보기에서 처음부터 제외 체크를 켜 둔다 (월 지출·세금 적립 채우기에 섞이지 않게). 사용자가 체크를 풀면 등록할 수 있다
 */
export const isSavingsTransfer = ({ category, subcategory }: { category: string; subcategory: string | null }): boolean =>
  category === '금융' && SAVINGS_SUBCATEGORY_KEYWORDS.some((word) => (subcategory ?? '').includes(word));

/**
 * 종류 자동 분류. 위에서부터 첫 규칙이 적용된다.
 * 세무서에 낸 부가세·종합소득세는 뱅크샐러드가 관리비로 분류하기도 하는데,
 * 세금 적립이 따로 계산하는 세금이라 기타(채우기 제외)로 둔다.
 * 국민연금·건강보험은 소분류가 둘 다 "보험"이라 내용(…연금자동이체, …건강자동이체)으로 가른다
 */
export function classifyExpense({
  category,
  subcategory,
  content,
}: {
  category: string;
  subcategory: string | null;
  content: string;
}): MonthlyExpenseKind {
  const sub = subcategory ?? '';
  if (TAX_PAYMENT_KEYWORDS.some((word) => content.includes(word))) return 'OTHER';
  if (content.includes('연금')) return 'NATIONAL_PENSION';
  if (content.includes('건강')) return 'HEALTH_INSURANCE';
  if (category === '주거/통신' && ['전기세', '가스비', '관리비', '수도'].some((name) => sub.includes(name))) {
    return 'UTILITY';
  }
  if (
    category === '주거/통신' ||
    (category === '금융' && sub === '보험') ||
    (category === '온라인쇼핑' && sub === '서비스구독')
  ) {
    return 'FIXED';
  }
  // 저축·투자 이동(isSavingsTransfer)도 여기서 기타가 된다
  if (category === '금융') return 'OTHER';
  return 'LIVING';
}

const isBlank = (value: unknown) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

const text = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return '';
  return String(value).trim();
};

/** 날짜 칸 → 'YYYY-MM-DD'. 엑셀이 날짜(Date, UTC 자정), 일련번호(숫자), 글자 중 무엇으로 줘도 받는다 */
function cellDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    // 일련번호 60(가짜 1900-02-29) 이전은 쓰지 않는다. 1899-12-30이 0일
    if (!Number.isFinite(value) || value < 61) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * DAY_MS).toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/.exec(value.trim());
    if (!m) return null;
    const iso = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    const date = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
  }
  return null;
}

/** 시간 칸 → 하루 중 초(0~86399). 하루 중 비율(숫자), 시간 서식 Date, 'HH:mm:ss' 글자를 받고 초 단위로 반올림한다 */
function cellSeconds(value: unknown): number | null {
  if (isBlank(value)) return 0;
  let seconds: number;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // 시간만 있는 셀은 1899-12-30(UTC) 기준 Date라 하루 단위 나머지가 시각이다 (음수 시각 대비 양수 나머지)
    seconds = Math.round((((value.getTime() % DAY_MS) + DAY_MS) % DAY_MS) / 1000);
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    seconds = Math.round((value % 1) * DAY_SECONDS);
  } else if (typeof value === 'string') {
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
    if (!m) return null;
    seconds = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
  } else {
    return null;
  }
  // 23:59:59.5 같은 값이 다음 날로 넘어가지 않게 한다
  return Math.min(seconds, DAY_SECONDS - 1);
}

const formatSeconds = (seconds: number) =>
  `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;

/** 금액 칸 → 원 단위 정수 (글자는 콤마를 지우고 읽는다). 정수가 아니면 null */
function cellAmount(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value.replaceAll(',', '').trim()) : value;
  if (typeof n !== 'number' || !Number.isSafeInteger(n)) return null;
  return n === 0 ? 0 : n;
}

/**
 * "가계부 내역" 시트의 행(첫 행은 열 제목)을 읽어 지출 거래만 남긴다.
 * 타입이 지출이 아닌 행(이체·수입)은 뺀다. 금액은 부호를 뒤집어 지출이 양수, 환불이 음수가 되고, 0인 행은 뺀다.
 * 종류(`kind`)는 `classifyExpense`로 정한다
 */
export function parseBanksaladSheet(data: SheetData): ParseExpenseFileResult {
  const header = (data[0] ?? []).map(text);
  const index = {} as Record<Column, number>;
  for (const key of Object.keys(COLUMNS) as Column[]) index[key] = header.indexOf(COLUMNS[key]);
  if (REQUIRED_COLUMNS.some((key) => index[key] < 0)) {
    return { ok: false, error: `${NOT_BANKSALAD} (열 제목이 ${BANKSALAD_SHEET} 시트와 다릅니다.)` };
  }

  const rows: ExpenseImportRow[] = [];
  let excludedCount = 0;
  let zeroAmountCount = 0;
  for (let i = 1; i < data.length; i++) {
    const cells = data[i];
    if (cells.every(isBlank)) continue;
    const rowNumber = i + 1;
    if (text(cells[index.type]) !== EXPENSE_TYPE) {
      excludedCount++;
      continue;
    }

    const date = cellDate(cells[index.date]);
    if (!date) return { ok: false, error: `${rowNumber}행의 날짜를 읽지 못했습니다.` };
    const seconds = cellSeconds(cells[index.time]);
    if (seconds === null) return { ok: false, error: `${rowNumber}행의 시간을 읽지 못했습니다.` };
    const amount = cellAmount(cells[index.amount]);
    if (amount === null) return { ok: false, error: `${rowNumber}행의 금액이 원 단위 정수가 아닙니다.` };
    const currency = index.currency >= 0 ? text(cells[index.currency]) : '';
    if (currency && currency !== 'KRW') {
      return { ok: false, error: `${rowNumber}행이 원화(KRW)가 아닌 ${currency} 거래라서 등록할 수 없습니다.` };
    }
    if (amount === 0) {
      zeroAmountCount++;
      continue;
    }

    const category = text(cells[index.category]).slice(0, CATEGORY_MAX) || '미분류';
    const subcategory = text(cells[index.subcategory]).slice(0, CATEGORY_MAX) || null;
    const content = text(cells[index.content]).slice(0, CONTENT_MAX);
    rows.push({
      row: rowNumber,
      occurredAt: `${date}T${formatSeconds(seconds)}`,
      category,
      subcategory,
      content,
      // 뱅크샐러드는 지출을 음수, 환불을 양수로 준다
      amount: -amount,
      paymentMethod: text(cells[index.paymentMethod]).slice(0, PAYMENT_METHOD_MAX),
      kind: classifyExpense({ category, subcategory, content }),
    });
  }

  if (rows.length === 0) {
    return { ok: false, error: '지출 거래가 없어 등록할 수 없습니다. (이체·수입은 등록하지 않습니다.)' };
  }
  const dates = rows.map((r) => r.occurredAt.slice(0, 10)).sort();
  return { ok: true, data: { rows, excludedCount, zeroAmountCount, from: dates[0], to: dates[dates.length - 1] } };
}

/** 뱅크샐러드 엑셀(.xlsx)을 브라우저에서 읽는다. 파일은 서버로 보내지 않고, 읽기 위한 Web Worker도 쓰지 않는다 */
export async function readBanksaladFile(file: Blob): Promise<ParseExpenseFileResult> {
  let data: SheetData;
  try {
    data = await readSheet(file, BANKSALAD_SHEET);
  } catch (error) {
    if (error instanceof SheetNotFoundError) {
      return { ok: false, error: `${NOT_BANKSALAD} ("${BANKSALAD_SHEET}" 시트가 없습니다.)` };
    }
    if (error instanceof InvalidInputError || error instanceof InvalidSpreadsheetError) {
      return { ok: false, error: '엑셀 파일(.xlsx)을 읽지 못했습니다. 비밀번호가 걸렸거나 손상된 파일은 열 수 없습니다.' };
    }
    return { ok: false, error: '파일을 읽지 못했습니다.' };
  }
  return parseBanksaladSheet(data);
}

/** 종류별 금액 합계 (환불은 뺀다). 거래가 없는 종류는 0 */
export function sumByKind(rows: readonly Pick<ExpenseImportRow, 'kind' | 'amount'>[]): Record<MonthlyExpenseKind, number> {
  const totals = Object.fromEntries(EXPENSE_KINDS.map((k) => [k.value, 0])) as Record<MonthlyExpenseKind, number>;
  for (const row of rows) totals[row.kind] += row.amount;
  return totals;
}

/** 거래를 발생 월('YYYY-MM')별로 묶는다. 월은 오름차순이고, 한 달 안의 순서는 입력 순서를 지킨다 */
export function groupRowsByMonth<T extends Pick<ExpenseImportRow, 'occurredAt'>>(
  rows: readonly T[],
): { month: string; rows: T[] }[] {
  const byMonth = new Map<string, T[]>();
  for (const row of rows) {
    const month = row.occurredAt.slice(0, 7);
    const group = byMonth.get(month);
    if (group) group.push(row);
    else byMonth.set(month, [row]);
  }
  return [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([month, group]) => ({ month, rows: group }));
}

/** 거래를 최신순(시각 내림차순)으로 돌려준다. 뱅크샐러드 파일 순서·월별 표와 같고, 같은 시각이면 파일 행 번호순 */
export const sortByOccurredAt = <T extends Pick<ExpenseImportRow, 'occurredAt' | 'row'>>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => (a.occurredAt > b.occurredAt ? -1 : a.occurredAt < b.occurredAt ? 1 : a.row - b.row));

/** POST /expense-transactions/import 본문. 기간(from~to)의 기존 거래를 지우고 rows로 다시 넣는다 */
export function buildExpenseImportRequest(
  rows: readonly ExpenseImportRow[],
  from: string,
  to: string,
): ImportExpenseTransactionsRequest {
  return {
    from,
    to,
    transactions: rows.map((r) => ({
      occurredAt: r.occurredAt,
      category: r.category,
      subcategory: r.subcategory,
      content: r.content,
      amount: String(r.amount),
      paymentMethod: r.paymentMethod,
      kind: r.kind,
    })),
  };
}

/** 분류 표시: "대분류 / 소분류" (소분류가 없으면 대분류만) */
export const expenseCategoryLabel = ({ category, subcategory }: { category: string; subcategory: string | null }): string =>
  subcategory ? `${category} / ${subcategory}` : category;
