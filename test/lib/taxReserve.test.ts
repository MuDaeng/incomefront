import dayjs from 'dayjs';
import {
  buildTaxReserveRequest,
  cashFlowRows,
  emptyTaxReserveForm,
  evidenceRows,
  expenseKindTotals,
  expenseRateRows,
  financialIncomeShare,
  formatRatio,
  moveItem,
  newExpenseRow,
  sanitizeWon,
  serverFieldError,
  settlement,
  taxYearOptions,
  toTaxReserveForm,
  validateTaxReserveForm,
} from '../../src/lib/taxReserve';
import { taxReserveResult, taxReserveSetting } from '../fixtures';

describe('sanitizeWon', () => {
  it('숫자가 아닌 글자를 지우고 15자리까지만 남긴다', () => {
    expect(sanitizeWon('1,234,567원')).toBe('1234567');
    expect(sanitizeWon('-12.5')).toBe('125');
    expect(sanitizeWon('1234567890123456789')).toBe('123456789012345');
    expect(sanitizeWon('')).toBe('');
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
    expect(form).toMatchObject({
      businessType: 'FREELANCER',
      occupation: 'DEVELOPER',
      businessStartYear: '2026',
      expenseMode: 'RATE',
      dependents: '1',
      electronicFiling: true,
      contractStart: null,
      expenses: [],
    });
  });

  it('저장된 설정을 폼으로: 0원은 빈칸, null은 빈칸, 월 지출은 sortOrder 순', () => {
    const form = toTaxReserveForm(
      taxReserveSetting({ contractEnd: '2026-12', previousYearRevenue: '30000000', startupReductionStartYear: 2025 }),
      [
        { name: 'B', kind: 'LIVING', monthlyAmount: '2', sortOrder: 1 },
        { name: 'A', kind: 'FIXED', monthlyAmount: '1', sortOrder: 0 },
      ],
      2026,
    );
    expect(form.contractStart?.format('YYYY-MM')).toBe('2026-01');
    expect(form.contractEnd?.format('YYYY-MM')).toBe('2026-12');
    expect(form.bookExpenses).toBe('');
    expect(form.previousYearRevenue).toBe('30000000');
    expect(form.previousYearTax).toBe('');
    expect(form.startupReductionStartYear).toBe('2025');
    expect(form.expenses.map((e) => e.name)).toEqual(['A', 'B']);
  });

  it('폼을 PUT 본문으로: 앞자리 0 제거, 빈 금액은 0 또는 null, 월 지출은 이름을 다듬고 순서대로', () => {
    const form = {
      ...emptyTaxReserveForm(2026, 'DEVELOPER'),
      monthlyAmount: '0007000000',
      contractStart: dayjs('2026-03-01'),
      previousYearTax: '1000000',
      expenses: [newExpenseRow({ name: ' 월세 ', kind: 'LIVING', monthlyAmount: '0800000' })],
    };
    const result = buildTaxReserveRequest(form);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toMatchObject({
      monthlyAmount: '7000000',
      contractStart: '2026-03',
      contractEnd: null,
      previousYearRevenue: null,
      previousYearTax: '1000000',
      bookExpenses: '0',
      dependents: 1,
      startupReductionStartYear: null,
      expenses: [{ name: '월세', kind: 'LIVING', monthlyAmount: '800000' }],
    });
  });
});

describe('validateTaxReserveForm', () => {
  const valid = () => ({
    ...emptyTaxReserveForm(2026, 'DEVELOPER'),
    monthlyAmount: '7000000',
    contractStart: dayjs('2026-01-01'),
  });

  it('필수 값이 있으면 오류가 없다', () => {
    const errors = validateTaxReserveForm(valid());
    expect(errors.fields).toEqual({});
    expect(errors.expenses).toEqual({});
  });

  it('필수 값, 종료 월 순서, 개업 연도, 인원을 검사한다', () => {
    const errors = validateTaxReserveForm({
      ...emptyTaxReserveForm(2026),
      businessStartYear: '24',
      dependents: '0',
      contractEnd: dayjs('2025-12-01'),
      contractStart: dayjs('2026-01-01'),
    });
    expect(Object.keys(errors.fields).sort()).toEqual(
      ['businessStartYear', 'contractEnd', 'dependents', 'monthlyAmount', 'occupation'].sort(),
    );
  });

  it('종료 월이 시작 월과 같으면 통과한다', () => {
    expect(validateTaxReserveForm({ ...valid(), contractEnd: dayjs('2026-01-31') }).fields.contractEnd).toBeUndefined();
  });

  it('감면율이 0보다 크면 감면 시작 연도가 필요하다', () => {
    expect(validateTaxReserveForm({ ...valid(), startupReductionRate: 50 }).fields.startupReductionStartYear).toBeDefined();
    expect(
      validateTaxReserveForm({ ...valid(), startupReductionRate: 50, startupReductionStartYear: '2025' }).fields
        .startupReductionStartYear,
    ).toBeUndefined();
  });

  it('월 지출 행은 이름 1~50자, 금액 필수', () => {
    const blank = newExpenseRow();
    const long = newExpenseRow({ name: 'a'.repeat(51), monthlyAmount: '1' });
    const errors = validateTaxReserveForm({ ...valid(), expenses: [blank, long] });
    expect(errors.expenses[blank.key]).toEqual({ name: '이름을 입력하세요.', monthlyAmount: '금액을 입력하세요.' });
    expect(errors.expenses[long.key]).toEqual({ name: '50자까지 입력할 수 있습니다.' });
  });

  it('월 지출은 100개까지', () => {
    const rows = Array.from({ length: 101 }, () => newExpenseRow({ name: 'x', monthlyAmount: '1' }));
    expect(validateTaxReserveForm({ ...valid(), expenses: rows }).expenseList).toBeDefined();
  });

  it('오류가 있으면 본문을 만들지 않는다', () => {
    expect(buildTaxReserveRequest(emptyTaxReserveForm(2026)).ok).toBe(false);
  });
});

describe('serverFieldError', () => {
  it('Zod 이슈 목록에서 그 필드의 문구를 찾는다', () => {
    const body = { message: [{ path: ['contractEnd'], message: '종료 월 오류' }] };
    expect(serverFieldError({ body }, 'contractEnd')).toBe('종료 월 오류');
    expect(serverFieldError({ body }, 'contractStart')).toBeNull();
    expect(serverFieldError({ body: { errors: [{ path: ['contractEnd'], message: 'x' }] } }, 'contractEnd')).toBe('x');
  });

  it('본문이 없거나 모양이 다르면 null', () => {
    expect(serverFieldError(new Error('x'), 'contractEnd')).toBeNull();
    expect(serverFieldError(null, 'contractEnd')).toBeNull();
    expect(serverFieldError({ body: { message: 'text' } }, 'contractEnd')).toBeNull();
  });
});

describe('결과 표시', () => {
  it('월 현금흐름: 부가세 줄은 0보다 클 때만', () => {
    expect(cashFlowRows(taxReserveResult()).map((r) => r.key)).toEqual(['deposit', 'reserve', 'expenses']);
    const vat = cashFlowRows(taxReserveResult({ monthlyVat: '700000' }));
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

  it('금융소득 비율: 막대는 100%에서 멈추고 원래 비율은 그대로', () => {
    const base = { threshold: '20000000', exceeds: false, missingExchangeRate: false };
    expect(financialIncomeShare({ ...base, krwAmount: '5000000' })).toEqual({ percent: 25, barPercent: 25 });
    expect(financialIncomeShare({ ...base, krwAmount: '30000000' })).toEqual({ percent: 150, barPercent: 100 });
    expect(financialIncomeShare({ ...base, krwAmount: '0' })).toEqual({ percent: 0, barPercent: 0 });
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
    expect(rows[rows.length - 1].key).toBe('monthlyReserve');
  });
});
