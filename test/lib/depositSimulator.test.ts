import {
  changeItemType,
  cycleError,
  defaultDepositForm,
  depositItemLabel,
  fillFromHolding,
  growthRateError,
  loadDepositForm,
  monthsError,
  newDepositItem,
  nextItemId,
  rateError,
  sanitizeGrowthRate,
  sanitizeRate,
  saveDepositForm,
  simulateDeposits,
  type DepositItem,
  type DepositSimulatorForm,
} from '../../src/lib/depositSimulator';
import { dividendMetricsItem } from '../fixtures';

const item = (over: Partial<DepositItem> = {}): DepositItem => ({
  ...newDepositItem(0, 'DEPOSIT'),
  rate: '3',
  cycle: '12',
  cycleUnit: 'MONTH',
  ...over,
});
const form = (items: DepositItem[], over: Partial<DepositSimulatorForm> = {}): DepositSimulatorForm => ({
  principal: '10000000',
  months: '12',
  baseId: 0,
  items,
  ...over,
});
const simulateOne = (over: Partial<DepositItem>, months = '12') =>
  simulateDeposits(form([item(over)], { months }))[0];

beforeEach(() => localStorage.clear());

describe('simulateDeposits', () => {
  it('과세는 이자에서 15.4%를 떼고 비과세는 떼지 않으며, 기준 항목과의 차이를 구한다', () => {
    const [taxed, free] = simulateDeposits(form([item(), item({ id: 1, taxFree: true })]));

    expect(taxed).toMatchObject({ interest: 253_800, tax: 46_200, total: 10_253_800, diff: 0 });
    expect(free).toMatchObject({ interest: 300_000, tax: 0, total: 10_300_000, diff: 46_200 });
    expect(taxed.annualYield).toBeCloseTo(2.538);
  });

  it('만기마다 세금을 뗀 이자를 원금에 더해 다시 넣는다', () => {
    // 6개월마다: 10,000,000 × (1 + 0.03 × 0.5 × 0.846)² = 10,255,410.36
    expect(simulateOne({ cycle: '6' })).toMatchObject({ interest: 255_410, cycles: 2, accrued: 0 });
    // 비과세 3개월마다: 10,000,000 × 1.0075⁴ = 10,303,391.9
    expect(simulateOne({ cycle: '3', taxFree: true })).toMatchObject({ interest: 303_391, cycles: 4 });
  });

  it('만기가 안 된 기간은 지난 만큼의 이자를 더하고 따로 알려 준다', () => {
    // 5개월 만기 2번(1.0125²) 뒤 2개월: 10,251,562.5 × 0.03 × 2/12 = 51,257.8
    expect(simulateOne({ cycle: '5', taxFree: true })).toMatchObject({
      cycles: 2,
      accrued: 51_257,
      interest: 302_820,
    });
    // 만기가 비교 기간보다 길면 한 번도 받지 않은 것
    expect(simulateOne({ cycle: '24', taxFree: true })).toMatchObject({
      cycles: 0,
      accrued: 300_000,
      interest: 300_000,
    });
  });

  it('일 단위 주기는 1년을 365일로 계산한다', () => {
    // 매일: 10,000,000 × (1 + 0.03/365)^365
    const daily = simulateOne({ cycle: '1', cycleUnit: 'DAY', taxFree: true });
    expect(daily.cycles).toBe(365);
    expect(daily.interest).toBe(Math.floor(10_000_000 * ((1 + 0.03 / 365) ** 365 - 1)));
    expect(simulateOne({ cycle: '365', cycleUnit: 'DAY' }).interest).toBe(253_800);
  });

  it('그래프 값은 0개월부터 기간 끝까지이고, 두 달 이상 주기만 재투자 지점을 표시한다', () => {
    const quarterly = simulateOne({ cycle: '3' });
    expect(quarterly.series).toHaveLength(13);
    expect(quarterly.series[0]).toBe(0);
    expect(quarterly.series[12]).toBe(quarterly.interest);
    expect(quarterly.reinvestMonths).toEqual([3, 6, 9, 12]);
    expect(simulateOne({ cycle: '91', cycleUnit: 'DAY' }).reinvestMonths).toEqual([3, 6, 9, 12]);
    expect(simulateOne({ cycle: '1' }).reinvestMonths).toEqual([]);
  });

  it('금리 0%는 이자가 0이다', () => {
    expect(simulateOne({ rate: '0' })).toMatchObject({ interest: 0, tax: 0, total: 10_000_000 });
  });

  it('입력이 잘못된 항목은 빼고, 기준 항목이 잘못되면 차이는 null이다', () => {
    const results = simulateDeposits(form([item({ rate: '' }), item({ id: 1 })]));
    expect(results.map((r) => [r.item.id, r.diff])).toEqual([[1, null]]);
    expect(simulateDeposits(form([item()], { principal: '' }))).toEqual([]);
    expect(simulateDeposits(form([item()], { months: '121' }))).toEqual([]);
  });
});

describe('입력', () => {
  it('금리는 숫자와 소수점 하나, 소수 3자리까지만 남긴다', () => {
    expect(sanitizeRate('3.25%')).toBe('3.25');
    expect(sanitizeRate('3.1.2345')).toBe('3.123');
    expect(sanitizeRate('-2')).toBe('2');
  });

  it('범위를 벗어난 값은 오류 문구를 준다', () => {
    expect(rateError('.')).toBe('금리를 입력하세요.');
    expect(rateError('101')).toBe('100% 이하로 입력하세요.');
    expect(rateError('3.5')).toBeNull();
    expect(monthsError('0')).toBe('1~120개월로 입력하세요.');
    expect(cycleError({ cycle: '', cycleUnit: 'DAY' })).toBe('1~3650일로 입력하세요.');
    expect(cycleError({ cycle: '12', cycleUnit: 'MONTH' })).toBeNull();
  });

  it('이름이 없으면 종류를 쓰고 비과세를 붙인다', () => {
    expect(depositItemLabel(item())).toBe('예금');
    expect(depositItemLabel(item({ name: '특판', taxFree: true }))).toBe('특판 (비과세)');
  });

  it('종류를 바꾸면 주기만 기본값으로 바뀐다', () => {
    expect(changeItemType(item({ rate: '4.1', name: '내 상품' }), 'PARKING')).toMatchObject({
      type: 'PARKING',
      rate: '4.1',
      name: '내 상품',
      cycle: '1',
      cycleUnit: 'DAY',
    });
  });

  it('비어 있는 가장 작은 id를 주고, 가득 차면 null이다', () => {
    expect(nextItemId([item({ id: 0 }), item({ id: 2 })])).toBe(1);
    expect(nextItemId([0, 1, 2, 3, 4, 5].map((id) => item({ id })))).toBeNull();
  });
});

describe('저장', () => {
  it('저장한 입력을 다시 읽는다', () => {
    const saved = form([item({ id: 2, rate: '4' })], { baseId: 2 });
    saveDepositForm(saved);
    expect(loadDepositForm()).toEqual(saved);
  });

  it.each(['', '{', 'null', '{"principal":"1","months":"1","baseId":0,"items":[{"id":0}]}'])(
    '값이 없거나 깨졌으면 기본값이다: %s',
    (raw) => {
      localStorage.setItem('income.depositSimulator', raw);
      expect(loadDepositForm()).toEqual(defaultDepositForm());
    },
  );
});

const stock = (over: Partial<DepositItem> = {}): DepositItem => ({
  ...newDepositItem(0, 'STOCK'),
  rate: '4',
  cycle: '3',
  cycleUnit: 'MONTH',
  ...over,
});

describe('배당주', () => {
  it('주가 0%면 세후 배당을 지급 주기마다 다시 넣은 값과 같고 주가 손익은 0', () => {
    // 분기 4% 국내: 10,000,000 × (1 + 0.04 × 0.25 × 0.846)⁴ = 10,342,718.6
    const [result] = simulateDeposits(form([stock()]));
    expect(result).toMatchObject({ interest: 342_718, priceGain: 0, profit: 342_718, total: 10_342_718, cycles: 4, accrued: 0 });
    // 세전 배당 = 342,718.6 ÷ 0.846, 그중 15.4%
    expect(result.tax).toBe(62_386);
    expect(result.reinvestMonths).toEqual([3, 6, 9, 12]);
  });

  it('미국은 15%를 떼고 비과세는 떼지 않는다', () => {
    const [us, free] = simulateDeposits(form([stock({ market: 'US' }), stock({ id: 1, taxFree: true })]));
    // 10,000,000 × 1.0085⁴ = 10,344,359.6
    expect(us.interest).toBe(344_359);
    expect(us.tax).toBe(60_769);
    // 10,000,000 × 1.01⁴ = 10,406,040.1
    expect(free).toMatchObject({ interest: 406_040, tax: 0 });
  });

  it('주가가 오르면 배당과 주가 손익을 나눠 구한다', () => {
    // 1년 뒤 주가 11,000,000원어치에서 배당 4% × 0.846 = 372,240원
    expect(simulateOne({ type: 'STOCK', rate: '4', growthRate: '10' })).toMatchObject({
      interest: 372_240,
      priceGain: 1_000_000,
      profit: 1_372_240,
      total: 11_372_240,
    });
  });

  it('주가가 내려 손실이면 음수이고 그래프 값과 기준 항목과의 차이도 음수', () => {
    const [deposit, falling] = simulateDeposits(form([item(), stock({ id: 1, cycle: '12', growthRate: '-20' })]));
    expect(falling).toMatchObject({ interest: 270_720, priceGain: -2_000_000, profit: -1_729_280, total: 8_270_720 });
    expect(falling.annualYield).toBeCloseTo(-17.2928);
    expect(falling.series.at(-1)).toBe(-1_729_280);
    expect(falling.series[6]).toBeLessThan(0);
    expect(falling.diff).toBe(-1_729_280 - deposit.profit);
  });

  it('지급일이 오지 않은 배당은 더하지 않는다', () => {
    expect(simulateOne({ type: 'STOCK', rate: '4' }, '6')).toMatchObject({ interest: 0, profit: 0, cycles: 0 });
  });

  it('주가 상승률은 -99~100%이고 - 부호를 남긴다', () => {
    expect(sanitizeGrowthRate('-12.5%')).toBe('-12.5');
    expect(sanitizeGrowthRate('-')).toBe('-');
    expect(sanitizeGrowthRate('1-2')).toBe('12');
    expect(growthRateError('0')).toBeNull();
    expect(growthRateError('-99')).toBeNull();
    expect(growthRateError('-100')).toBe('-99~100%로 입력하세요.');
    expect(growthRateError('-')).toBe('상승률을 입력하세요.');
    expect(rateError('', '배당률')).toBe('배당률을 입력하세요.');
    expect(simulateDeposits(form([stock({ growthRate: '' })]))).toEqual([]);
  });

  it('보유 종목을 고르면 이름·현재 배당률·주기·국내/미국을 채운다', () => {
    const holding = dividendMetricsItem({
      name: '미국종목',
      currency: 'USD',
      paymentCount: 12,
      yieldOnCost: '9.99',
      currentYield: '3.25',
    });
    expect(fillFromHolding(stock(), holding)).toMatchObject({
      securityId: holding.securityId,
      name: '미국종목',
      rate: '3.25',
      cycle: '1',
      market: 'US',
    });
    const cycleOf = (paymentCount: number) =>
      fillFromHolding(stock({ cycle: '6' }), dividendMetricsItem({ paymentCount })).cycle;
    expect([0, 1, 2, 4, 5, 11].map(cycleOf)).toEqual(['6', '12', '6', '3', '3', '1']);
    expect(fillFromHolding(stock(), dividendMetricsItem({ currentYield: null }))).toMatchObject({ rate: '', market: 'KR' });
  });

  it('배당주로 바꾸거나 되돌리면 금리와 배당주 입력을 기본값으로 바꾼다', () => {
    const toStock = changeItemType(item({ name: '내 상품', rate: '7' }), 'STOCK');
    expect(toStock).toMatchObject({ type: 'STOCK', name: '내 상품', rate: '4', cycle: '3', growthRate: '0', market: 'KR' });
    const back = changeItemType(stock({ securityId: 'US1', name: '종목', growthRate: '5', market: 'US' }), 'DEPOSIT');
    expect(back).toMatchObject({ rate: '3', cycle: '12', name: '', securityId: '', growthRate: '0', market: 'KR' });
  });

  it('처음 화면에는 배당주를 넣지 않는다', () => {
    expect(defaultDepositForm().items.map((i) => i.type)).toEqual(['DEPOSIT', 'RP', 'PARKING', 'BOND']);
  });
});

describe('저장값 호환', () => {
  it('배당주 입력이 없던 때 저장한 값도 그대로 열고 기본값으로 채운다', () => {
    const old = {
      principal: '5000000',
      months: '24',
      baseId: 2,
      items: [{ id: 2, type: 'RP', name: '내 RP', rate: '3.3', cycle: '30', cycleUnit: 'DAY', taxFree: true }],
    };
    localStorage.setItem('income.depositSimulator', JSON.stringify(old));
    expect(loadDepositForm()).toEqual({
      ...old,
      items: [{ ...old.items[0], growthRate: '0', market: 'KR', securityId: '' }],
    });
  });

  it('배당주 입력은 저장한 대로 연다', () => {
    const saved = form([stock({ growthRate: '-3', market: 'US', securityId: 'US1' })]);
    saveDepositForm(saved);
    expect(loadDepositForm()).toEqual(saved);
  });
});
