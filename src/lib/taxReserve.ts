import dayjs, { type Dayjs } from 'dayjs';
import type {
  MonthlyExpenseKind,
  TaxBusinessType,
  TaxExpenseMethod,
  TaxExpenseMethodReason,
  TaxExpenseMode,
  TaxReserveExpenseItem,
  TaxReserveFinancialIncome,
  TaxReserveResult,
  TaxReserveSetting,
  UpdateTaxReserveRequest,
} from '../api/types';
import { formatKrw, toNumber } from './format';

/* ---------- 이름표 (백엔드 enum과 같아야 한다: libs/common/src/user/*.enum.ts) ---------- */

export const BUSINESS_TYPES: { value: TaxBusinessType; label: string }[] = [
  { value: 'FREELANCER', label: '3.3% 프리랜서' },
  { value: 'VAT_INVOICE', label: '세금계산서 사업자' },
];

export const EXPENSE_KINDS: { value: MonthlyExpenseKind; label: string }[] = [
  { value: 'NATIONAL_PENSION', label: '국민연금' },
  { value: 'HEALTH_INSURANCE', label: '건강보험' },
  { value: 'LIVING', label: '생활비' },
  { value: 'UTILITY', label: '공과금' },
  { value: 'FIXED', label: '고정비' },
  { value: 'OTHER', label: '기타' },
];

export const expenseKindLabel = (kind: MonthlyExpenseKind): string =>
  EXPENSE_KINDS.find((k) => k.value === kind)?.label ?? kind;

/** 청년창업중소기업 세액감면율(%). 백엔드 STARTUP_REDUCTION_RATES와 같다 */
export const STARTUP_REDUCTION_RATES = [0, 50, 75, 100] as const;

export const EXPENSE_METHOD_LABEL: Record<TaxExpenseMethod, string> = {
  SIMPLE: '단순경비율',
  STANDARD: '기준경비율',
  BOOK: '장부',
};

export const EXPENSE_METHOD_REASON_LABEL: Record<TaxExpenseMethodReason, string> = {
  NEW_BUSINESS: '신규 사업자',
  PREV_REVENUE_BELOW: '직전연도 수입이 단순경비율 기준 미만',
  PREV_REVENUE_MISSING: '직전연도 수입 미입력',
  PREV_REVENUE_ABOVE: '직전연도 수입이 기준 이상',
  CURRENT_REVENUE_ABOVE: '올해 수입이 복식부기 기준 이상',
  BOOK: '장부',
};

/** 금액 입력의 한도: 백엔드 wonAmount(/^\d{1,15}$/) */
const WON_MAX_DIGITS = 15;
const NAME_MAX = 50;
const EXPENSE_MAX = 100;
const YEAR_MIN = 1900;
const YEAR_MAX = 2999;

/* ---------- 입력 정리 ---------- */

/** 금액 입력을 0 이상 정수 문자열로 정리한다 (콤마·소수점·부호 등 숫자가 아닌 글자는 지움) */
export const sanitizeWon = (input: string): string => input.replace(/\D/g, '').slice(0, WON_MAX_DIGITS);

/** 연도 등 정수 입력: 숫자만, 최대 4자리 */
export const sanitizeInt = (input: string, maxDigits = 4): string => input.replace(/\D/g, '').slice(0, maxDigits);

/** 앞자리 0을 없앤 금액 문자열 ('007' → '7', '' → '0') */
const normalizeWon = (value: string): string => value.replace(/^0+(?=\d)/, '') || '0';

/** 목록에서 index 항목을 delta(−1 위, +1 아래)만큼 옮긴 새 배열. 범위를 벗어나면 그대로 */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** 연도 선택지: 올해 기준 앞 2년 ~ 뒤 1년, 선택한 연도가 밖이면 함께 */
export function taxYearOptions(selected: number, current: number): number[] {
  const years = new Set<number>([selected]);
  for (let y = current - 2; y <= current + 1; y++) years.add(y);
  return [...years].sort((a, b) => b - a);
}

/* ---------- 폼 ---------- */

export interface ExpenseRow {
  /** 목록 key (서버에 보내지 않는다) */
  key: number;
  name: string;
  kind: MonthlyExpenseKind;
  monthlyAmount: string;
}

export interface TaxReserveForm {
  businessType: TaxBusinessType;
  monthlyAmount: string;
  contractStart: Dayjs | null;
  /** 비우면 종료 미정 */
  contractEnd: Dayjs | null;
  occupation: string;
  businessStartYear: string;
  previousYearRevenue: string;
  expenseMode: TaxExpenseMode;
  bookExpenses: string;
  doubleEntryBookkeeping: boolean;
  startupReductionRate: number;
  startupReductionStartYear: string;
  dependents: string;
  yellowUmbrella: string;
  otherDeductions: string;
  pensionSavings: string;
  irpContribution: string;
  otherTaxCredits: string;
  electronicFiling: boolean;
  previousYearTax: string;
  expenses: ExpenseRow[];
}

let rowSeq = 0;
export const newExpenseRow = (overrides: Partial<Omit<ExpenseRow, 'key'>> = {}): ExpenseRow => ({
  key: ++rowSeq,
  name: '',
  kind: 'LIVING',
  monthlyAmount: '',
  ...overrides,
});

/** 설정이 없을 때의 빈 폼 (기본값은 백엔드 기본값과 같다) */
export const emptyTaxReserveForm = (year: number, occupation = ''): TaxReserveForm => ({
  businessType: 'FREELANCER',
  monthlyAmount: '',
  contractStart: null,
  contractEnd: null,
  occupation,
  businessStartYear: String(year),
  previousYearRevenue: '',
  expenseMode: 'RATE',
  bookExpenses: '',
  doubleEntryBookkeeping: false,
  startupReductionRate: 0,
  startupReductionStartYear: '',
  dependents: '1',
  yellowUmbrella: '',
  otherDeductions: '',
  pensionSavings: '',
  irpContribution: '',
  otherTaxCredits: '',
  electronicFiling: true,
  previousYearTax: '',
  expenses: [],
});

const zeroToBlank = (value: string): string => (value === '0' ? '' : value);

const parseMonth = (value: string): Dayjs => dayjs(`${value}-01`);

/** 저장된 설정·월 지출을 폼 값으로 (설정이 없으면 빈 폼) */
export function toTaxReserveForm(
  setting: TaxReserveSetting | null,
  expenses: readonly TaxReserveExpenseItem[],
  year: number,
  occupation = '',
): TaxReserveForm {
  if (!setting) return emptyTaxReserveForm(year, occupation);
  return {
    businessType: setting.businessType,
    monthlyAmount: setting.monthlyAmount,
    contractStart: parseMonth(setting.contractStart),
    contractEnd: setting.contractEnd ? parseMonth(setting.contractEnd) : null,
    occupation: setting.occupation,
    businessStartYear: String(setting.businessStartYear),
    previousYearRevenue: setting.previousYearRevenue ?? '',
    expenseMode: setting.expenseMode,
    bookExpenses: zeroToBlank(setting.bookExpenses),
    doubleEntryBookkeeping: setting.doubleEntryBookkeeping,
    startupReductionRate: setting.startupReductionRate,
    startupReductionStartYear:
      setting.startupReductionStartYear === null ? '' : String(setting.startupReductionStartYear),
    dependents: String(setting.dependents),
    yellowUmbrella: zeroToBlank(setting.yellowUmbrella),
    otherDeductions: zeroToBlank(setting.otherDeductions),
    pensionSavings: zeroToBlank(setting.pensionSavings),
    irpContribution: zeroToBlank(setting.irpContribution),
    otherTaxCredits: zeroToBlank(setting.otherTaxCredits),
    electronicFiling: setting.electronicFiling,
    previousYearTax: setting.previousYearTax ?? '',
    expenses: [...expenses]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((e) => newExpenseRow({ name: e.name, kind: e.kind, monthlyAmount: e.monthlyAmount })),
  };
}

export type FormFieldError = Exclude<keyof TaxReserveForm, 'expenses'>;

export interface TaxReserveFormErrors {
  fields: Partial<Record<FormFieldError, string>>;
  /** 행 key별 오류 */
  expenses: Record<number, { name?: string; monthlyAmount?: string }>;
  /** 행 개수 같은 목록 전체 오류 */
  expenseList?: string;
}

const hasErrors = (errors: TaxReserveFormErrors): boolean =>
  Object.keys(errors.fields).length > 0 ||
  Object.keys(errors.expenses).length > 0 ||
  errors.expenseList !== undefined;

const isYear = (value: string): boolean => {
  const n = Number(value);
  return /^\d{4}$/.test(value) && n >= YEAR_MIN && n <= YEAR_MAX;
};

const validMonth = (value: Dayjs | null): value is Dayjs => !!value && value.isValid();

/** 화면 검사. 백엔드 Zod 스키마(updateTaxReserveSchema)와 같은 규칙 */
export function validateTaxReserveForm(form: TaxReserveForm): TaxReserveFormErrors {
  const errors: TaxReserveFormErrors = { fields: {}, expenses: {} };
  const { fields } = errors;

  if (form.monthlyAmount === '') fields.monthlyAmount = '월 계약금을 입력하세요.';
  if (!validMonth(form.contractStart)) fields.contractStart = '계약 시작 월을 입력하세요.';
  if (form.contractEnd !== null) {
    if (!validMonth(form.contractEnd)) fields.contractEnd = '계약 종료 월이 올바르지 않습니다.';
    else if (validMonth(form.contractStart) && form.contractEnd.isBefore(form.contractStart, 'month'))
      fields.contractEnd = '계약 종료 월은 시작 월과 같거나 이후여야 합니다.';
  }
  if (!form.occupation) fields.occupation = '직종을 선택하세요.';
  if (!isYear(form.businessStartYear)) fields.businessStartYear = '개업 연도를 4자리로 입력하세요.';
  if (!/^\d{1,2}$/.test(form.dependents) || Number(form.dependents) < 1)
    fields.dependents = '1명 이상이어야 합니다.';
  if (form.startupReductionRate > 0 && !isYear(form.startupReductionStartYear))
    fields.startupReductionStartYear = '감면 시작 연도를 4자리로 입력하세요.';
  else if (form.startupReductionStartYear !== '' && !isYear(form.startupReductionStartYear))
    fields.startupReductionStartYear = '4자리 연도로 입력하세요.';

  if (form.expenses.length > EXPENSE_MAX) errors.expenseList = `월 지출 항목은 ${EXPENSE_MAX}개까지 등록할 수 있습니다.`;
  for (const row of form.expenses) {
    const name = row.name.trim();
    const rowErrors: { name?: string; monthlyAmount?: string } = {};
    if (name === '') rowErrors.name = '이름을 입력하세요.';
    else if (name.length > NAME_MAX) rowErrors.name = `${NAME_MAX}자까지 입력할 수 있습니다.`;
    if (row.monthlyAmount === '') rowErrors.monthlyAmount = '금액을 입력하세요.';
    if (Object.keys(rowErrors).length > 0) errors.expenses[row.key] = rowErrors;
  }
  return errors;
}

/** 입력이 비었으면 null, 있으면 앞자리 0을 없앤 금액 */
const optionalWon = (value: string): string | null => (value === '' ? null : normalizeWon(value));

/** 폼 → PUT 본문. 입력에 오류가 있으면 오류 목록을 돌려준다 */
export function buildTaxReserveRequest(
  form: TaxReserveForm,
): { ok: true; body: UpdateTaxReserveRequest } | { ok: false; errors: TaxReserveFormErrors } {
  const errors = validateTaxReserveForm(form);
  if (hasErrors(errors) || !form.contractStart) return { ok: false, errors };
  return {
    ok: true,
    body: {
      businessType: form.businessType,
      monthlyAmount: normalizeWon(form.monthlyAmount),
      contractStart: form.contractStart.format('YYYY-MM'),
      contractEnd: form.contractEnd ? form.contractEnd.format('YYYY-MM') : null,
      occupation: form.occupation,
      businessStartYear: Number(form.businessStartYear),
      previousYearRevenue: optionalWon(form.previousYearRevenue),
      expenseMode: form.expenseMode,
      bookExpenses: normalizeWon(form.bookExpenses),
      dependents: Number(form.dependents),
      yellowUmbrella: normalizeWon(form.yellowUmbrella),
      otherDeductions: normalizeWon(form.otherDeductions),
      startupReductionRate: form.startupReductionRate,
      startupReductionStartYear: form.startupReductionStartYear === '' ? null : Number(form.startupReductionStartYear),
      pensionSavings: normalizeWon(form.pensionSavings),
      irpContribution: normalizeWon(form.irpContribution),
      doubleEntryBookkeeping: form.doubleEntryBookkeeping,
      electronicFiling: form.electronicFiling,
      otherTaxCredits: normalizeWon(form.otherTaxCredits),
      previousYearTax: optionalWon(form.previousYearTax),
      expenses: form.expenses.map((e) => ({
        name: e.name.trim(),
        kind: e.kind,
        monthlyAmount: normalizeWon(e.monthlyAmount),
      })),
    },
  };
}

/**
 * 400 응답 본문에서 한 필드의 오류 문구를 찾는다 (Zod 이슈 { path, message }가 message 또는 errors 배열에 들어온다).
 * 화면 검사를 통과한 뒤 서버만 거절한 경우에 그 필드 아래에 보여 주려는 것
 */
export function serverFieldError(error: unknown, field: string): string | null {
  const body = (error as { body?: unknown } | null)?.body;
  if (!body || typeof body !== 'object') return null;
  const { message, errors } = body as { message?: unknown; errors?: unknown };
  for (const list of [message, errors]) {
    if (!Array.isArray(list)) continue;
    for (const issue of list) {
      if (!issue || typeof issue !== 'object') continue;
      const { path, message: text } = issue as { path?: unknown; message?: unknown };
      const first = Array.isArray(path) ? path[0] : path;
      if (first === field && typeof text === 'string') return text;
    }
  }
  return null;
}

/* ---------- 결과 표시 ---------- */

/** 비율 문자열을 %로: '0.752' → '75.2%', '0.15' → '15%' */
export function formatRatio(value: string | null | undefined): string {
  const n = toNumber(value);
  if (Number.isNaN(n)) return '-';
  return `${Number((n * 100).toFixed(2))}%`;
}

/** 5월 납부액: 음수면 환급 예상(절댓값으로 보여 주고 이름을 바꾼다) */
export function settlement(value: string): { refund: boolean; amount: number } {
  const n = toNumber(value);
  return { refund: n < 0, amount: Math.abs(n) };
}

const isPositive = (value: string | null | undefined): boolean => toNumber(value) > 0;

/** 장부를 쓰지 않아 무기장가산세가 붙는지 */
export const hasNoBookkeepingPenalty = (result: TaxReserveResult): boolean => isPositive(result.noBookkeepingPenalty);

export interface CashFlowRow {
  key: string;
  label: string;
  /** 부호 없는 금액 */
  amount: string;
  /** 합계에 더하는지 빼는지 */
  sign: '+' | '-';
}

/** 월 현금흐름: 월 입금액 − 종소세 적립 − 부가세 적립(세금계산서일 때만) − 월 지출 합계 = 월 남는 돈 */
export function cashFlowRows(result: TaxReserveResult): CashFlowRow[] {
  return [
    { key: 'deposit', label: '월 입금액', amount: result.monthlyDeposit, sign: '+' },
    { key: 'reserve', label: '월 종소세 적립', amount: result.monthlyReserve, sign: '-' },
    ...(isPositive(result.monthlyVat)
      ? [{ key: 'vat', label: '월 부가세 적립', amount: result.monthlyVat, sign: '-' as const }]
      : []),
    { key: 'expenses', label: '월 지출 합계', amount: result.monthlyExpenses, sign: '-' },
  ];
}

/** 지출 종류별 합계 중 0이 아닌 것 (enum 순서 유지) */
export const expenseKindTotals = (result: TaxReserveResult) =>
  result.expensesByKind.filter((e) => isPositive(e.amount));

export interface InfoRow {
  label: string;
  value: string;
}

/** 경비 "직종 경비율 자동"일 때 읽기 전용으로 보여 줄 적용 경비율 정보. 초과율·배율은 없으면 뺀다 */
export function expenseRateRows(result: TaxReserveResult): InfoRow[] {
  const rows: InfoRow[] = [
    { label: '적용 업종코드', value: result.industryCode },
    { label: '판정', value: EXPENSE_METHOD_LABEL[result.expenseMethod] },
    { label: '판정 이유', value: EXPENSE_METHOD_REASON_LABEL[result.expenseMethodReason] },
    result.expenseMethod === 'STANDARD'
      ? { label: '적용 경비율', value: `기준경비율 ${formatRatio(result.standardRate)}` }
      : { label: '적용 경비율', value: `단순경비율 ${formatRatio(result.simpleRate)}` },
  ];
  if (result.excessRate !== null) rows.push({ label: '초과율', value: formatRatio(result.excessRate) });
  if (result.multiplier !== null) rows.push({ label: '배율', value: `${Number(result.multiplier)}배` });
  return rows;
}

/** 금융소득 카드: 2,000만 원 기준 대비 비율(%, 화면 막대용으로 100을 넘기지 않음)과 원래 비율 */
export function financialIncomeShare(financial: TaxReserveFinancialIncome): { percent: number; barPercent: number } {
  const threshold = toNumber(financial.threshold);
  const percent = threshold > 0 ? (toNumber(financial.krwAmount) / threshold) * 100 : 0;
  const safe = Number.isFinite(percent) ? percent : 0;
  return { percent: safe, barPercent: Math.min(100, safe) };
}

export interface EvidenceRow {
  key: string;
  label: string;
  value: string;
  note?: string;
  /** 1이면 들여써서 위 항목의 구성 요소로 보여 준다 */
  level: 0 | 1;
  /** 소계·결과 줄 */
  emphasis?: boolean;
}

/** 계산 근거 표의 줄. 위에서 아래로 수입 → … → 월 적립액 순서 */
export function evidenceRows(r: TaxReserveResult): EvidenceRow[] {
  const krw = formatKrw;
  const minus = (value: string) => `-${krw(value)}`;
  const may = settlement(r.mayPayment);
  const mayLocal = settlement(r.mayLocalPayment);

  const expenseNote =
    r.expenseMethod === 'BOOK'
      ? '장부 경비 + 건강보험료'
      : r.expenseMethod === 'SIMPLE'
        ? `단순경비율 ${formatRatio(r.simpleRate)}${r.excessRate !== null ? ` (초과분 ${formatRatio(r.excessRate)})` : ''}`
        : `기준경비율 ${formatRatio(r.standardRate)}${r.multiplier !== null ? ` · 배율 ${Number(r.multiplier)}배` : ''}`;

  const rows: EvidenceRow[] = [
    { key: 'revenue', label: `수입 (${r.months}개월)`, value: krw(r.revenue), level: 0 },
    { key: 'expenses', label: '필요경비', value: minus(r.necessaryExpenses), note: expenseNote, level: 0 },
    { key: 'income', label: '소득금액', value: krw(r.incomeAmount), level: 0, emphasis: true },
    { key: 'basic', label: '기본공제', value: minus(r.basicDeduction), level: 1 },
    { key: 'pension', label: '국민연금 소득공제', value: minus(r.pensionDeduction), note: `연 납입액 ${krw(r.pensionYear)}`, level: 1 },
    {
      key: 'umbrella',
      label: '노란우산공제',
      value: minus(r.yellowUmbrellaDeduction),
      note: `한도 ${krw(r.yellowUmbrellaLimit)}`,
      level: 1,
    },
    { key: 'otherDeduction', label: '기타 소득공제', value: minus(r.otherDeductions), level: 1 },
    { key: 'deductions', label: '소득공제 합계', value: minus(r.totalDeductions), level: 0 },
    { key: 'base', label: '과세표준', value: krw(r.taxBase), level: 0, emphasis: true },
    {
      key: 'rate',
      label: '세율 · 누진공제',
      value: formatRatio(r.taxRate),
      note: `누진공제 ${krw(r.progressiveDeduction)}`,
      level: 0,
    },
    { key: 'calculated', label: '산출세액', value: krw(r.calculatedTax), level: 0, emphasis: true },
    {
      key: 'startup',
      label: '청년창업감면',
      value: minus(r.startupReduction),
      note: r.startupReductionApplied ? '적용' : '해당 없음',
      level: 0,
    },
    {
      key: 'pensionCredit',
      label: '연금계좌 세액공제',
      value: minus(r.pensionCredit),
      note: `공제율 ${formatRatio(r.pensionCreditRate)}`,
      level: 1,
    },
    { key: 'bookCredit', label: '기장세액공제', value: minus(r.bookkeepingCredit), level: 1 },
    { key: 'standardCredit', label: '표준세액공제', value: minus(r.standardCredit), level: 1 },
    { key: 'filingCredit', label: '전자신고세액공제', value: minus(r.electronicFilingCredit), level: 1 },
    { key: 'otherCredit', label: '기타 세액공제', value: minus(r.otherTaxCredits), level: 1 },
    {
      key: 'credits',
      label: '세액공제 적용액',
      value: minus(r.appliedTaxCredits),
      note: `공제 합계 ${krw(r.totalTaxCredits)} (감면 후 세액까지만 공제)`,
      level: 0,
    },
    { key: 'penalty', label: '무기장가산세', value: krw(r.noBookkeepingPenalty), note: '산출세액의 20%', level: 0 },
    { key: 'determined', label: '결정세액', value: krw(r.determinedTax), level: 0, emphasis: true },
    { key: 'local', label: '지방소득세', value: krw(r.localTax), note: '결정세액의 10%', level: 0 },
    { key: 'withheld', label: '기납부: 원천징수 3%', value: minus(r.withheldTax), level: 1 },
    { key: 'withheldLocal', label: '기납부: 원천징수 0.3% (지방소득세)', value: minus(r.withheldLocalTax), level: 1 },
    { key: 'interim', label: '기납부: 중간예납', value: minus(r.interimPrepayment), level: 1 },
    {
      key: 'may',
      label: may.refund ? '5월 종합소득세 환급 예상' : '5월 종합소득세 납부',
      value: krw(may.amount),
      level: 0,
      emphasis: true,
    },
    {
      key: 'mayLocal',
      label: mayLocal.refund ? '5월 지방소득세 환급 예상' : '5월 지방소득세 납부',
      value: krw(mayLocal.amount),
      level: 0,
    },
    {
      key: 'reserveTotal',
      label: '연 적립 합계',
      value: krw(r.reserveTotal),
      note: '5월 납부액(환급은 0으로 봄) + 11월 중간예납',
      level: 0,
      emphasis: true,
    },
    { key: 'monthlyReserve', label: '월 적립액', value: krw(r.monthlyReserve), note: `${r.months}개월로 나눠 올림`, level: 0, emphasis: true },
  ];
  return rows;
}
