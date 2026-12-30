import dayjs, { type Dayjs } from 'dayjs';
import type {
  ExpenseFillItem,
  MonthlyExpenseKind,
  TaxBusinessType,
  TaxExpenseMethod,
  TaxExpenseMethodReason,
  TaxExpenseMode,
  TaxHealthInsuranceType,
  TaxReserveContract,
  TaxReserveExpenseItem,
  TaxReserveFinancialIncomeForecast,
  TaxReserveFinancialIncomeTaxCalculation,
  TaxReservePeriod,
  TaxReserveResponse,
  TaxReserveResult,
  TaxReserveSetting,
  UpdateTaxReserveRequest,
} from '../api/types';
import { formatKrw, formatKrwCompact, toNumber } from './format';

/* ---------- 이름표 (백엔드 enum과 같아야 한다: libs/common/src/user/*.enum.ts) ---------- */

export const BUSINESS_TYPES: { value: TaxBusinessType; label: string }[] = [
  // 원천징수율은 해마다 달라져(2027년부터 3.3% → 2.2%) 이름에 숫자를 넣지 않는다
  { value: 'FREELANCER', label: '원천징수 프리랜서' },
  { value: 'VAT_INVOICE', label: '세금계산서 사업자' },
];

export const HEALTH_INSURANCE_TYPES: { value: TaxHealthInsuranceType; label: string }[] = [
  { value: 'REGIONAL', label: '지역가입자' },
  { value: 'EMPLOYEE', label: '직장가입자' },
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

const NAME_MAX = 50;
/** 월 지출 항목 최대 개수 (백엔드 expenses 배열 한도) */
export const EXPENSE_MAX = 100;
export const CONTRACT_MAX = 20;
const YEAR_MIN = 1900;
const YEAR_MAX = 2999;

/* ---------- 입력 정리 ---------- */

/** 앞자리 0을 없앤 금액 문자열 ('007' → '7', '' → '0') */
const normalizeWon = (value: string): string => value.replace(/^0+(?=\d)/, '') || '0';

/* ---------- 노무제공자 고용·산재보험료 자동 계산 ---------- */

/**
 * 노무제공자(특수고용) 보험료 요율. 출처: 고용노동부고시 제2026-46호 (시행 2026-07-01 ~ 2027-06-30).
 * 고시가 바뀌면 이 값과 docs/screens/tax-reserve.md를 같이 고친다. 모두 만분율(1/10000)이다.
 * - expenseDeduction: 소프트웨어기술자 필요경비 공제율 20.9%. 보수액 = 월 계약금 × (1 − 공제율)
 * - employment: 노무제공자 고용보험료율 1.6% (본인과 사업주가 반씩 부담)
 * - industrialAccident: 소프트웨어기술자 산재보험료율 5‰
 * - commutingAccident: 출퇴근재해 요율 0.6‰ (산재와 함께 부과)
 */
export const LABOR_INSURANCE_RATES = {
  expenseDeduction: 2090,
  employment: 160,
  industrialAccident: 50,
  commutingAccident: 6,
} as const;

const RATE_SCALE = 10000n;
/** 본인 부담은 사업주와 반씩 */
const EMPLOYEE_SHARE_DIVISOR = 2n;
/** 보험료는 10원 미만 절사 */
const INSURANCE_UNIT = 10n;

/** 월 계약금이 숫자(0 이상 정수)로 양수인지. 자동 계산 버튼을 켤지 정할 때 쓴다 */
export const hasLaborInsuranceBase = (monthlyAmount: string): boolean => /^\d+$/.test(monthlyAmount) && BigInt(monthlyAmount) > 0n;

/**
 * 월 계약금(공급가액, 부가세 제외)으로 본인 부담 고용·산재보험료(월)를 계산한다.
 * 보수액 = 월 계약금 × (1 − 0.209) 원 미만 절사, 각 보험료 = 보수액 × 요율 ÷ 2 의 10원 미만 절사.
 * 정수(BigInt)로만 계산해 부동소수 오차가 없다. 예: 4,500,000 → 보수액 3,559,500 → 고용 28,470 · 산재 9,960.
 * 빈 값·0·숫자가 아닌 값은 둘 다 '0'
 */
export function laborInsuranceOf(monthlyAmount: string): {
  employmentInsurance: string;
  industrialAccidentInsurance: string;
} {
  if (!hasLaborInsuranceBase(monthlyAmount)) return { employmentInsurance: '0', industrialAccidentInsurance: '0' };
  const remuneration = (BigInt(monthlyAmount) * (RATE_SCALE - BigInt(LABOR_INSURANCE_RATES.expenseDeduction))) / RATE_SCALE;
  const premium = (rate: number): string =>
    String(((remuneration * BigInt(rate)) / (RATE_SCALE * EMPLOYEE_SHARE_DIVISOR * INSURANCE_UNIT)) * INSURANCE_UNIT);
  return {
    employmentInsurance: premium(LABOR_INSURANCE_RATES.employment),
    industrialAccidentInsurance: premium(LABOR_INSURANCE_RATES.industrialAccident + LABOR_INSURANCE_RATES.commutingAccident),
  };
}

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

export interface ContractRow {
  /** 목록 key (서버에 보내지 않는다) */
  key: number;
  start: Dayjs | null;
  /** 비우면 그해 12월까지 */
  end: Dayjs | null;
  monthlyAmount: string;
  /** 본인 부담 고용보험료(월). 빈칸 = 0. 옵션(laborInsurance)이 꺼져도 값은 들고 있다가 저장한다 */
  employmentInsurance: string;
  /** 본인 부담 산재보험료(월). 빈칸 = 0 */
  industrialAccidentInsurance: string;
}

export interface TaxReserveForm {
  businessType: TaxBusinessType;
  /** 1~20개 */
  contracts: ContractRow[];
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
  hometownDonation: string;
  electronicFiling: boolean;
  excludeNoBookkeepingPenalty: boolean;
  /** 특수고용(노무제공자) 고용·산재보험료를 계약업체가 떼고 입금 */
  laborInsurance: boolean;
  /** 일한 다음 달에 대금을 받음 (원천징수 프리랜서만 화면에 보인다) */
  paidNextMonth: boolean;
  previousYearTax: string;
  /** 앱에 없는 이자·배당의 연 합계(세전) */
  otherFinancialIncome: string;
  /** '' = 선택 안 함 */
  healthInsuranceType: TaxHealthInsuranceType | '';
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

/**
 * 거래내역 월평균 줄(`GET /expense-transactions/summary`의 fillItems)을 월 지출 행으로 바꾼다.
 * 항목 개수 한도(EXPENSE_MAX)를 넘는 줄은 뒤에서부터 버리고 버린 개수를 함께 돌려준다 (서버가 연금·보험·공과금·고정비·생활비 순, 금액 큰 순으로 준다)
 */
export function expenseRowsFromFillItems(items: readonly ExpenseFillItem[]): { rows: ExpenseRow[]; dropped: number } {
  const kept = items.slice(0, EXPENSE_MAX);
  return {
    rows: kept.map((i) => newExpenseRow({ name: i.name, kind: i.kind, monthlyAmount: i.monthlyAmount })),
    dropped: items.length - kept.length,
  };
}

export const newContractRow = (overrides: Partial<Omit<ContractRow, 'key'>> = {}): ContractRow => ({
  key: ++rowSeq,
  start: null,
  end: null,
  monthlyAmount: '',
  employmentInsurance: '',
  industrialAccidentInsurance: '',
  ...overrides,
});

/** 설정이 없을 때의 빈 폼 (기본값은 백엔드 기본값과 같다) */
export const emptyTaxReserveForm = (year: number, occupation = ''): TaxReserveForm => ({
  businessType: 'FREELANCER',
  contracts: [newContractRow()],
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
  hometownDonation: '',
  electronicFiling: true,
  excludeNoBookkeepingPenalty: false,
  laborInsurance: false,
  paidNextMonth: false,
  previousYearTax: '',
  otherFinancialIncome: '',
  healthInsuranceType: '',
  expenses: [],
});

const zeroToBlank = (value: string): string => (value === '0' ? '' : value);

const parseMonth = (value: string): Dayjs => dayjs(`${value}-01`);

/** 저장된 계약(그 연도 것)을 폼 행으로 (없으면 빈 행 하나) */
const toContractRows = (contracts: readonly TaxReserveContract[]): ContractRow[] =>
  contracts.length > 0
    ? contracts.map((c) =>
        newContractRow({
          start: parseMonth(c.start),
          end: c.end ? parseMonth(c.end) : null,
          monthlyAmount: c.monthlyAmount,
          employmentInsurance: zeroToBlank(c.employmentInsurance),
          industrialAccidentInsurance: zeroToBlank(c.industrialAccidentInsurance),
        }),
      )
    : [newContractRow()];

/** 그 연도의 설정·계약·월 지출을 폼 값으로 (그 연도 설정이 없으면 기본값 폼에 그 연도 계약만 채운다) */
export function toTaxReserveForm(
  setting: TaxReserveSetting | null,
  contracts: readonly TaxReserveContract[],
  expenses: readonly TaxReserveExpenseItem[],
  year: number,
  occupation = '',
): TaxReserveForm {
  if (!setting) return { ...emptyTaxReserveForm(year, occupation), contracts: toContractRows(contracts) };
  return {
    businessType: setting.businessType,
    contracts: toContractRows(contracts),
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
    hometownDonation: zeroToBlank(setting.hometownDonation),
    electronicFiling: setting.electronicFiling,
    excludeNoBookkeepingPenalty: setting.excludeNoBookkeepingPenalty,
    laborInsurance: setting.laborInsurance,
    paidNextMonth: setting.paidNextMonth ?? false,
    previousYearTax: setting.previousYearTax ?? '',
    otherFinancialIncome: zeroToBlank(setting.otherFinancialIncome ?? '0'),
    healthInsuranceType: setting.healthInsuranceType ?? '',
    expenses: [...expenses]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((e) => newExpenseRow({ name: e.name, kind: e.kind, monthlyAmount: e.monthlyAmount })),
  };
}

/* ---------- 앞 연도 설정 복사 ---------- */

/** 빈 폼(그 연도 설정이 없을 때의 기본값)과 다른 값이 하나라도 있는지. 앞 연도 설정을 복사하기 전에 덮어쓰기를 확인할지 정한다 */
export function hasTaxReserveInput(form: TaxReserveForm, year: number, occupation = ''): boolean {
  // 행 key는 만들 때마다 달라지므로 비교에서 뺀다
  const snapshot = (f: TaxReserveForm) => JSON.stringify(f, (name, value: unknown) => (name === 'key' ? undefined : value));
  return snapshot(form) !== snapshot(emptyTaxReserveForm(year, occupation));
}

/**
 * 앞 연도(year − 1) 응답의 설정을 year의 폼으로 옮긴다. 앞 연도 설정이 없으면 null.
 * - 계약은 앞 연도 12월에 유효한 것(종료 비움 또는 12월 종료)만 year 1월 시작, 종료 비움으로 옮긴다. 없으면 빈 행 하나
 * - 직전연도 수입·전년도 결정세액은 앞 연도에 저장한 값(2년 전 값)이 아니라 year 응답(current)의
 *   previousYearContractRevenue·previousYearEstimatedTax로 채운다 (null이면 비움)
 * - 나머지 설정과 월 지출 항목은 그대로
 */
export function copyTaxReserveForm(
  previous: TaxReserveResponse,
  current: Pick<TaxReserveResponse, 'previousYearContractRevenue' | 'previousYearEstimatedTax'>,
  year: number,
): TaxReserveForm | null {
  if (!previous.setting) return null;
  const december = `${year - 1}-12`;
  const contracts = previous.contracts
    .filter((c) => c.end === null || c.end === december)
    .map((c) => ({ ...c, start: `${year}-01`, end: null }));
  return {
    ...toTaxReserveForm(previous.setting, contracts, previous.expenses, year),
    previousYearRevenue: current.previousYearContractRevenue ?? '',
    previousYearTax: current.previousYearEstimatedTax ?? '',
  };
}

export type FormFieldError = Exclude<keyof TaxReserveForm, 'expenses' | 'contracts'>;

export interface TaxReserveFormErrors {
  fields: Partial<Record<FormFieldError, string>>;
  /** 행 key별 오류 */
  expenses: Record<number, { name?: string; monthlyAmount?: string }>;
  /** 행 개수 같은 목록 전체 오류 */
  expenseList?: string;
  /** 계약 행 key별 오류 */
  contracts: Record<number, ContractRowErrors>;
  contractList?: string;
}

export interface ContractRowErrors {
  start?: string;
  end?: string;
  monthlyAmount?: string;
  employmentInsurance?: string;
  industrialAccidentInsurance?: string;
}

const hasErrors = (errors: TaxReserveFormErrors): boolean =>
  Object.keys(errors.fields).length > 0 ||
  Object.keys(errors.expenses).length > 0 ||
  Object.keys(errors.contracts).length > 0 ||
  errors.expenseList !== undefined ||
  errors.contractList !== undefined;

const isYear = (value: string): boolean => {
  const n = Number(value);
  return /^\d{4}$/.test(value) && n >= YEAR_MIN && n <= YEAR_MAX;
};

const validMonth = (value: Dayjs | null): value is Dayjs => !!value && value.isValid();

/** 두 계약 기간이 한 달이라도 겹치는지 (종료 비움 = 끝 없음) */
const overlaps = (a: ContractRow, b: ContractRow): boolean =>
  validMonth(a.start) &&
  validMonth(b.start) &&
  (b.end === null || !validMonth(b.end) || !a.start.isAfter(b.end, 'month')) &&
  (a.end === null || !validMonth(a.end) || !b.start.isAfter(a.end, 'month'));

const CONTRACT_END_ORDER = '계약 종료 월은 시작 월과 같거나 이후여야 합니다.';
const CONTRACT_OVERLAP = '다른 계약과 기간이 겹칩니다.';
/** 월 보험료는 비우면 0, 값이 있으면 0 이상 정수 (백엔드 wonAmount와 같다) */
const INSURANCE_NOT_WON = '0 이상 정수로 입력하세요.';
const isWon = (value: string): boolean => value === '' || /^\d{1,14}$/.test(value);
/** 계약의 시작·종료 월은 저장하는 연도 안이어야 한다 (백엔드와 같은 문구) */
const contractOutOfYear = (year: number): string => `${year}년 안의 월이어야 합니다.`;

/** 계약 월 선택기가 고를 수 있는 범위: 그 연도의 1~12월 */
export const contractMonthBounds = (year: number): { minDate: Dayjs; maxDate: Dayjs } => {
  const start = dayjs(`${year}-01-01`);
  return { minDate: start, maxDate: start.endOf('year') };
};

/** 계약 목록 검사. 겹침은 백엔드처럼 배열에서 뒤쪽 계약의 시작 월에 표시한다 */
function validateContracts(
  contracts: readonly ContractRow[],
  year: number,
  laborInsurance: boolean,
  errors: TaxReserveFormErrors,
) {
  if (contracts.length < 1) errors.contractList = '계약을 1개 이상 입력하세요.';
  else if (contracts.length > CONTRACT_MAX) errors.contractList = `계약은 ${CONTRACT_MAX}개까지 등록할 수 있습니다.`;
  contracts.forEach((c, i) => {
    const rowErrors: ContractRowErrors = {};
    if (!validMonth(c.start)) rowErrors.start = '시작 월을 입력하세요.';
    else if (c.start.year() !== year) rowErrors.start = contractOutOfYear(year);
    if (c.end !== null) {
      if (!validMonth(c.end)) rowErrors.end = '종료 월이 올바르지 않습니다.';
      else if (c.end.year() !== year) rowErrors.end = contractOutOfYear(year);
      else if (validMonth(c.start) && c.end.isBefore(c.start, 'month')) rowErrors.end = CONTRACT_END_ORDER;
    }
    if (c.monthlyAmount === '') rowErrors.monthlyAmount = '월 계약금을 입력하세요.';
    // 옵션이 꺼져 있으면 칸이 숨겨져 있으므로 보험료는 검사하지 않는다
    if (laborInsurance) {
      if (!isWon(c.employmentInsurance)) rowErrors.employmentInsurance = INSURANCE_NOT_WON;
      if (!isWon(c.industrialAccidentInsurance)) rowErrors.industrialAccidentInsurance = INSURANCE_NOT_WON;
    }
    if (
      !rowErrors.start &&
      !rowErrors.end &&
      contracts.slice(0, i).some((earlier) => overlaps(earlier, c))
    )
      rowErrors.start = CONTRACT_OVERLAP;
    if (Object.keys(rowErrors).length > 0) errors.contracts[c.key] = rowErrors;
  });
}

/** 화면 검사. 백엔드 Zod 스키마(updateTaxReserveSchema)와 같은 규칙. year는 저장하는 연도(계약 월이 이 연도 안이어야 한다) */
export function validateTaxReserveForm(form: TaxReserveForm, year: number): TaxReserveFormErrors {
  const errors: TaxReserveFormErrors = { fields: {}, expenses: {}, contracts: {} };
  const { fields } = errors;

  validateContracts(form.contracts, year, form.laborInsurance, errors);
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

/** 폼 → PUT 본문. year는 설정·월 지출을 저장할 연도. 입력에 오류가 있으면 오류 목록을 돌려준다 */
export function buildTaxReserveRequest(
  form: TaxReserveForm,
  year: number,
): { ok: true; body: UpdateTaxReserveRequest } | { ok: false; errors: TaxReserveFormErrors } {
  const errors = validateTaxReserveForm(form, year);
  if (hasErrors(errors)) return { ok: false, errors };
  return {
    ok: true,
    body: {
      year,
      businessType: form.businessType,
      contracts: form.contracts.map((c) => ({
        start: (c.start as Dayjs).format('YYYY-MM'),
        end: c.end ? c.end.format('YYYY-MM') : null,
        monthlyAmount: normalizeWon(c.monthlyAmount),
        employmentInsurance: normalizeWon(c.employmentInsurance),
        industrialAccidentInsurance: normalizeWon(c.industrialAccidentInsurance),
      })),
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
      hometownDonation: normalizeWon(form.hometownDonation),
      excludeNoBookkeepingPenalty: form.excludeNoBookkeepingPenalty,
      laborInsurance: form.laborInsurance,
      paidNextMonth: form.paidNextMonth,
      otherFinancialIncome: normalizeWon(form.otherFinancialIncome),
      healthInsuranceType: form.healthInsuranceType || null,
      previousYearTax: optionalWon(form.previousYearTax),
      expenses: form.expenses.map((e) => ({
        name: e.name.trim(),
        kind: e.kind,
        monthlyAmount: normalizeWon(e.monthlyAmount),
      })),
    },
  };
}

interface ServerIssue {
  path: unknown[];
  message: string;
}

/** 400 본문의 Zod 이슈 목록 ({ path, message }가 message 또는 errors 배열에 들어온다) */
function serverIssues(error: unknown): ServerIssue[] {
  const body = (error as { body?: unknown } | null)?.body;
  if (!body || typeof body !== 'object') return [];
  const { message, errors } = body as { message?: unknown; errors?: unknown };
  const issues: ServerIssue[] = [];
  for (const list of [message, errors]) {
    if (!Array.isArray(list)) continue;
    for (const issue of list) {
      if (!issue || typeof issue !== 'object') continue;
      const { path, message: text } = issue as { path?: unknown; message?: unknown };
      if (typeof text === 'string') issues.push({ path: Array.isArray(path) ? path : [path], message: text });
    }
  }
  return issues;
}

const CONTRACT_ERROR_FIELDS: readonly (keyof ContractRowErrors)[] = [
  'start',
  'end',
  'monthlyAmount',
  'employmentInsurance',
  'industrialAccidentInsurance',
];

/**
 * 서버가 거절한 계약 목록 오류를 화면 칸에 맞춘다.
 * ['contracts', i, 'start' | 'end' | 'monthlyAmount' | 'employmentInsurance' | 'industrialAccidentInsurance']는 배열의 i번째 계약,
 * ['contracts']는 목록 전체
 */
export function serverContractErrors(
  error: unknown,
  contracts: readonly ContractRow[],
): Pick<TaxReserveFormErrors, 'contracts' | 'contractList'> {
  const result: Pick<TaxReserveFormErrors, 'contracts' | 'contractList'> = { contracts: {} };
  for (const { path, message } of serverIssues(error)) {
    if (path[0] !== 'contracts') continue;
    const row = typeof path[1] === 'number' ? contracts[path[1]] : undefined;
    const field = path[2];
    if (row && typeof field === 'string' && CONTRACT_ERROR_FIELDS.includes(field as keyof ContractRowErrors))
      result.contracts[row.key] = { ...result.contracts[row.key], [field]: message };
    else result.contractList = message;
  }
  return result;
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

/** 조회 연도와 다른 해의 규칙으로 계산했을 때의 안내. 경비율 안내는 경비율로 계산했을 때만. 필드가 없는 서버면 빈 배열 */
export function ruleYearNotes(result: TaxReserveResult, year: number): string[] {
  const note = (ruleYear: number | undefined, what: string) =>
    ruleYear === undefined || ruleYear === year ? [] : [`${ruleYear}년 ${what} 기준으로 계산했습니다.`];
  return [
    ...note(result.taxRuleYear, '세법'),
    ...(result.expenseMethod === 'BOOK' ? [] : note(result.expenseRateYear, '경비율')),
  ];
}

/** 'YYYY-MM' 구간 제목: 2026-01 ~ 2026-06 (6개월) */
export const periodLabel = (p: Pick<TaxReservePeriod, 'start' | 'end' | 'months'>): string =>
  `${p.start} ~ ${p.end} (${p.months}개월)`;

export interface CashFlowRow {
  key: string;
  label: string;
  /** 부호 없는 금액 */
  amount: string;
  /** 합계에 더하는지 빼는지 */
  sign: '+' | '-';
}

/** 구간별 월 현금흐름: 월 입금액 − 종소세 적립 − 부가세 적립(세금계산서일 때만) − 월 지출 합계 = 월 남는 돈. 월 입금액은 보험료를 뗀 뒤 금액이라 0보다 크면 라벨에 밝힌다 */
export function cashFlowRows(period: TaxReservePeriod, result: TaxReserveResult): CashFlowRow[] {
  return [
    {
      key: 'deposit',
      label: isPositive(period.monthlyLaborInsurance)
        ? `월 입금액 (보험료 ${formatKrw(period.monthlyLaborInsurance)} 공제)`
        : '월 입금액',
      amount: period.monthlyDeposit, sign: '+' },
    { key: 'reserve', label: '월 종소세 적립', amount: period.monthlyReserve, sign: '-' },
    ...(isPositive(period.monthlyVat)
      ? [{ key: 'vat', label: '월 부가세 적립', amount: period.monthlyVat, sign: '-' as const }]
      : []),
    { key: 'expenses', label: '월 지출 합계', amount: result.monthlyExpenses, sign: '-' },
  ];
}

/** 12월이 든 구간의 12월분 다음 해 1월 입금액. 다른 구간이거나 해당 없으면(필드가 없는 서버 포함) null */
export const decemberDepositOf = (period: TaxReservePeriod, result: TaxReserveResult): string | null =>
  period.end.endsWith('-12') ? (result.decemberDeposit ?? null) : null;

/** 지출 종류별 합계 중 0이 아닌 것 (enum 순서 유지) */
export const expenseKindTotals = (result: TaxReserveResult) =>
  result.expensesByKind.filter((e) => isPositive(e.amount));

export interface InfoRow {
  label: string;
  value: string;
}

/** 복식부기의무자가 장부 없이(기준경비율로) 신고하는 결과인지. 이때만 서버가 기준경비율의 절반을 적용한다 */
export const isDoubleEntryEstimate = ({ standardRate, appliedStandardRate }: TaxReserveResult): boolean =>
  !!appliedStandardRate && Number(appliedStandardRate) !== Number(standardRate);

/** 적용한 기준경비율. 복식부기의무자는 고시 값의 절반만 적용되므로 까닭을 붙인다 */
const standardRateText = (result: TaxReserveResult): string =>
  isDoubleEntryEstimate(result)
    ? `기준경비율 ${formatRatio(result.appliedStandardRate)} (복식부기의무자, ${formatRatio(result.standardRate)}의 절반)`
    : `기준경비율 ${formatRatio(result.standardRate)}`;

/** 경비 "직종 경비율 자동"일 때 읽기 전용으로 보여 줄 적용 경비율 정보. 초과율·배율은 없으면 뺀다 */
export function expenseRateRows(result: TaxReserveResult): InfoRow[] {
  const rows: InfoRow[] = [
    { label: '적용 업종코드', value: result.industryCode },
    { label: '판정', value: EXPENSE_METHOD_LABEL[result.expenseMethod] },
    { label: '판정 이유', value: EXPENSE_METHOD_REASON_LABEL[result.expenseMethodReason] },
    result.expenseMethod === 'STANDARD'
      ? { label: '적용 경비율', value: standardRateText(result) }
      : { label: '적용 경비율', value: `단순경비율 ${formatRatio(result.simpleRate)}` },
  ];
  if (result.excessRate !== null) rows.push({ label: '초과율', value: formatRatio(result.excessRate) });
  if (result.multiplier !== null) rows.push({ label: '배율', value: `${Number(result.multiplier)}배` });
  return rows;
}

/** 금융소득 카드: 2,000만 원 기준 대비 비율(%, 화면 막대용으로 100을 넘기지 않음)과 원래 비율 */
export function financialIncomeShare(amount: string, thresholdAmount: string): { percent: number; barPercent: number } {
  const threshold = toNumber(thresholdAmount);
  const percent = threshold > 0 ? (toNumber(amount) / threshold) * 100 : 0;
  const safe = Number.isFinite(percent) ? percent : 0;
  return { percent: safe, barPercent: Math.min(100, safe) };
}

/** 금융소득 연말 예상의 합계에 들어가는 줄. 지난 연도(NONE)는 앞으로 받을 배당이 없어 줄을 뺀다 */
export function financialIncomeRows(f: TaxReserveFinancialIncomeForecast): InfoRow[] {
  const expectedLabel = f.expectedBasis === 'FORECAST' ? '연말까지 예상 배당' : '받을 배당 (공시분)';
  return [
    { label: '받은 배당', value: formatKrw(f.receivedAmount) },
    ...(f.expectedBasis === 'NONE' ? [] : [{ label: `+ ${expectedLabel}`, value: formatKrw(f.expectedAmount) }]),
    { label: '+ 직접 입력', value: formatKrw(f.otherAmount) },
  ];
}

/** 금융소득 추가 소득세의 계산 근거 줄. 위에서 아래로 초과분 → 비교과세 → 공제 → 추가 소득세 */
export function financialIncomeTaxRows(c: TaxReserveFinancialIncomeTaxCalculation, incomeTax: string): InfoRow[] {
  // 배당가산 관련 줄은 0이거나 없으면(배포 전 서버) 뺀다
  const dividendRow = (label: string, value: string | undefined): [string, string][] =>
    value !== undefined && isPositive(value) ? [[label, value]] : [];
  const rows: [string, string][] = [
    ['2,000만 원 초과분', c.excessAmount],
    ...dividendRow('그중 국내 주식 배당', c.excessDomesticStockAmount),
    ...dividendRow(`+ 배당가산액 (${formatRatio(c.grossUpRate)})`, c.grossUpAmount),
    ['종합과세 과세표준', c.comprehensiveTaxBase],
    ['(가) 종합과세 세액', c.comprehensiveTax],
    ['(나) 분리과세 세액', c.separateTax],
    [`산출세액 (${c.method === 'COMPREHENSIVE' ? '(가)' : '(나)'} 적용)`, c.calculatedTax],
    ...dividendRow('− 배당세액공제', c.dividendTaxCredit),
    ['− 청년창업감면', c.startupReduction],
    ['− 세액공제', c.appliedTaxCredits],
    ['해외에서 낸 세금', c.foreignTaxPaid],
    ['외국납부세액공제 한도', c.foreignTaxCreditLimit],
    ['− 외국납부세액공제', c.foreignTaxCredit],
    ['+ 무기장가산세', c.noBookkeepingPenalty],
    ['= 결정세액 (금융소득 포함)', c.determinedTax],
    ['− 금융소득이 없을 때 결정세액', c.baseDeterminedTax],
    ['− 국내에서 원천징수된 세금', c.domesticWithheldTax],
    ['= 추가 소득세 (0원 미만은 0원)', incomeTax],
  ];
  return rows.map(([label, value]) => ({ label, value: formatKrw(value) }));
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

/** 수입 줄의 비고: 구간별 '370만×6 + 450만×6' */
export const revenueBreakdown = (periods: readonly TaxReservePeriod[]): string =>
  periods.map((p) => `${formatKrwCompact(p.monthlyAmount)}×${p.months}`).join(' + ');

/**
 * 고향사랑기부금 줄의 금액과 비고: 소득세 공제액에 지방소득세(결정세액의 10%) 감소분을 더한 실제 절세액.
 * 원 단위 버림 때문에 10만 원 기부가 99,999원으로 보이지 않게 반올림한다.
 * 세액공제가 감면 후 세액을 넘어 다 쓰이지 못하면 실제 절세액이 이보다 적으므로 소득세 공제액만 보인다.
 */
const hometownCredit = (r: TaxReserveResult): { amount: string; note?: string } => {
  if (!isPositive(r.hometownDonationCredit) || toNumber(r.appliedTaxCredits) < toNumber(r.totalTaxCredits)) {
    return { amount: r.hometownDonationCredit };
  }
  const credit = toNumber(r.hometownDonationCredit);
  const total = Math.round(credit * 1.1);
  return { amount: String(total), note: `소득세 ${formatKrw(credit)} + 지방소득세 ${formatKrw(total - credit)}` };
};

/** 계산 근거 표의 줄. 위에서 아래로 수입 → … → 월 적립액 순서 */
export function evidenceRows(r: TaxReserveResult, excludeNoBookkeepingPenalty = false): EvidenceRow[] {
  const krw = formatKrw;
  // 0원은 부호 없이 '0원'으로 보인다
  const minus = (value: string) => (toNumber(value) === 0 ? krw(value) : `-${krw(value)}`);
  const may = settlement(r.mayPayment);
  const mayLocal = settlement(r.mayLocalPayment);
  const hometown = hometownCredit(r);

  const donationExpensed = isPositive(r.hometownDonationExpense);
  const expenseNote =
    r.expenseMethod === 'BOOK'
      ? [
          '장부 경비 + 건강보험료',
          ...(isPositive(r.laborInsuranceYear) ? ['고용·산재보험료'] : []),
          ...(donationExpensed ? ['고향사랑기부금'] : []),
        ].join(' + ')
      : r.expenseMethod === 'SIMPLE'
        ? `단순경비율 ${formatRatio(r.simpleRate)}${r.excessRate !== null ? ` (초과분 ${formatRatio(r.excessRate)})` : ''}`
        : `${standardRateText(r)}${r.multiplier !== null ? ` · 배율 ${Number(r.multiplier)}배` : ''}`;

  const rows: EvidenceRow[] = [
    { key: 'revenue', label: `수입 (${r.months}개월)`, value: krw(r.revenue), note: revenueBreakdown(r.periods), level: 0 },
    { key: 'expenses', label: '필요경비', value: minus(r.necessaryExpenses), note: expenseNote, level: 0 },
    // 경비율(단순·기준)이면 보험료가 세금에 영향이 없으므로 장부일 때만 필요경비 아래에 보인다
    ...(r.expenseMethod === 'BOOK' && isPositive(r.laborInsuranceYear)
      ? [{ key: 'laborInsurance', label: '고용·산재보험료 (연)', value: krw(r.laborInsuranceYear), note: '필요경비에 포함', level: 1 as const }]
      : []),
    // 10만 원을 넘는 기부금은 장부 신고에서만 필요경비가 되고, 그때만 0보다 크다
    ...(donationExpensed
      ? [{ key: 'donationExpense', label: '고향사랑기부금 (10만 원 초과분)', value: krw(r.hometownDonationExpense), note: '필요경비에 포함', level: 1 as const }]
      : []),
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
    {
      key: 'hometownCredit',
      label: '고향사랑기부금 세액공제',
      value: minus(hometown.amount),
      note: hometown.note,
      level: 1,
    },
    { key: 'otherCredit', label: '기타 세액공제', value: minus(r.otherTaxCredits), level: 1 },
    {
      key: 'credits',
      label: '세액공제 적용액',
      value: minus(r.appliedTaxCredits),
      note: `공제 합계 ${krw(r.totalTaxCredits)} (감면 후 세액까지만 공제)`,
      level: 0,
    },
    { key: 'penalty', label: '무기장가산세', value: krw(r.noBookkeepingPenalty), note: excludeNoBookkeepingPenalty ? '제외함' : '산출세액의 20%', level: 0 },
    { key: 'determined', label: '결정세액', value: krw(r.determinedTax), level: 0, emphasis: true },
    { key: 'local', label: '지방소득세', value: krw(r.localTax), note: '결정세액의 10%', level: 0 },
    { key: 'withheld', label: '기납부: 원천징수 (소득세)', value: minus(r.withheldTax), level: 1 },
    { key: 'withheldLocal', label: '기납부: 원천징수 (지방소득세)', value: minus(r.withheldLocalTax), level: 1 },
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
    { key: 'reserveRate', label: '적립 비율', value: formatRatio(r.reserveRate), note: '연 적립 합계 ÷ 수입', level: 0, emphasis: true },
    ...r.periods.map((p, i) => ({
      key: `monthlyReserve-${i}`,
      label: `월 적립액 ${periodLabel(p)}`,
      value: krw(p.monthlyReserve),
      note: `월 계약금 ${krw(p.monthlyAmount)}`,
      level: 1 as const,
    })),
    ...r.periods.filter((p) => isPositive(p.monthlyLaborInsurance)).map((p) => ({
      key: `monthlyLaborInsurance-${p.start}`,
      label: `고용·산재보험료 (월) ${periodLabel(p)}`,
      value: krw(p.monthlyLaborInsurance),
      note: '계약업체가 떼고 입금 (월 입금액에서 뺌)',
      level: 1 as const,
    })),
  ];
  return rows;
}
