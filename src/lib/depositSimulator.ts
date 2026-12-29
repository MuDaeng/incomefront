import { truncateDecimals } from './format';

/** 이자소득 원천징수 세율 (소득세 14% + 지방소득세 1.4%) */
export const INTEREST_TAX_RATE = 0.154;

export const DEPOSIT_TYPES = ['DEPOSIT', 'RP', 'PARKING', 'BOND'] as const;
export type DepositType = (typeof DEPOSIT_TYPES)[number];

export const DEPOSIT_TYPE_LABELS: Record<DepositType, string> = {
  DEPOSIT: '예금',
  RP: 'RP',
  PARKING: '파킹통장',
  BOND: '채권',
};

export type CycleUnit = 'MONTH' | 'DAY';

/** 입력 폼의 항목 하나. 숫자는 입력란 문자열 그대로 든다 */
export interface DepositItem {
  /** 0 ~ MAX_ITEMS-1. 차트 색 자리이기도 해서 다른 항목을 지워도 색이 바뀌지 않는다 */
  id: number;
  type: DepositType;
  name: string;
  /** 연 금리(%), 세전 */
  rate: string;
  /** 이자를 받아 다시 넣는 주기. 예금·RP는 만기, 파킹통장·채권은 이자 지급 주기 */
  cycle: string;
  cycleUnit: CycleUnit;
  taxFree: boolean;
}

export interface DepositSimulatorForm {
  principal: string;
  months: string;
  /** 비교 기준 항목 id */
  baseId: number;
  items: DepositItem[];
}

export const MAX_ITEMS = 6;
export const MAX_PERIOD_MONTHS = 120;
const MAX_CYCLE: Record<CycleUnit, number> = { MONTH: 120, DAY: 3650 };
const MAX_RATE = 100;

type ItemDefaults = Pick<DepositItem, 'rate' | 'cycle' | 'cycleUnit'>;

/** 종류를 고르면 채우는 예시 값 (실제 상품 금리가 아니다) */
const TYPE_DEFAULTS: Record<DepositType, ItemDefaults> = {
  DEPOSIT: { rate: '3', cycle: '12', cycleUnit: 'MONTH' },
  RP: { rate: '2.8', cycle: '91', cycleUnit: 'DAY' },
  PARKING: { rate: '2', cycle: '1', cycleUnit: 'DAY' },
  BOND: { rate: '3.2', cycle: '3', cycleUnit: 'MONTH' },
};

export const newDepositItem = (id: number, type: DepositType): DepositItem => ({
  id,
  type,
  name: '',
  ...TYPE_DEFAULTS[type],
  taxFree: false,
});

export const defaultDepositForm = (): DepositSimulatorForm => ({
  principal: '10000000',
  months: '12',
  baseId: 0,
  items: DEPOSIT_TYPES.map((type, id) => newDepositItem(id, type)),
});

/** 쓰지 않는 가장 작은 id. 항목이 가득 찼으면 null */
export const nextItemId = (items: DepositItem[]): number | null => {
  for (let id = 0; id < MAX_ITEMS; id += 1) {
    if (!items.some((item) => item.id === id)) return id;
  }
  return null;
};

/** 종류를 바꾸면 주기 뜻이 달라지므로 주기만 그 종류 기본값으로 바꾸고, 금리와 이름은 그대로 둔다 */
export const changeItemType = (item: DepositItem, type: DepositType): DepositItem => ({
  ...item,
  type,
  cycle: TYPE_DEFAULTS[type].cycle,
  cycleUnit: TYPE_DEFAULTS[type].cycleUnit,
});

/** 표·범례에 쓰는 이름. 같은 상품의 과세·비과세를 구분할 수 있게 비과세를 붙인다 */
export const depositItemLabel = (item: DepositItem): string =>
  `${item.name.trim() || DEPOSIT_TYPE_LABELS[item.type]}${item.taxFree ? ' (비과세)' : ''}`;

/** 금리 입력: 숫자와 첫 소수점만, 소수 3자리까지 */
export const sanitizeRate = (input: string): string => {
  const [int, ...rest] = input.replace(/[^\d.]/g, '').split('.');
  const head = int.slice(0, 3);
  return rest.length === 0 ? head : `${head}.${rest.join('').slice(0, 3)}`;
};

const isIntBetween = (value: string, min: number, max: number) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;

export const principalError = (principal: string): string | null =>
  Number(principal) > 0 ? null : '넣을 금액을 입력하세요.';

export const monthsError = (months: string): string | null =>
  isIntBetween(months, 1, MAX_PERIOD_MONTHS) ? null : `1~${MAX_PERIOD_MONTHS}개월로 입력하세요.`;

export const rateError = (rate: string): string | null => {
  if (!/\d/.test(rate)) return '금리를 입력하세요.';
  return Number(rate) <= MAX_RATE ? null : `${MAX_RATE}% 이하로 입력하세요.`;
};

export const cycleError = (item: Pick<DepositItem, 'cycle' | 'cycleUnit'>): string | null => {
  const max = MAX_CYCLE[item.cycleUnit];
  return isIntBetween(item.cycle, 1, max)
    ? null
    : `1~${max}${item.cycleUnit === 'MONTH' ? '개월' : '일'}로 입력하세요.`;
};

export const isValidItem = (item: DepositItem): boolean => !rateError(item.rate) && !cycleError(item);

const cycleYears = (item: DepositItem): number =>
  Number(item.cycle) / (item.cycleUnit === 'MONTH' ? 12 : 365);

/** months개월 동안 끝난 주기 수. 나눗셈 오차로 만기 당일이 빠지지 않게 아주 작은 값을 더한다 */
const completedCycles = (item: DepositItem, months: number): number =>
  Math.floor(months / 12 / cycleYears(item) + 1e-9);

/**
 * months개월 뒤 세후 금액.
 * 주기 안에서는 단리로 쌓이고, 주기가 끝날 때마다 세금을 뗀 이자를 원금에 더해 같은 금리로 다시 넣는다.
 * 아직 끝나지 않은 주기는 지난 기간만큼의 이자를 약정 금리로 더한다.
 */
const balanceAt = (principal: number, item: DepositItem, months: number) => {
  const netRate = (Number(item.rate) / 100) * (item.taxFree ? 1 : 1 - INTEREST_TAX_RATE);
  const cycle = cycleYears(item);
  const cycles = completedCycles(item, months);
  const received = principal * (1 + netRate * cycle) ** cycles;
  const accrued = received * netRate * Math.max(0, months / 12 - cycles * cycle);
  return { cycles, accrued, total: received + accrued };
};

export interface DepositResult {
  item: DepositItem;
  /** 세후 이자 (원 미만 버림, 아래 금액도 같다) */
  interest: number;
  /** 뗀 세금 */
  tax: number;
  /** 원금 + 세후 이자 */
  total: number;
  /** interest 가운데 아직 만기(지급일)가 오지 않은 이자 */
  accrued: number;
  /** 이자를 받은 횟수 */
  cycles: number;
  /** 세후 이자를 1년 복리로 바꾼 수익률(%) */
  annualYield: number;
  /** 기준 항목보다 더 버는 금액 (덜 벌면 음수). 기준 항목 값이 올바르지 않으면 null */
  diff: number | null;
  /** 0 ~ months개월의 세후 누적 이자 */
  series: number[];
  /** series에서 직전 달 뒤로 이자를 받아 다시 넣은 지점. 매달 이하로 받는 항목은 점이 이어지므로 비운다 */
  reinvestMonths: number[];
}

/** 입력이 올바른 항목만 계산한다. 원금이나 기간이 올바르지 않으면 빈 배열 */
export const simulateDeposits = (form: DepositSimulatorForm): DepositResult[] => {
  if (principalError(form.principal) || monthsError(form.months)) return [];
  const principal = Number(form.principal);
  const months = Number(form.months);

  const results = form.items.filter(isValidItem).map((item) => {
    const end = balanceAt(principal, item, months);
    const net = end.total - principal;
    const interest = truncateDecimals(net, 0);
    const series = Array.from({ length: months + 1 }, (_, m) =>
      truncateDecimals(balanceAt(principal, item, m).total - principal, 0),
    );
    const marksReinvest = cycleYears(item) > 1 / 12 + 1e-9;
    return {
      item,
      interest,
      tax: item.taxFree ? 0 : truncateDecimals((net / (1 - INTEREST_TAX_RATE)) * INTEREST_TAX_RATE, 0),
      total: principal + interest,
      accrued: truncateDecimals(end.accrued, 0),
      cycles: end.cycles,
      annualYield: ((end.total / principal) ** (12 / months) - 1) * 100,
      series,
      reinvestMonths: marksReinvest
        ? series.flatMap((_, m) =>
            m > 0 && completedCycles(item, m) > completedCycles(item, m - 1) ? [m] : [],
          )
        : [],
    };
  });
  const base = results.find((result) => result.item.id === form.baseId);
  return results.map((result) => ({ ...result, diff: base ? result.interest - base.interest : null }));
};

const STORAGE_KEY = 'income.depositSimulator';

const isStoredItem = (value: unknown): value is DepositItem => {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    Number.isInteger(item.id) &&
    (item.id as number) >= 0 &&
    (item.id as number) < MAX_ITEMS &&
    DEPOSIT_TYPES.includes(item.type as DepositType) &&
    typeof item.name === 'string' &&
    typeof item.rate === 'string' &&
    typeof item.cycle === 'string' &&
    (item.cycleUnit === 'MONTH' || item.cycleUnit === 'DAY') &&
    typeof item.taxFree === 'boolean'
  );
};

/** 이 브라우저에 저장한 입력. 없거나 형식이 다르면 기본값 */
export const loadDepositForm = (): DepositSimulatorForm => {
  try {
    const form = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as DepositSimulatorForm | null;
    if (
      form &&
      typeof form.principal === 'string' &&
      typeof form.months === 'string' &&
      Array.isArray(form.items) &&
      form.items.length > 0 &&
      form.items.every(isStoredItem) &&
      new Set(form.items.map((item) => item.id)).size === form.items.length &&
      form.items.some((item) => item.id === form.baseId)
    ) {
      return form;
    }
  } catch {
    // 저장소를 쓸 수 없거나 값이 깨졌으면 기본값으로 시작한다
  }
  return defaultDepositForm();
};

export const saveDepositForm = (form: DepositSimulatorForm): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  } catch {
    // 저장하지 못해도 화면은 그대로 쓸 수 있다
  }
};
