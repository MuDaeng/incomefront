import {
  changeItemType,
  cycleError,
  defaultDepositForm,
  depositItemLabel,
  loadDepositForm,
  monthsError,
  newDepositItem,
  nextItemId,
  rateError,
  sanitizeRate,
  saveDepositForm,
  simulateDeposits,
  type DepositItem,
  type DepositSimulatorForm,
} from '../../src/lib/depositSimulator';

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
