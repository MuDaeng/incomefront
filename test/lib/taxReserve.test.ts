import dayjs from 'dayjs';
import {
  buildTaxReserveRequest,
  cashFlowRows,
  contractMonthBounds,
  copyTaxReserveForm,
  emptyTaxReserveForm,
  evidenceRows,
  EXPENSE_MAX,
  expenseKindTotals,
  expenseRowsFromFillItems,
  expenseRateRows,
  financialIncomeRows,
  financialIncomeShare,
  financialIncomeTaxRows,
  formatRatio,
  hasLaborInsuranceBase,
  hasTaxReserveInput,
  laborInsuranceOf,
  periodLabel,
  revenueBreakdown,
  serverContractErrors,
  moveItem,
  newContractRow,
  newExpenseRow,
  ruleYearNotes,
  settlement,
  taxYearOptions,
  toTaxReserveForm,
  validateTaxReserveForm,
} from '../../src/lib/taxReserve';
import {
  taxReserveContract,
  taxReserveForecast,
  taxReserveForecastOver,
  taxReserveResponse,
  taxReserveResult,
  taxReserveSetting,
} from '../fixtures';

describe('copyTaxReserveForm', () => {
  const YEAR = 2027;
  const previous = (contracts = [
    taxReserveContract({ start: '2026-01', end: '2026-06', monthlyAmount: '3700000' }),
    taxReserveContract({
      start: '2026-07',
      end: '2026-12',
      monthlyAmount: '4500000',
      employmentInsurance: '28470',
      industrialAccidentInsurance: '9960',
    }),
  ]) =>
    taxReserveResponse({
      year: YEAR - 1,
      setting: taxReserveSetting({
        previousYearRevenue: '11111111',
        previousYearTax: '222222',
        hometownDonation: '100000',
        dependents: 3,
      }),
      contracts,
    });
  const current = { previousYearContractRevenue: '99000000', previousYearEstimatedTax: '3300000' };
  const contractsOf = (form: ReturnType<typeof copyTaxReserveForm>) =>
    form!.contracts.map((c) => ({
      start: c.start?.format('YYYY-MM') ?? null,
      end: c.end,
      monthlyAmount: c.monthlyAmount,
      employmentInsurance: c.employmentInsurance,
      industrialAccidentInsurance: c.industrialAccidentInsurance,
    }));

  it('12월에 유효한 계약만 새해 1월 시작·종료 비움으로 옮기고 월 계약금·보험료를 유지한다', () => {
    expect(contractsOf(copyTaxReserveForm(previous(), current, YEAR))).toEqual([
      { start: '2027-01', end: null, monthlyAmount: '4500000', employmentInsurance: '28470', industrialAccidentInsurance: '9960' },
    ]);
    const open = previous([taxReserveContract({ start: '2026-03', end: null, monthlyAmount: '5000000' })]);
    expect(contractsOf(copyTaxReserveForm(open, current, YEAR))).toMatchObject([
      { start: '2027-01', end: null, monthlyAmount: '5000000' },
    ]);
  });

  it('12월에 유효한 계약이 없으면 빈 행 하나', () => {
    const ended = previous([taxReserveContract({ start: '2026-01', end: '2026-11', monthlyAmount: '3700000' })]);
    expect(contractsOf(copyTaxReserveForm(ended, current, YEAR))).toEqual([
      { start: null, end: null, monthlyAmount: '', employmentInsurance: '', industrialAccidentInsurance: '' },
    ]);
  });

  it('직전연도 수입·전년도 결정세액은 선택한 연도 응답 값으로 채우고 없으면 비운다', () => {
    expect(copyTaxReserveForm(previous(), current, YEAR)).toMatchObject({
      previousYearRevenue: '99000000',
      previousYearTax: '3300000',
    });
    expect(
      copyTaxReserveForm(previous(), { previousYearContractRevenue: null, previousYearEstimatedTax: null }, YEAR),
    ).toMatchObject({ previousYearRevenue: '', previousYearTax: '' });
  });

  it('나머지 설정과 월 지출 항목은 그대로 복사한다', () => {
    const form = copyTaxReserveForm(previous(), current, YEAR)!;
    expect(form).toMatchObject({ hometownDonation: '100000', dependents: '3', occupation: 'DEVELOPER', businessStartYear: '2024' });
    expect(form.expenses.map((e) => [e.name, e.monthlyAmount])).toEqual([
      ['국민연금', '180000'],
      ['월세', '800000'],
    ]);
  });

  it('앞 연도 설정이 없으면 null', () => {
    expect(copyTaxReserveForm(taxReserveResponse({ setting: null }), current, YEAR)).toBeNull();
  });
});

describe('hasTaxReserveInput', () => {
  it('빈 기본 폼이면 거짓, 값이 하나라도 다르면 참', () => {
    const blank = emptyTaxReserveForm(2027, 'DEVELOPER');
    expect(hasTaxReserveInput(blank, 2027, 'DEVELOPER')).toBe(false);
    expect(hasTaxReserveInput(emptyTaxReserveForm(2027, 'DEVELOPER'), 2027, 'DEVELOPER')).toBe(false);
    expect(hasTaxReserveInput({ ...blank, dependents: '2' }, 2027, 'DEVELOPER')).toBe(true);
    expect(hasTaxReserveInput({ ...blank, contracts: [newContractRow({ monthlyAmount: '1' })] }, 2027, 'DEVELOPER')).toBe(true);
    expect(hasTaxReserveInput({ ...blank, expenses: [newExpenseRow()] }, 2027, 'DEVELOPER')).toBe(true);
  });
});

describe('moveItem', () => {
  it('항목을 위·아래로 옮기고 범위를 벗어나면 그대로 둔다', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('원본 배열을 바꾸지 않는다', () => {
    const list = ['a', 'b'];
    moveItem(list, 0, 1);
    expect(list).toEqual(['a', 'b']);
  });
});

describe('taxYearOptions', () => {
  it('올해 기준 앞 2년~뒤 1년을 최신순으로, 고른 연도가 밖이면 함께 보여 준다', () => {
    expect(taxYearOptions(2026, 2026)).toEqual([2027, 2026, 2025, 2024]);
    expect(taxYearOptions(2020, 2026)).toEqual([2027, 2026, 2025, 2024, 2020]);
  });
});

describe('expenseRowsFromFillItems', () => {
  const item = (i: number) => ({ name: `항목${i}`, kind: 'FIXED' as const, monthlyAmount: String(1000 + i) });

  it('채우기 줄을 월 지출 행으로 바꾼다 (key는 줄마다 다르다)', () => {
    const { rows, dropped } = expenseRowsFromFillItems([item(1), { name: '생활비', kind: 'LIVING', monthlyAmount: '400000' }]);
    expect(rows.map(({ name, kind, monthlyAmount }) => ({ name, kind, monthlyAmount }))).toEqual([
      { name: '항목1', kind: 'FIXED', monthlyAmount: '1001' },
      { name: '생활비', kind: 'LIVING', monthlyAmount: '400000' },
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(2);
    expect(dropped).toBe(0);
  });

  it('항목 한도를 넘는 줄은 뒤에서부터 버리고 버린 개수를 알려 준다', () => {
    const { rows, dropped } = expenseRowsFromFillItems(Array.from({ length: EXPENSE_MAX + 3 }, (_, i) => item(i)));
    expect(rows).toHaveLength(EXPENSE_MAX);
    expect(rows[EXPENSE_MAX - 1].name).toBe(`항목${EXPENSE_MAX - 1}`);
    expect(dropped).toBe(3);
  });
});

describe('formatRatio', () => {
  it('소수 비율을 %로 바꾸고 불필요한 0은 없앤다', () => {
    expect(formatRatio('0.752')).toBe('75.2%');
    expect(formatRatio('0.15')).toBe('15%');
    expect(formatRatio('0.247')).toBe('24.7%');
    expect(formatRatio('0.0003')).toBe('0.03%');
    expect(formatRatio(null)).toBe('-');
  });
});

describe('settlement', () => {
  it('음수면 환급 예상으로 보고 절댓값을 돌려준다', () => {
    expect(settlement('-300000')).toEqual({ refund: true, amount: 300000 });
    expect(settlement('2030850')).toEqual({ refund: false, amount: 2030850 });
    expect(settlement('0')).toEqual({ refund: false, amount: 0 });
  });
});

describe('폼 변환', () => {
  it('설정이 없으면 기본값 빈 폼', () => {
    const form = emptyTaxReserveForm(2026, 'DEVELOPER');
    expect(form.contracts).toHaveLength(1);
    expect(form.contracts[0]).toMatchObject({ start: null, end: null, monthlyAmount: '' });
    expect(form).toMatchObject({
      businessType: 'FREELANCER',
      occupation: 'DEVELOPER',
      businessStartYear: '2026',
      expenseMode: 'RATE',
      dependents: '1',
      electronicFiling: true,
      expenses: [],
    });
  });

  it('그 연도 설정이 없어도 받은 계약으로 채우고, 나머지는 기본값 폼이다', () => {
    const form = toTaxReserveForm(
      null,
      [taxReserveContract({ start: '2027-01', end: null, monthlyAmount: '3700000' })],
      [{ name: 'A', kind: 'LIVING', monthlyAmount: '1', sortOrder: 0 }],
      2027,
      'DEVELOPER',
    );
    expect(form.contracts.map((c) => [c.start?.format('YYYY-MM'), c.end, c.monthlyAmount])).toEqual([['2027-01', null, '3700000']]);
    expect(form).toMatchObject({ occupation: 'DEVELOPER', businessStartYear: '2027', expenses: [] });
    expect(toTaxReserveForm(null, [], [], 2027).contracts).toHaveLength(1);
  });

  it('저장된 설정을 폼으로: 0원은 빈칸, null은 빈칸, 계약은 받은 순서, 월 지출은 sortOrder 순', () => {
    const form = toTaxReserveForm(
      taxReserveSetting({ previousYearRevenue: '30000000', startupReductionStartYear: 2025 }),
      [
        taxReserveContract({ start: '2026-07', end: null, monthlyAmount: '4500000' }),
        taxReserveContract({ start: '2026-01', end: '2026-06', monthlyAmount: '3700000' }),
      ],
      [
        { name: 'B', kind: 'LIVING', monthlyAmount: '2', sortOrder: 1 },
        { name: 'A', kind: 'FIXED', monthlyAmount: '1', sortOrder: 0 },
      ],
      2026,
    );
    expect(form.contracts.map((c) => [c.start?.format('YYYY-MM'), c.end?.format('YYYY-MM') ?? null, c.monthlyAmount])).toEqual([
      ['2026-07', null, '4500000'],
      ['2026-01', '2026-06', '3700000'],
    ]);
    expect(form.bookExpenses).toBe('');
    expect(form.previousYearRevenue).toBe('30000000');
    expect(form.previousYearTax).toBe('');
    expect(form.startupReductionStartYear).toBe('2025');
    expect(form.expenses.map((e) => e.name)).toEqual(['A', 'B']);
  });

  it('폼을 PUT 본문으로: 앞자리 0 제거, 빈 금액은 0 또는 null, 월 지출은 이름을 다듬고 순서대로', () => {
    const form = {
      ...emptyTaxReserveForm(2026, 'DEVELOPER'),
      contracts: [
        newContractRow({ start: dayjs('2026-01-01'), end: dayjs('2026-06-30'), monthlyAmount: '0003700000' }),
        newContractRow({ start: dayjs('2026-07-01'), monthlyAmount: '4500000' }),
      ],
      previousYearTax: '1000000',
      expenses: [newExpenseRow({ name: ' 월세 ', kind: 'LIVING', monthlyAmount: '0800000' })],
    };
    const result = buildTaxReserveRequest(form, 2026);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toMatchObject({
      year: 2026,
      contracts: [
        { start: '2026-01', end: '2026-06', monthlyAmount: '3700000' },
        { start: '2026-07', end: null, monthlyAmount: '4500000' },
      ],
      previousYearRevenue: null,
      previousYearTax: '1000000',
      bookExpenses: '0',
      hometownDonation: '0',
      excludeNoBookkeepingPenalty: false,
      dependents: 1,
      startupReductionStartYear: null,
      expenses: [{ name: '월세', kind: 'LIVING', monthlyAmount: '800000' }],
    });
  });
});

describe('고용·산재보험 옵션', () => {
  const insured = taxReserveContract({
    start: '2026-01',
    end: null,
    monthlyAmount: '3700000',
    employmentInsurance: '7000',
    industrialAccidentInsurance: '0',
  });

  it('저장된 보험료를 폼으로 (0은 빈칸) 옵션 값과 함께 가져온다', () => {
    const form = toTaxReserveForm(taxReserveSetting({ laborInsurance: true }), [insured], [], 2026);
    expect(form.laborInsurance).toBe(true);
    expect(form.contracts[0]).toMatchObject({ employmentInsurance: '7000', industrialAccidentInsurance: '' });
    expect(emptyTaxReserveForm(2026).laborInsurance).toBe(false);
  });

  it('PUT 본문에 옵션과 계약별 보험료를 담는다 (빈칸은 0, 옵션이 꺼져 있어도 값은 보낸다)', () => {
    const form = {
      ...emptyTaxReserveForm(2026, 'DEVELOPER'),
      laborInsurance: false,
      contracts: [
        newContractRow({
          start: dayjs('2026-01-01'),
          monthlyAmount: '3700000',
          employmentInsurance: '0007000',
          industrialAccidentInsurance: '',
        }),
      ],
    };
    const result = buildTaxReserveRequest(form, 2026);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body.laborInsurance).toBe(false);
    expect(result.body.contracts[0]).toMatchObject({ employmentInsurance: '7000', industrialAccidentInsurance: '0' });
  });

  it('옵션이 켜져 있을 때만 보험료가 0 이상 정수인지 검사한다', () => {
    const form = (laborInsurance: boolean) => ({
      ...emptyTaxReserveForm(2026, 'DEVELOPER'),
      laborInsurance,
      contracts: [
        newContractRow({
          start: dayjs('2026-01-01'),
          monthlyAmount: '3700000',
          employmentInsurance: '1.5',
          industrialAccidentInsurance: '-3',
        }),
      ],
    });
    const on = validateTaxReserveForm(form(true), 2026);
    expect(Object.values(on.contracts)[0]).toEqual({
      employmentInsurance: '0 이상 정수로 입력하세요.',
      industrialAccidentInsurance: '0 이상 정수로 입력하세요.',
    });
    expect(validateTaxReserveForm(form(false), 2026).contracts).toEqual({});
    const blank = { ...form(true), contracts: [newContractRow({ start: dayjs('2026-01-01'), monthlyAmount: '1' })] };
    expect(validateTaxReserveForm(blank, 2026).contracts).toEqual({}); // 빈칸은 0
  });

  it('서버 오류 경로를 보험료 칸에 맞춘다', () => {
    const rows = [newContractRow(), newContractRow()];
    const errors = serverContractErrors(
      {
        body: {
          message: [
            { path: ['contracts', 1, 'employmentInsurance'], message: 'E' },
            { path: ['contracts', 0, 'industrialAccidentInsurance'], message: 'I' },
          ],
        },
      },
      rows,
    );
    expect(errors.contracts[rows[1].key]).toEqual({ employmentInsurance: 'E' });
    expect(errors.contracts[rows[0].key]).toEqual({ industrialAccidentInsurance: 'I' });
  });

  it('월 입금액 라벨에 보험료 공제를 밝히고, 보험료가 0이면 그대로다', () => {
    const [first] = taxReserveResult().periods;
    expect(cashFlowRows(first, taxReserveResult())[0].label).toBe('월 입금액');
    expect(cashFlowRows({ ...first, monthlyLaborInsurance: '10000' }, taxReserveResult())[0].label).toBe(
      '월 입금액 (보험료 10,000원 공제)',
    );
  });

  it('계산 근거: 구간별 월 보험료 줄은 0보다 클 때만, 연 보험료 줄은 장부일 때 필요경비 아래에만', () => {
    const base = taxReserveResult();
    expect(evidenceRows(base).map((r) => r.key)).not.toContain('laborInsurance');
    expect(evidenceRows(base).filter((r) => r.key.startsWith('monthlyLaborInsurance'))).toEqual([]);

    const periods = [{ ...base.periods[0], monthlyLaborInsurance: '10000' }, base.periods[1]];
    const rate = evidenceRows({ ...base, laborInsuranceYear: '60000', periods });
    expect(rate.map((r) => r.key)).not.toContain('laborInsurance'); // 경비율이면 세금에 영향 없음
    expect(rate.filter((r) => r.key.startsWith('monthlyLaborInsurance')).map((r) => [r.label, r.value])).toEqual([
      ['고용·산재보험료 (월) 2026-01 ~ 2026-06 (6개월)', '10,000원'],
    ]);

    const book = evidenceRows({ ...base, expenseMethod: 'BOOK', expenseMethodReason: 'BOOK', laborInsuranceYear: '60000', periods });
    const keys = book.map((r) => r.key);
    expect(keys.indexOf('laborInsurance')).toBe(keys.indexOf('expenses') + 1);
    expect(book[keys.indexOf('laborInsurance')]).toMatchObject({ label: '고용·산재보험료 (연)', value: '60,000원', level: 1 });
  });
});

describe('일한 다음 달에 대금을 받음', () => {
  it('저장값을 폼으로 가져오고(필드가 없으면 false) PUT 본문에 담는다', () => {
    const form = toTaxReserveForm(taxReserveSetting({ paidNextMonth: true }), [taxReserveContract({ start: '2026-01', end: null, monthlyAmount: '3700000' })], [], 2026);
    expect(form.paidNextMonth).toBe(true);
    const setting = taxReserveSetting();
    delete setting.paidNextMonth;
    expect(toTaxReserveForm(setting, [], [], 2026).paidNextMonth).toBe(false);
    const built = buildTaxReserveRequest(form, 2026);
    expect(built.ok && built.body.paidNextMonth).toBe(true);
  });

  it('앞 연도 설정 복사에 들어간다', () => {
    const previous = taxReserveResponse({ year: 2026, setting: taxReserveSetting({ paidNextMonth: true }) });
    expect(copyTaxReserveForm(previous, taxReserveResponse(), 2027)?.paidNextMonth).toBe(true);
  });
});

describe('고향사랑기부금 필요경비', () => {
  const book = { expenseMethod: 'BOOK', expenseMethodReason: 'BOOK' } as const;

  it('필요경비로 처리한 금액이 있으면 필요경비 아래 줄과 비고에 보인다', () => {
    const rows = evidenceRows(taxReserveResult({ ...book, hometownDonationExpense: '400000' }));
    const keys = rows.map((r) => r.key);
    expect(keys.indexOf('donationExpense')).toBe(keys.indexOf('expenses') + 1);
    expect(rows[keys.indexOf('donationExpense')]).toMatchObject({
      label: '고향사랑기부금 (10만 원 초과분)',
      value: '400,000원',
      note: '필요경비에 포함',
    });
    expect(rows[keys.indexOf('expenses')].note).toBe('장부 경비 + 건강보험료 + 고향사랑기부금');
  });

  it.each(['0', undefined])('%s이면(필드가 없는 서버 포함) 보이지 않는다', (hometownDonationExpense) => {
    const rows = evidenceRows(taxReserveResult({ ...book, hometownDonationExpense }));
    expect(rows.map((r) => r.key)).not.toContain('donationExpense');
    expect(rows.find((r) => r.key === 'expenses')?.note).toBe('장부 경비 + 건강보험료');
  });
});

describe('contractMonthBounds', () => {
  it('그 연도의 1월 1일부터 12월 31일까지다', () => {
    const { minDate, maxDate } = contractMonthBounds(2025);
    expect(minDate.format('YYYY-MM-DD')).toBe('2025-01-01');
    expect(maxDate.format('YYYY-MM-DD')).toBe('2025-12-31');
  });
});

describe('validateTaxReserveForm', () => {
  const valid = () => ({
    ...emptyTaxReserveForm(2026, 'DEVELOPER'),
    contracts: [newContractRow({ start: dayjs('2026-01-01'), monthlyAmount: '7000000' })],
  });

  it('필수 값이 있으면 오류가 없다', () => {
    const errors = validateTaxReserveForm(valid(), 2026);
    expect(errors.fields).toEqual({});
    expect(errors.expenses).toEqual({});
    expect(errors.contracts).toEqual({});
  });

  it('개업 연도, 인원, 직종을 검사한다', () => {
    const errors = validateTaxReserveForm({ ...valid(), occupation: '', businessStartYear: '24', dependents: '0' }, 2026);
    expect(Object.keys(errors.fields).sort()).toEqual(['businessStartYear', 'dependents', 'occupation']);
  });

  it('계약 행: 시작 월·월 계약금 필수, 종료 월은 시작 월 이후', () => {
    const blank = newContractRow();
    const reversed = newContractRow({ start: dayjs('2026-05-01'), end: dayjs('2026-03-01'), monthlyAmount: '1' });
    const sameMonth = newContractRow({ start: dayjs('2026-07-01'), end: dayjs('2026-07-31'), monthlyAmount: '1' });
    const errors = validateTaxReserveForm({ ...valid(), contracts: [blank, reversed, sameMonth] }, 2026);
    expect(errors.contracts[blank.key]).toEqual({ start: '시작 월을 입력하세요.', monthlyAmount: '월 계약금을 입력하세요.' });
    expect(errors.contracts[reversed.key]).toEqual({ end: '계약 종료 월은 시작 월과 같거나 이후여야 합니다.' });
    expect(errors.contracts[sameMonth.key]).toBeUndefined();
  });

  it('계약의 시작·종료 월이 저장하는 연도 밖이면 백엔드와 같은 문구로 알린다 (종료 미정은 그해 12월까지라 괜찮다)', () => {
    const startOut = newContractRow({ start: dayjs('2025-12-01'), end: dayjs('2025-12-01'), monthlyAmount: '1' });
    const endOut = newContractRow({ start: dayjs('2026-01-01'), end: dayjs('2027-01-01'), monthlyAmount: '1' });
    const errors = validateTaxReserveForm({ ...valid(), contracts: [startOut, endOut] }, 2026);
    expect(errors.contracts[startOut.key]).toEqual({
      start: '2026년 안의 월이어야 합니다.',
      end: '2026년 안의 월이어야 합니다.',
    });
    expect(errors.contracts[endOut.key]).toEqual({ end: '2026년 안의 월이어야 합니다.' });

    const open = newContractRow({ start: dayjs('2026-12-01'), monthlyAmount: '1' });
    expect(validateTaxReserveForm({ ...valid(), contracts: [open] }, 2026).contracts).toEqual({});
    // 같은 계약도 다른 연도로 저장하려 하면 그 연도 밖이다
    expect(validateTaxReserveForm({ ...valid(), contracts: [open] }, 2025).contracts[open.key]).toEqual({
      start: '2025년 안의 월이어야 합니다.',
    });
    expect(buildTaxReserveRequest(valid(), 2025).ok).toBe(false);
  });

  it('계약 기간이 앞 계약과 겹치면 뒤쪽 계약의 시작 월에 표시한다 (종료 미정은 끝 없음)', () => {
    const first = newContractRow({ start: dayjs('2026-01-01'), end: dayjs('2026-06-01'), monthlyAmount: '1' });
    const touching = newContractRow({ start: dayjs('2026-06-01'), end: dayjs('2026-09-01'), monthlyAmount: '1' });
    const open = newContractRow({ start: dayjs('2026-11-01'), monthlyAmount: '1' });
    const after = newContractRow({ start: dayjs('2026-12-01'), monthlyAmount: '1' });
    const errors = validateTaxReserveForm({ ...valid(), contracts: [first, touching, open, after] }, 2026);
    expect(errors.contracts[touching.key]).toEqual({ start: '다른 계약과 기간이 겹칩니다.' });
    expect(errors.contracts[first.key]).toBeUndefined();
    expect(errors.contracts[open.key]).toBeUndefined();
    expect(errors.contracts[after.key]).toEqual({ start: '다른 계약과 기간이 겹칩니다.' }); // 종료 미정 계약 뒤라 겹침
  });

  it('붙어 있는 계약(앞 종료 월 다음 달 시작)은 겹치지 않는다', () => {
    const a = newContractRow({ start: dayjs('2026-01-01'), end: dayjs('2026-06-01'), monthlyAmount: '1' });
    const b = newContractRow({ start: dayjs('2026-07-01'), monthlyAmount: '1' });
    expect(validateTaxReserveForm({ ...valid(), contracts: [a, b] }, 2026).contracts).toEqual({});
  });

  it('계약은 1~20개', () => {
    expect(validateTaxReserveForm({ ...valid(), contracts: [] }, 2026).contractList).toBeDefined();
    // 한 해는 12개월뿐이라 21개는 연도 밖 월이 섞여도 개수 오류는 따로 나온다
    const rows = Array.from({ length: 21 }, (_, i) =>
      newContractRow({ start: dayjs('2026-01-01').add(i, 'month'), end: dayjs('2026-01-01').add(i, 'month'), monthlyAmount: '1' }),
    );
    expect(validateTaxReserveForm({ ...valid(), contracts: rows }, 2026).contractList).toBeDefined();
  });

  it('감면율이 0보다 크면 감면 시작 연도가 필요하다', () => {
    expect(validateTaxReserveForm({ ...valid(), startupReductionRate: 50 }, 2026).fields.startupReductionStartYear).toBeDefined();
    expect(
      validateTaxReserveForm({ ...valid(), startupReductionRate: 50, startupReductionStartYear: '2025' }, 2026).fields
        .startupReductionStartYear,
    ).toBeUndefined();
  });

  it('월 지출 행은 이름 1~50자, 금액 필수', () => {
    const blank = newExpenseRow();
    const long = newExpenseRow({ name: 'a'.repeat(51), monthlyAmount: '1' });
    const errors = validateTaxReserveForm({ ...valid(), expenses: [blank, long] }, 2026);
    expect(errors.expenses[blank.key]).toEqual({ name: '이름을 입력하세요.', monthlyAmount: '금액을 입력하세요.' });
    expect(errors.expenses[long.key]).toEqual({ name: '50자까지 입력할 수 있습니다.' });
  });

  it('월 지출은 100개까지', () => {
    const rows = Array.from({ length: 101 }, () => newExpenseRow({ name: 'x', monthlyAmount: '1' }));
    expect(validateTaxReserveForm({ ...valid(), expenses: rows }, 2026).expenseList).toBeDefined();
  });

  it('오류가 있으면 본문을 만들지 않는다', () => {
    expect(buildTaxReserveRequest(emptyTaxReserveForm(2026), 2026).ok).toBe(false);
  });
});

describe('serverContractErrors', () => {
  const rows = [newContractRow(), newContractRow()];
  const body = (...issues: unknown[]) => ({ body: { message: issues } });

  it('계약 오류 경로를 배열 i번째 행의 칸에 맞춘다', () => {
    const errors = serverContractErrors(
      body(
        { path: ['contracts', 1, 'start'], message: '다른 계약과 기간이 겹칩니다.' },
        { path: ['contracts', 0, 'end'], message: '종료 오류' },
      ),
      rows,
    );
    expect(errors.contracts[rows[1].key]).toEqual({ start: '다른 계약과 기간이 겹칩니다.' });
    expect(errors.contracts[rows[0].key]).toEqual({ end: '종료 오류' });
    expect(errors.contractList).toBeUndefined();
  });

  it("목록 전체 오류(['contracts'])와 없는 행은 목록 오류로, 다른 필드 오류는 무시한다", () => {
    expect(serverContractErrors(body({ path: ['contracts'], message: '1개 이상' }), rows).contractList).toBe('1개 이상');
    expect(serverContractErrors(body({ path: ['contracts', 9, 'end'], message: 'x' }), rows).contractList).toBe('x');
    expect(serverContractErrors(body({ path: ['occupation'], message: 'y' }), rows)).toEqual({ contracts: {} });
    expect(serverContractErrors(null, rows)).toEqual({ contracts: {} });
  });
});

describe('결과 표시', () => {
  const [first] = taxReserveResult().periods;

  it('구간별 월 현금흐름: 부가세 줄은 0보다 클 때만', () => {
    expect(cashFlowRows(first, taxReserveResult()).map((r) => r.key)).toEqual(['deposit', 'reserve', 'expenses']);
    const vat = cashFlowRows({ ...first, monthlyVat: '370000' }, taxReserveResult());
    expect(vat.map((r) => r.key)).toEqual(['deposit', 'reserve', 'vat', 'expenses']);
    expect(vat.map((r) => r.sign)).toEqual(['+', '-', '-', '-']);
  });

  it('지출 종류별 합계는 0인 종류를 뺀다', () => {
    expect(expenseKindTotals(taxReserveResult()).map((e) => e.kind)).toEqual([
      'NATIONAL_PENSION',
      'HEALTH_INSURANCE',
      'LIVING',
      'FIXED',
    ]);
  });

  it('경비율 정보: 초과율·배율은 있을 때만', () => {
    const standard = expenseRateRows(taxReserveResult());
    expect(standard).toEqual([
      { label: '적용 업종코드', value: '722000' },
      { label: '판정', value: '기준경비율' },
      { label: '판정 이유', value: '직전연도 수입 미입력' },
      { label: '적용 경비율', value: '기준경비율 24.7%' },
      { label: '배율', value: '2.8배' },
    ]);
    const simple = expenseRateRows(
      taxReserveResult({ expenseMethod: 'SIMPLE', expenseMethodReason: 'NEW_BUSINESS', excessRate: '0.497', multiplier: null }),
    );
    expect(simple.map((r) => r.label)).toEqual(['적용 업종코드', '판정', '판정 이유', '적용 경비율', '초과율']);
    expect(simple[3].value).toBe('단순경비율 75.2%');
  });

  it('기준경비율: 복식부기의무자는 절반만 적용한 값과 까닭을 보인다', () => {
    const rateOf = (patch: Parameters<typeof taxReserveResult>[0]) =>
      expenseRateRows(taxReserveResult(patch)).find((r) => r.label === '적용 경비율')?.value;

    expect(rateOf({ appliedStandardRate: '0.1235', multiplier: '3.4' })).toBe(
      '기준경비율 12.35% (복식부기의무자, 24.7%의 절반)',
    );
    expect(rateOf({ appliedStandardRate: '0.247' })).toBe('기준경비율 24.7%');
    // 이 필드를 모르는 서버(배포 전)
    expect(rateOf({ appliedStandardRate: undefined })).toBe('기준경비율 24.7%');
  });

  it('구간 제목과 수입 내역', () => {
    const { periods } = taxReserveResult();
    expect(periodLabel(periods[0])).toBe('2026-01 ~ 2026-06 (6개월)');
    expect(revenueBreakdown(periods)).toBe('370만×6 + 450만×6');
  });

  it('금융소득 비율: 막대는 100%에서 멈추고 원래 비율은 그대로', () => {
    expect(financialIncomeShare('5000000', '20000000')).toEqual({ percent: 25, barPercent: 25 });
    expect(financialIncomeShare('30000000', '20000000')).toEqual({ percent: 150, barPercent: 100 });
    expect(financialIncomeShare('0', '20000000')).toEqual({ percent: 0, barPercent: 0 });
  });

  it('금융소득 합계 줄: 지난 연도는 앞으로 받을 배당 줄을 뺀다', () => {
    expect(financialIncomeRows(taxReserveForecast()).map((r) => r.label)).toEqual([
      '받은 배당',
      '+ 연말까지 예상 배당',
      '+ 직접 입력',
    ]);
    expect(financialIncomeRows(taxReserveForecast({ expectedBasis: 'NONE' })).map((r) => r.label)).toEqual([
      '받은 배당',
      '+ 직접 입력',
    ]);
  });

  it('추가 세금 계산 근거: 산출세액은 적용한 쪽을 밝히고 마지막이 추가 소득세', () => {
    const { calculation } = taxReserveForecastOver().additionalTax!;
    const rows = financialIncomeTaxRows(calculation!, '610000');
    expect(rows).toContainEqual({ label: '산출세액 ((가) 적용)', value: '9,385,360원' });
    expect(rows.at(-1)).toEqual({ label: '= 추가 소득세 (0원 미만은 0원)', value: '610,000원' });
    const separate = financialIncomeTaxRows({ ...calculation!, method: 'SEPARATE' }, '0');
    expect(separate.map((r) => r.label)).toContain('산출세액 ((나) 적용)');
  });

  it('추가 세금 계산 근거: 배당가산 줄은 0보다 클 때만, 배당세액공제는 산출세액 다음', () => {
    const calculation = taxReserveForecastOver().additionalTax!.calculation!;
    const labels = (c: typeof calculation) => financialIncomeTaxRows(c, '0').map((r) => r.label);
    const added = ['그중 국내 주식 배당', '+ 배당가산액 (10%)', '− 배당세액공제'];
    expect(labels(calculation).filter((l) => /국내 주식|배당가산|배당세액/.test(l))).toEqual([]);

    const rows = labels({
      ...calculation,
      excessDomesticStockAmount: '100',
      grossUpRate: '0.1',
      grossUpAmount: '10',
      dividendTaxCredit: '5',
    });
    expect(rows).toEqual(expect.arrayContaining(added));
    expect(rows.indexOf('− 배당세액공제')).toBe(rows.indexOf('산출세액 ((가) 적용)') + 1);
  });

  it('건강보험 가입 유형: 저장값을 폼에 담고 선택 안 함은 null로 보낸다. 앞 연도 복사에도 들어간다', () => {
    const form = toTaxReserveForm(taxReserveSetting({ healthInsuranceType: 'EMPLOYEE' }), [], [], 2026);
    expect(form.healthInsuranceType).toBe('EMPLOYEE');
    expect(toTaxReserveForm(taxReserveSetting(), [], [], 2026).healthInsuranceType).toBe('');

    const valid = {
      ...form,
      contracts: [newContractRow({ start: dayjs('2026-01-01'), monthlyAmount: '1' })],
    };
    const body = (healthInsuranceType: typeof form.healthInsuranceType) => {
      const built = buildTaxReserveRequest({ ...valid, healthInsuranceType }, 2026);
      return built.ok ? built.body : null;
    };
    expect(body('REGIONAL')?.healthInsuranceType).toBe('REGIONAL');
    expect(body('')?.healthInsuranceType).toBeNull();

    const previous = taxReserveResponse({ setting: taxReserveSetting({ healthInsuranceType: 'REGIONAL' }) });
    expect(copyTaxReserveForm(previous, previous, 2027)?.healthInsuranceType).toBe('REGIONAL');
  });

  it('계산 기준 연도 안내: 조회 연도와 다를 때만, 경비율은 장부가 아닐 때만', () => {
    const result = taxReserveResult({ taxRuleYear: 2027, expenseRateYear: 2025 });
    expect(ruleYearNotes(result, 2027)).toEqual(['2025년 경비율 기준으로 계산했습니다.']);
    expect(ruleYearNotes(result, 2028)).toEqual(['2027년 세법 기준으로 계산했습니다.', '2025년 경비율 기준으로 계산했습니다.']);
    expect(ruleYearNotes({ ...result, expenseMethod: 'BOOK' }, 2027)).toEqual([]);
    expect(ruleYearNotes({ ...result, taxRuleYear: undefined, expenseRateYear: undefined }, 2028)).toEqual([]);
  });

  it('계산 근거: 환급이면 이름이 바뀌고 장부 모드 경비 설명이 달라진다', () => {
    const rows = evidenceRows(
      taxReserveResult({ expenseMethod: 'BOOK', expenseMethodReason: 'BOOK', mayPayment: '-1', mayLocalPayment: '5' }),
    );
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(byKey.expenses.note).toBe('장부 경비 + 건강보험료');
    expect(byKey.may.label).toBe('5월 종합소득세 환급 예상');
    expect(byKey.mayLocal.label).toBe('5월 지방소득세 납부');
    expect(rows[0].label).toBe('수입 (12개월)');
    expect(byKey.reserveRate.value).toBe('4.5%');
    expect(rows.slice(-2).map((r) => [r.label, r.value])).toEqual([
      ['월 적립액 2026-01 ~ 2026-06 (6개월)', '111,000원'],
      ['월 적립액 2026-07 ~ 2026-12 (6개월)', '135,000원'],
    ]);
    expect(byKey.revenue.note).toBe('370만×6 + 450만×6');
  });

  it('계산 근거: 고향사랑기부금 세액공제 줄은 기타 세액공제 앞에 있고, 가산세 제외면 비고가 바뀐다', () => {
    const result = taxReserveResult({ hometownDonationCredit: '100000', noBookkeepingPenalty: '0' });
    const keys = evidenceRows(result).map((r) => r.key);
    expect(keys.indexOf('hometownCredit')).toBe(keys.indexOf('otherCredit') - 1);
    const byKey = (excluded: boolean) => Object.fromEntries(evidenceRows(result, excluded).map((r) => [r.key, r]));
    expect(byKey(false).penalty.note).toBe('산출세액의 20%');
    expect(byKey(true).penalty.note).toBe('제외함');
  });

  it('계산 근거: 고향사랑기부금 금액은 지방소득세 감소분까지 합친 절세액이고 비고에 내역을 보인다', () => {
    const cellsOf = (overrides: Parameters<typeof taxReserveResult>[0]) => {
      const row = evidenceRows(taxReserveResult(overrides)).find((r) => r.key === 'hometownCredit');
      return [row?.value, row?.note];
    };
    const applied = (credit: string) => ({
      hometownDonationCredit: credit,
      totalTaxCredits: '180909',
      appliedTaxCredits: '180909',
    });
    // 10만 원 기부: 소득세 90,909 + 지방소득세 9,091 = 전액
    expect(cellsOf(applied('90909'))).toEqual(['-100,000원', '소득세 90,909원 + 지방소득세 9,091원']);
    // 2026년 15만 원 기부: 10만 + 5만 × 44%
    expect(cellsOf(applied('110909'))).toEqual(['-122,000원', '소득세 110,909원 + 지방소득세 11,091원']);
    expect(cellsOf(applied('0'))).toEqual(['0원', undefined]);
    // 세액공제가 세액을 넘어 일부만 쓰이면 절세액을 단정하지 않고 소득세 공제액만 보인다
    expect(cellsOf({ ...applied('90909'), appliedTaxCredits: '50000' })).toEqual(['-90,909원', undefined]);
  });

  it('계산 근거: 0원 공제는 부호 없이, 0이 아니면 - 부호', () => {
    const rows = evidenceRows(taxReserveResult({ otherDeductions: '0', standardCredit: '70000' }));
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(byKey.otherDeduction.value).toBe('0원');
    expect(byKey.standardCredit.value).toBe('-70,000원');
  });
});

describe('laborInsuranceOf', () => {
  it('월 450만 원: 보수액 3,559,500원에서 고용 28,470원 · 산재 9,960원 (실제 입금액과 일치)', () => {
    expect(laborInsuranceOf('4500000')).toEqual({ employmentInsurance: '28470', industrialAccidentInsurance: '9960' });
    // 실제 입금액: 4,500,000 + 부가세 450,000 - 38,430
    expect(4_500_000 + 450_000 - (28470 + 9960)).toBe(4_911_570);
  });

  it('보수액은 원 미만을 버리고, 보험료는 10원 미만을 버린다', () => {
    // 3,700,000 x 0.791 = 2,926,700 → 고용 23,413.6 · 산재 8,194.76
    expect(laborInsuranceOf('3700000')).toEqual({ employmentInsurance: '23410', industrialAccidentInsurance: '8190' });
    // 1,000,000 x 0.791 = 791,000 → 고용 6,328 · 산재 2,214.8
    expect(laborInsuranceOf('1000000')).toEqual({ employmentInsurance: '6320', industrialAccidentInsurance: '2210' });
  });

  it('10원 경계: 고용보험은 월 1,581원부터, 산재보험은 월 4,516원부터 10원이 된다', () => {
    expect(laborInsuranceOf('1580').employmentInsurance).toBe('0');
    expect(laborInsuranceOf('1581').employmentInsurance).toBe('10');
    expect(laborInsuranceOf('4515').industrialAccidentInsurance).toBe('0');
    expect(laborInsuranceOf('4516').industrialAccidentInsurance).toBe('10');
  });

  it('빈 값·0·숫자가 아닌 값은 둘 다 0', () => {
    const zero = { employmentInsurance: '0', industrialAccidentInsurance: '0' };
    expect(laborInsuranceOf('')).toEqual(zero);
    expect(laborInsuranceOf('0')).toEqual(zero);
    expect(laborInsuranceOf('000')).toEqual(zero);
    expect(laborInsuranceOf('1.5')).toEqual(zero);
    expect(laborInsuranceOf('-100')).toEqual(zero);
  });

  it('14자리 최대 금액도 정확하다 (부동소수 오차 없음)', () => {
    // 99,999,999,999,999 x 0.791 = 79,099,999,999,999.2 → 79,099,999,999,999 → 고용 632,799,999,999.99 · 산재 221,479,999,999.99
    expect(laborInsuranceOf('99999999999999')).toEqual({
      employmentInsurance: '632799999990',
      industrialAccidentInsurance: '221479999990',
    });
  });
});

describe('hasLaborInsuranceBase', () => {
  it('월 계약금이 양의 정수일 때만 참', () => {
    expect(hasLaborInsuranceBase('4500000')).toBe(true);
    expect(hasLaborInsuranceBase('')).toBe(false);
    expect(hasLaborInsuranceBase('0')).toBe(false);
    expect(hasLaborInsuranceBase('12a')).toBe(false);
  });
});
