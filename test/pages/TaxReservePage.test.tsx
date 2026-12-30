import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { TaxReservePage } from '../../src/pages/TaxReservePage';
import {
  expenseSummaryResponse,
  taxReserveContract,
  taxReserveForecast,
  taxReserveForecastOver,
  taxReserveResponse,
  taxReserveResult,
  taxReserveSetting,
} from '../fixtures';
import type {
  TaxReserveHealthInsurance,
  TaxReserveHighDividendOption,
  TaxReserveResponse,
  TaxReserveResult,
  UpdateTaxReserveRequest,
} from '../../src/api/types';
import { apiError, mockApi, renderPage, requestCalls, selectOption } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const THIS_YEAR = new Date().getFullYear();
const NO_INSURANCE = { employmentInsurance: '0', industrialAccidentInsurance: '0' };

const setup = (
  response = taxReserveResponse(),
  extra: Record<string, unknown> = {},
) => {
  mockApi({
    'GET /tax-reserve': response,
    'PUT /tax-reserve': response,
    'GET /expense-transactions/summary': expenseSummaryResponse(),
    ...extra,
  });
  return renderPage(<TaxReservePage />, { route: '/tax-reserve', path: '/tax-reserve' });
};

/** MUI X 날짜 필드는 숨은 input에 값을 넣어 바꾼다 */
const dateInput = (label: string) =>
  screen.getByRole('group', { name: label }).parentElement!.querySelector('input') as HTMLInputElement;
const setDate = (label: string, value: string) => fireEvent.change(dateInput(label), { target: { value } });

/** 거래내역 합계를 불러와 켜질 때까지 기다린 "거래내역으로 채우기" 버튼 */
const enabledFillButton = async () => {
  const button = screen.getByRole('button', { name: '거래내역으로 채우기' });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
};

const evidence = () => screen.getByRole('table', { name: '계산 근거' });

describe('TaxReservePage 설정 폼', () => {
  it('저장된 설정과 월 지출 항목으로 폼을 채운다', async () => {
    setup();
    expect(await screen.findByLabelText(/계약 1 월 계약금/)).toHaveValue('3700000');
    expect(dateInput('계약 1 시작 월').value).toBe(`${THIS_YEAR}.01`);
    expect(dateInput('계약 1 종료 월 (비우면 그해 12월까지)').value).toBe(`${THIS_YEAR}.06`);
    expect(screen.getByLabelText(/계약 2 월 계약금/)).toHaveValue('4500000');
    expect(dateInput('계약 2 시작 월').value).toBe(`${THIS_YEAR}.07`);
    expect(dateInput('계약 2 종료 월 (비우면 그해 12월까지)').value).toBe('');
    expect(screen.getByLabelText('개업 연도')).toHaveValue('2024');
    expect(screen.getByLabelText('지출 1 이름')).toHaveValue('국민연금');
    expect(screen.getByLabelText('지출 2 이름')).toHaveValue('월세');
    expect(screen.getByLabelText('지출 2 월 금액')).toHaveValue('800000');
  });

  it('금액 입력의 콤마·소수점 같은 글자는 지우고 정수만 남긴다', async () => {
    setup();
    const amount = await screen.findByLabelText(/계약 1 월 계약금/);
    fireEvent.change(amount, { target: { value: '1,234,567.89원' } });
    expect(amount).toHaveValue('123456789');
  });

  it('설정이 없으면 빈 폼으로 시작하고, 필수 값이 비면 저장 요청 없이 안내한다', async () => {
    setup(taxReserveResponse({ setting: null, contracts: [], expenses: [], result: null }));
    expect(await screen.findByLabelText(/계약 1 월 계약금/)).toHaveValue('');
    expect(screen.queryByLabelText(/계약 2 월 계약금/)).toBeNull();
    expect(screen.getByLabelText('개업 연도')).toHaveValue(String(THIS_YEAR));
    expect(screen.getByLabelText('기본공제 인원 (본인 포함)')).toHaveValue('1');

    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('월 계약금을 입력하세요.')).toBeInTheDocument();
    expect(screen.getByText('시작 월을 입력하세요.')).toBeInTheDocument();
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);
  });

  it('고친 설정과 월 지출 목록을 한 번의 PUT으로 보낸다', async () => {
    setup();
    const amount = await screen.findByLabelText(/계약 1 월 계약금/);
    fireEvent.change(amount, { target: { value: '4,000,000' } });
    fireEvent.change(screen.getByLabelText(/직전연도 수입금액/), { target: { value: '50000000' } });
    fireEvent.click(screen.getByRole('button', { name: '항목 추가' }));
    fireEvent.change(screen.getByLabelText('지출 3 이름'), { target: { value: ' 통신비 ' } });
    selectOption('지출 3 종류', '공과금');
    fireEvent.change(screen.getByLabelText('지출 3 월 금액'), { target: { value: '55000' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect(requestCalls('PUT', '/tax-reserve')[0].body).toEqual({
      year: THIS_YEAR,
      businessType: 'FREELANCER',
      contracts: [
        { ...NO_INSURANCE, start: `${THIS_YEAR}-01`, end: `${THIS_YEAR}-06`, monthlyAmount: '4000000' },
        { ...NO_INSURANCE, start: `${THIS_YEAR}-07`, end: null, monthlyAmount: '4500000' },
      ],
      occupation: 'DEVELOPER',
      businessStartYear: 2024,
      previousYearRevenue: '50000000',
      expenseMode: 'RATE',
      bookExpenses: '0',
      dependents: 1,
      yellowUmbrella: '0',
      otherDeductions: '0',
      startupReductionRate: 0,
      startupReductionStartYear: null,
      pensionSavings: '0',
      irpContribution: '0',
      doubleEntryBookkeeping: false,
      electronicFiling: true,
      otherTaxCredits: '0',
      hometownDonation: '0',
      excludeNoBookkeepingPenalty: false,
      laborInsurance: false,
      paidNextMonth: false,
      otherFinancialIncome: '0',
      healthInsuranceType: null,
      previousYearTax: null,
      expenses: [
        { name: '국민연금', kind: 'NATIONAL_PENSION', monthlyAmount: '180000' },
        { name: '월세', kind: 'LIVING', monthlyAmount: '800000' },
        { name: '통신비', kind: 'UTILITY', monthlyAmount: '55000' },
      ],
    });
    expect(await screen.findByText('세금 적립 설정을 저장했습니다.')).toBeInTheDocument();
  });

  it('"거래내역으로 채우기"는 확인 뒤 월 지출 행을 그 연도 거래내역 월평균으로 바꾸고 저장은 하지 않는다', async () => {
    setup();
    await screen.findByLabelText('지출 1 이름');
    fireEvent.click(await enabledFillButton());
    expect(
      await screen.findByText(`지금 월 지출 항목을 ${THIS_YEAR}년 거래내역 월평균(2개월)으로 바꿉니다.`),
    ).toBeInTheDocument();
    expect(requestCalls('GET', '/expense-transactions/summary')[0].query).toEqual({ year: THIS_YEAR });
    // 확인 전에는 그대로
    expect(screen.getByLabelText('지출 1 이름')).toHaveValue('국민연금');

    fireEvent.click(screen.getByRole('button', { name: '바꾸기' }));
    await waitFor(() => expect(screen.getByLabelText('지출 1 이름')).toHaveValue('월세'));
    expect(screen.getByLabelText('지출 1 월 금액')).toHaveValue('350000');
    expect(screen.getByLabelText('지출 2 이름')).toHaveValue('생활비');
    expect(screen.getByLabelText('지출 2 월 금액')).toHaveValue('400000');
    expect(screen.queryByLabelText('지출 3 이름')).toBeNull();
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);

    // 고친 뒤 기존 저장 버튼으로 저장한다
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.change(screen.getByLabelText('지출 2 월 금액'), { target: { value: '420000' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect((requestCalls('PUT', '/tax-reserve')[0].body as { expenses: unknown[] }).expenses).toEqual([
      { name: '월세', kind: 'FIXED', monthlyAmount: '350000' },
      { name: '생활비', kind: 'LIVING', monthlyAmount: '420000' },
    ]);
  });

  it('"거래내역으로 채우기"를 취소하면 월 지출 행을 바꾸지 않는다', async () => {
    setup();
    await screen.findByLabelText('지출 1 이름');
    fireEvent.click(await enabledFillButton());
    fireEvent.click(await screen.findByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText('지출 1 이름')).toHaveValue('국민연금');
  });

  it('그 연도 거래내역이 없으면 "거래내역으로 채우기"를 비활성하고 이유를 툴팁으로 알린다', async () => {
    setup(taxReserveResponse(), {
      'GET /expense-transactions/summary': expenseSummaryResponse({ monthCount: 0, months: [], fillItems: [] }),
    });
    await screen.findByLabelText('지출 1 이름');
    const button = screen.getByRole('button', { name: '거래내역으로 채우기' });
    await waitFor(() => expect(button).toBeDisabled());
    fireEvent.mouseOver(button.parentElement as HTMLElement);
    expect(await screen.findByText(new RegExp(`${THIS_YEAR}년 지출 거래내역이 없습니다`))).toBeInTheDocument();
  });

  it('채울 항목이 항목 한도(100개)를 넘으면 앞의 100개만 채운다', async () => {
    const fillItems = Array.from({ length: 101 }, (_, i) => ({
      name: `항목${i + 1}`,
      kind: 'FIXED' as const,
      monthlyAmount: String(1000 + i),
    }));
    setup(taxReserveResponse(), {
      'GET /expense-transactions/summary': expenseSummaryResponse({ fillItems }),
    });
    await screen.findByLabelText('지출 1 이름');
    fireEvent.click(await enabledFillButton());
    expect(await screen.findByText(/항목이 100개를 넘어 뒤의 1개는 채우지 않습니다/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '바꾸기' }));
    await waitFor(() => expect(screen.getByLabelText('지출 100 이름')).toHaveValue('항목100'));
    expect(screen.queryByLabelText('지출 101 이름')).toBeNull();
  });

  it('월 지출 행을 위·아래로 옮기고 삭제하면 그 순서대로 보낸다', async () => {
    setup();
    await screen.findByLabelText('지출 1 이름');
    fireEvent.click(screen.getByRole('button', { name: '지출 1 아래로 이동' }));
    expect(screen.getByLabelText('지출 1 이름')).toHaveValue('월세');
    expect(screen.getByRole('button', { name: '지출 1 위로 이동' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '지출 2 삭제' }));
    expect(screen.queryByLabelText('지출 2 이름')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect((requestCalls('PUT', '/tax-reserve')[0].body as { expenses: unknown[] }).expenses).toEqual([
      { name: '월세', kind: 'LIVING', monthlyAmount: '800000' },
    ]);
  });

  it('이름이나 금액이 빈 월 지출 행이 있으면 그 행에 안내하고 저장하지 않는다', async () => {
    setup();
    await screen.findByLabelText('지출 1 이름');
    fireEvent.click(screen.getByRole('button', { name: '항목 추가' }));
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('이름을 입력하세요.')).toBeInTheDocument();
    expect(screen.getByText('금액을 입력하세요.')).toBeInTheDocument();
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);
  });

  it('비어 있는 종료 월 달력은 선택한 연도로 열려, 월만 고르면 그 연도로 들어간다', async () => {
    setup();
    await screen.findByLabelText(/계약 1 월 계약금/);
    // 값이 빈 종료 월의 달력 열기 버튼 (테스트에는 한국어 로캘이 없어 이름이 영어)
    fireEvent.click(screen.getByRole('button', { name: 'Choose date' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(new RegExp(String(THIS_YEAR)))).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('radio', { name: /^(9월|September|Sep)/ }));
    await waitFor(() => expect(dateInput('계약 2 종료 월 (비우면 그해 12월까지)').value).toBe(`${THIS_YEAR}.09`));
  });

  it('종료 월이 시작 월보다 이르면 그 계약의 종료 월 아래에 안내한다', async () => {
    setup();
    await screen.findByLabelText(/계약 1 월 계약금/);
    setDate('계약 1 시작 월', `${THIS_YEAR}.03`);
    setDate('계약 1 종료 월 (비우면 그해 12월까지)', `${THIS_YEAR}.02`);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('계약 종료 월은 시작 월과 같거나 이후여야 합니다.')).toBeInTheDocument();
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);
  });

  it('계약 기간이 앞 계약과 겹치면 저장 요청 없이 뒤쪽 계약의 시작 월 아래에 안내한다', async () => {
    setup();
    await screen.findByLabelText(/계약 1 월 계약금/);
    setDate('계약 2 시작 월', `${THIS_YEAR}.06`);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('다른 계약과 기간이 겹칩니다.')).toBeInTheDocument();
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);
  });

  it('서버가 계약 오류를 400으로 거절하면 그 계약의 칸 아래에도 문구를 보여 주고, 고치면 지운다', async () => {
    const issue = { path: ['contracts', 1, 'start'], message: '서버: 겹침' };
    setup(taxReserveResponse(), {
      'PUT /tax-reserve': Object.assign(apiError(400, '서버: 겹침'), {
        body: { statusCode: 400, message: [issue] },
      }),
    });
    await screen.findByLabelText(/계약 1 월 계약금/);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    // 칸 아래와 위쪽 오류 알림에 같은 문구가 나온다
    await waitFor(() => expect(screen.getAllByText('서버: 겹침')).toHaveLength(2));

    fireEvent.change(screen.getByLabelText(/계약 2 월 계약금/), { target: { value: '1' } });
    expect(screen.queryByText('서버: 겹침')).toBeNull();
  });

  it('계약을 추가·삭제하고, 하나만 남으면 삭제할 수 없다', async () => {
    setup(taxReserveResponse({ contracts: [taxReserveContract({ start: `${THIS_YEAR}-01`, end: null, monthlyAmount: '3700000' })] }));
    await screen.findByLabelText(/계약 1 월 계약금/);
    expect(screen.getByRole('button', { name: '계약 1 삭제' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '계약 추가' }));
    expect(screen.getByLabelText(/계약 2 월 계약금/)).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: '계약 1 삭제' }));
    expect(screen.queryByLabelText(/계약 2 월 계약금/)).toBeNull();
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('');
  });

  it('계약은 20개까지 추가할 수 있다', async () => {
    setup();
    await screen.findByLabelText(/계약 1 월 계약금/);
    for (let i = 0; i < 18; i++) fireEvent.click(screen.getByRole('button', { name: '계약 추가' }));
    expect(screen.getByLabelText(/계약 20 월 계약금/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '계약 추가' })).toBeDisabled();
  });

  it('장부를 고르면 연 실제 경비와 기장세액공제를 입력하고, 경비율 정보는 숨긴다', async () => {
    setup();
    expect(await screen.findByText('적용 업종코드')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '장부' }));
    expect(screen.queryByText('적용 업종코드')).toBeNull();
    fireEvent.change(screen.getByLabelText('연 실제 경비'), { target: { value: '12000000' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '복식부기 기장세액공제' }));
    fireEvent.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({
      expenseMode: 'BOOK',
      bookExpenses: '12000000',
      doubleEntryBookkeeping: true,
    });
  });

  it('직종 경비율 자동이면 적용 업종코드·판정·이유·경비율·배율을 읽기 전용으로 보여 준다', async () => {
    setup();
    expect(await screen.findByText('722000')).toBeInTheDocument();
    expect(screen.getByText('판정')).toBeInTheDocument();
    expect(screen.getByText('기준경비율')).toBeInTheDocument(); // 판정 값
    expect(screen.getByText('직전연도 수입 미입력')).toBeInTheDocument();
    expect(screen.getByText('기준경비율 24.7%')).toBeInTheDocument();
    expect(screen.getByText('2.8배')).toBeInTheDocument();
    expect(screen.queryByText('초과율')).toBeNull();
  });

  it('초과율이 있으면 보여 주고, 무기장가산세가 있으면 경고한다', async () => {
    setup(
      taxReserveResponse({
        result: taxReserveResult({
          expenseMethod: 'SIMPLE',
          excessRate: '0.497',
          multiplier: null,
          noBookkeepingPenalty: '928170',
        }),
      }),
    );
    expect(await screen.findByText('49.7%')).toBeInTheDocument();
    expect(screen.queryByText('배율')).toBeNull();
    expect(
      screen.getByText('장부를 쓰지 않아 무기장가산세(산출세액의 20%)가 붙습니다. 간편장부를 쓰면 줄일 수 있습니다'),
    ).toBeInTheDocument();
  });

  it('청년창업감면율을 고르면 감면 시작 연도가 필요하다', async () => {
    setup();
    await screen.findByLabelText(/계약 1 월 계약금/);
    expect(screen.getByLabelText('감면 시작 연도')).toBeDisabled();
    selectOption('청년창업감면율', '50%');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('감면 시작 연도를 4자리로 입력하세요.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('감면 시작 연도'), { target: { value: '2025' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({
      startupReductionRate: 50,
      startupReductionStartYear: 2025,
    });
  });

  it('고향사랑기부금 연 기부액을 입력해 보내고, 도움말을 보여 준다', async () => {
    setup(taxReserveResponse({ setting: taxReserveSetting({ hometownDonation: '150000' }) }));
    const donation = await screen.findByLabelText('고향사랑기부금 (연)');
    expect(donation).toHaveValue('150000');
    expect(
      screen.getByText('10만 원까지는 전액 공제(지방소득세 포함). 넘는 금액은 장부 신고면 필요경비로 처리하고, 경비율 신고면 반영하지 않습니다. 일반 기부금은 사업소득만 있는 추계신고자는 공제되지 않습니다.'),
    ).toBeInTheDocument();
    fireEvent.change(donation, { target: { value: '1,000,000' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ hometownDonation: '1000000' });
  });

  it('무기장가산세 제외를 체크하면 경고를 숨기고 그 값을 보낸다', async () => {
    setup(taxReserveResponse({ result: taxReserveResult({ noBookkeepingPenalty: '928170' }) }));
    const warning = '장부를 쓰지 않아 무기장가산세(산출세액의 20%)가 붙습니다. 간편장부를 쓰면 줄일 수 있습니다';
    expect(await screen.findByText(warning)).toBeInTheDocument();
    const exclude = screen.getByRole('checkbox', { name: '무기장가산세 제외 (소규모사업자 등 가산세가 없다고 판단할 때)' });
    expect(exclude).not.toBeChecked();

    fireEvent.click(exclude);
    expect(screen.queryByText(warning)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ excludeNoBookkeepingPenalty: true });
  });

  it('복식부기의무자가 경비율로 신고하면 간편장부 안내 대신 무신고로 본다는 경고를 보이고, 가산세 제외를 체크해도 남긴다', async () => {
    setup(
      taxReserveResponse({
        result: taxReserveResult({ appliedStandardRate: '0.1235', multiplier: '3.4', noBookkeepingPenalty: '928170' }),
      }),
    );
    expect(await screen.findByText(/복식부기의무자가 장부 없이 신고하면 신고하지 않은 것으로 봅니다/)).toBeInTheDocument();
    expect(screen.queryByText(/간편장부를 쓰면 줄일 수 있습니다/)).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: /무기장가산세 제외/ }));
    expect(screen.getByText(/복식부기의무자가 장부 없이 신고하면/)).toBeInTheDocument();
  });

  it('저장된 무기장가산세 제외 설정은 체크된 채로 나온다', async () => {
    setup(taxReserveResponse({ setting: taxReserveSetting({ excludeNoBookkeepingPenalty: true }) }));
    expect(
      await screen.findByRole('checkbox', { name: '무기장가산세 제외 (소규모사업자 등 가산세가 없다고 판단할 때)' }),
    ).toBeChecked();
  });

  it('장부 모드에서는 무기장가산세 제외 체크박스를 보이지 않는다', async () => {
    setup();
    await screen.findByText('적용 업종코드');
    fireEvent.click(screen.getByRole('radio', { name: '장부' }));
    expect(screen.queryByRole('checkbox', { name: /무기장가산세 제외/ })).toBeNull();
  });

  describe('특수고용 고용·산재보험 옵션', () => {
    const LABEL = '특수고용(노무제공자) 고용·산재보험료를 계약업체가 떼고 입금';
    const insured = (year = THIS_YEAR) => [
      taxReserveContract({
        start: `${year}-01`,
        end: null,
        monthlyAmount: '3700000',
        employmentInsurance: '7000',
        industrialAccidentInsurance: '3000',
      }),
    ];

    it('체크하면 계약마다 고용보험·산재보험 칸이 보이고, 값이 저장 body에 들어간다', async () => {
      setup();
      const option = await screen.findByRole('checkbox', { name: LABEL });
      expect(option).not.toBeChecked();
      expect(
        screen.getByText(
          '지급명세서의 본인 부담 월 보험료를 계약마다 입력하세요. 장부 모드에서는 필요경비에 들어갑니다. 자동 계산은 소프트웨어기술자 기준(고용노동부고시 제2026-46호)이며, 명세서와 다르면 직접 고치세요.',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText('계약 1 고용보험 (월)')).toBeNull();

      fireEvent.click(option);
      expect(screen.getByLabelText('계약 2 산재보험 (월)')).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('계약 1 고용보험 (월)'), { target: { value: '7,000' } });
      fireEvent.change(screen.getByLabelText('계약 1 산재보험 (월)'), { target: { value: '3000' } });
      fireEvent.click(screen.getByRole('button', { name: '저장' }));

      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      const body = requestCalls('PUT', '/tax-reserve')[0].body as UpdateTaxReserveRequest;
      expect(body.laborInsurance).toBe(true);
      expect(body.contracts[0]).toMatchObject({ employmentInsurance: '7000', industrialAccidentInsurance: '3000' });
      expect(body.contracts[1]).toMatchObject({ employmentInsurance: '0', industrialAccidentInsurance: '0' });
    });

    it('자동 계산 버튼은 옵션이 켜져 있을 때만 보이고, 누르면 그 계약의 월 계약금으로 두 칸을 채워 저장 body에 들어간다', async () => {
      setup();
      const option = await screen.findByRole('checkbox', { name: LABEL });
      expect(screen.queryByRole('button', { name: '계약 1 보험료 자동 계산' })).toBeNull();

      fireEvent.click(option);
      fireEvent.click(screen.getByRole('button', { name: '계약 2 보험료 자동 계산' }));
      // 계약 2(월 450만 원)만 채워지고 계약 1은 그대로
      expect(screen.getByLabelText('계약 2 고용보험 (월)')).toHaveValue('28470');
      expect(screen.getByLabelText('계약 2 산재보험 (월)')).toHaveValue('9960');
      expect(screen.getByLabelText('계약 1 고용보험 (월)')).toHaveValue('');

      // 이미 입력한 값은 덮어쓴다 (계약 1은 월 370만 원)
      fireEvent.change(screen.getByLabelText('계약 1 고용보험 (월)'), { target: { value: '7000' } });
      fireEvent.click(screen.getByRole('button', { name: '계약 1 보험료 자동 계산' }));
      expect(screen.getByLabelText('계약 1 고용보험 (월)')).toHaveValue('23410');
      expect(screen.getByLabelText('계약 1 산재보험 (월)')).toHaveValue('8190');

      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      const body = requestCalls('PUT', '/tax-reserve')[0].body as UpdateTaxReserveRequest;
      expect(body.contracts[0]).toMatchObject({ employmentInsurance: '23410', industrialAccidentInsurance: '8190' });
      expect(body.contracts[1]).toMatchObject({ employmentInsurance: '28470', industrialAccidentInsurance: '9960' });
    });

    it('월 계약금이 비었거나 0이면 자동 계산 버튼이 비활성이다', async () => {
      setup();
      fireEvent.click(await screen.findByRole('checkbox', { name: LABEL }));
      const button = screen.getByRole('button', { name: '계약 1 보험료 자동 계산' });
      expect(button).toBeEnabled();
      fireEvent.change(screen.getByLabelText(/계약 1 월 계약금/), { target: { value: '' } });
      expect(button).toBeDisabled();
      fireEvent.change(screen.getByLabelText(/계약 1 월 계약금/), { target: { value: '0' } });
      expect(button).toBeDisabled();
      fireEvent.change(screen.getByLabelText(/계약 1 월 계약금/), { target: { value: '1000000' } });
      expect(button).toBeEnabled();
    });

    it('체크를 끄면 칸만 숨기고 laborInsurance: false로 저장하며 입력한 값은 그대로 보낸다', async () => {
      setup(taxReserveResponse({ setting: taxReserveSetting({ laborInsurance: true }), contracts: insured() }));
      const option = await screen.findByRole('checkbox', { name: LABEL });
      expect(option).toBeChecked();
      expect(screen.getByLabelText('계약 1 고용보험 (월)')).toHaveValue('7000');
      expect(screen.getByLabelText('계약 1 산재보험 (월)')).toHaveValue('3000');

      fireEvent.click(option);
      expect(screen.queryByLabelText('계약 1 고용보험 (월)')).toBeNull();
      expect(screen.queryByLabelText('계약 1 산재보험 (월)')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: '저장' }));

      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      const body = requestCalls('PUT', '/tax-reserve')[0].body as UpdateTaxReserveRequest;
      expect(body.laborInsurance).toBe(false);
      expect(body.contracts[0]).toMatchObject({ employmentInsurance: '7000', industrialAccidentInsurance: '3000' });
    });

    it('옵션이 꺼진 채 저장된 보험료도 다시 켜면 채워져 있다', async () => {
      setup(taxReserveResponse({ contracts: insured() }));
      fireEvent.click(await screen.findByRole('checkbox', { name: LABEL }));
      expect(screen.getByLabelText('계약 1 고용보험 (월)')).toHaveValue('7000');
    });

    it('서버가 보험료를 400으로 거절하면 그 칸 아래에 문구를 보여 준다', async () => {
      const issue = { path: ['contracts', 0, 'employmentInsurance'], message: '서버: 보험료 오류' };
      setup(taxReserveResponse({ setting: taxReserveSetting({ laborInsurance: true }), contracts: insured() }), {
        'PUT /tax-reserve': Object.assign(apiError(400, '서버: 보험료 오류'), {
          body: { statusCode: 400, message: [issue] },
        }),
      });
      await screen.findByLabelText('계약 1 고용보험 (월)');
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(() => expect(screen.getAllByText('서버: 보험료 오류')).toHaveLength(2));
      const cell = screen.getByLabelText('계약 1 고용보험 (월)').closest('.MuiFormControl-root') as HTMLElement;
      expect(within(cell).getByText('서버: 보험료 오류')).toBeInTheDocument();
    });
  });

  it('청년창업감면 요건 안내를 접이식으로 보여 준다', async () => {
    setup();
    await screen.findByText('청년창업감면 요건 안내');
    expect(screen.getByText(/940909 인적용역 프리랜서는 대상이 아님/)).toBeInTheDocument();
  });
});

describe('TaxReservePage 결과', () => {
  it('월 입금액에서 적립과 지출을 뺀 월 남는 돈과 지출 종류별 합계(0은 숨김)를 보여 준다', async () => {
    setup();
    // 구간마다 카드 하나: 제목, 월 계약금, 월 남는 돈(요약 + 계산식 마지막 줄)
    expect(await screen.findByText('2026-01 ~ 2026-06 (6개월)')).toBeInTheDocument();
    expect(screen.getByText('2026-07 ~ 2026-12 (6개월)')).toBeInTheDocument();
    expect(screen.getAllByText('월 계약금 3,700,000원')).toHaveLength(2); // 카드 + 계산 근거
    expect(screen.getAllByText('월 계약금 4,500,000원')).toHaveLength(2);
    expect(screen.getAllByText('2,232,900원')).toHaveLength(2);
    expect(screen.getAllByText('2,982,500원')).toHaveLength(2);
    expect(screen.getByText('3,577,900원')).toBeInTheDocument(); // 첫 구간 월 입금액
    expect(screen.getByText('4,351,500원')).toBeInTheDocument(); // 둘째 구간 월 입금액
    expect(screen.getAllByText('− 월 종소세 적립')).toHaveLength(2);
    expect(screen.getAllByText('111,000원')).toHaveLength(2); // 카드 + 계산 근거의 구간별 월 적립액
    expect(screen.getAllByText('135,000원')).toHaveLength(2);
    expect(screen.queryByText('− 월 부가세 적립')).toBeNull();
    expect(screen.getAllByText('1,234,000원')).toHaveLength(2); // 월 지출 합계 (구간마다)

    expect(screen.getAllByText('지출 종류별 합계')).toHaveLength(1); // 공통으로 한 번
    const kinds = screen.getByText('지출 종류별 합계').parentElement as HTMLElement;
    expect(within(kinds).getByText('국민연금')).toBeInTheDocument();
    expect(within(kinds).getByText('생활비')).toBeInTheDocument();
    expect(within(kinds).queryByText('공과금')).toBeNull();
  });

  describe('고용·산재보험료', () => {
    const [first, second] = taxReserveResult().periods;
    const withInsurance = (overrides: Partial<TaxReserveResult> = {}) =>
      taxReserveResponse({
        setting: taxReserveSetting({ laborInsurance: true }),
        result: taxReserveResult({
          laborInsuranceYear: '60000',
          periods: [{ ...first, monthlyDeposit: '3567900', monthlyLaborInsurance: '10000' }, second],
          ...overrides,
        }),
      });

    it('월 입금액 옆에 공제한 보험료를 밝히고, 계산 근거에 구간별 월 보험료 줄을 보여 준다', async () => {
      setup(withInsurance());
      expect(await screen.findByText('월 입금액 (보험료 10,000원 공제)')).toBeInTheDocument();
      expect(screen.getByText('3,567,900원')).toBeInTheDocument();
      // 보험료가 0인 구간은 그대로
      expect(screen.getAllByText('월 입금액')).toHaveLength(1);
      const row = within(evidence()).getByText('고용·산재보험료 (월) 2026-01 ~ 2026-06 (6개월)').closest('tr') as HTMLElement;
      expect(within(row).getByText('10,000원')).toBeInTheDocument();
      expect(within(evidence()).queryByText('고용·산재보험료 (월) 2026-07 ~ 2026-12 (6개월)')).toBeNull();
      // 경비율이면 연 보험료 줄은 없다
      expect(within(evidence()).queryByText('고용·산재보험료 (연)')).toBeNull();
    });

    it('장부면 필요경비 아래에 연 보험료 줄이 나온다', async () => {
      setup(withInsurance({ expenseMethod: 'BOOK', expenseMethodReason: 'BOOK' }));
      await screen.findByText('월 입금액 (보험료 10,000원 공제)');
      const row = within(evidence()).getByText('고용·산재보험료 (연)').closest('tr') as HTMLElement;
      expect(within(row).getByText('60,000원')).toBeInTheDocument();
      expect(row.previousElementSibling).toBe(within(evidence()).getByText('필요경비').closest('tr'));
    });

    it('옵션이 꺼져 있거나 값이 0이면 보험료 표시가 없다', async () => {
      setup();
      await screen.findByText('지출 종류별 합계');
      expect(screen.queryByText(/보험료 .* 공제/)).toBeNull();
      expect(within(evidence()).queryByText(/고용·산재보험료/)).toBeNull();
    });
  });

  it('세금계산서 사업자는 월 부가세 적립 줄이 나온다', async () => {
    setup(
      taxReserveResponse({
        setting: taxReserveSetting({ businessType: 'VAT_INVOICE' }),
        result: taxReserveResult({
          periods: [{ ...taxReserveResult().periods[0], monthlyDeposit: '4070000', monthlyVat: '370000' }],
          withheldTax: '0',
          withheldLocalTax: '0',
        }),
      }),
    );
    expect(await screen.findByText('− 월 부가세 적립')).toBeInTheDocument();
    expect(screen.getByText('370,000원')).toBeInTheDocument();
  });

  it('남는 돈이 음수여도 그대로 보여 준다', async () => {
    setup(taxReserveResponse({ result: taxReserveResult({ periods: [{ ...taxReserveResult().periods[0], monthlyRemaining: '-123456' }] }) }));
    expect(await screen.findAllByText('-123,456원')).toHaveLength(2);
  });

  it('계산 근거 표에 수입부터 적립 비율까지 단계별 금액을 보여 준다', async () => {
    setup();
    await screen.findByText('지출 종류별 합계');
    const table = within(evidence());
    const rowOf = (label: string) => table.getByText(label).closest('tr') as HTMLElement;

    expect(within(rowOf('수입 (12개월)')).getByText('49,200,000원')).toBeInTheDocument();
    expect(within(rowOf('수입 (12개월)')).getByText('370만×6 + 450만×6')).toBeInTheDocument();
    expect(within(rowOf('필요경비')).getByText('-41,001,000원')).toBeInTheDocument();
    expect(within(rowOf('필요경비')).getByText('기준경비율 24.7% · 배율 2.8배')).toBeInTheDocument();
    expect(within(rowOf('소득금액')).getByText('42,999,000원')).toBeInTheDocument();
    expect(within(rowOf('노란우산공제')).getByText('한도 6,000,000원')).toBeInTheDocument();
    expect(within(rowOf('과세표준')).getByText('39,339,000원')).toBeInTheDocument();
    expect(within(rowOf('세율 · 누진공제')).getByText('15%')).toBeInTheDocument();
    expect(within(rowOf('세율 · 누진공제')).getByText('누진공제 1,260,000원')).toBeInTheDocument();
    expect(within(rowOf('산출세액')).getByText('4,640,850원')).toBeInTheDocument();
    expect(within(rowOf('연금계좌 세액공제')).getByText('공제율 15%')).toBeInTheDocument();
    expect(within(rowOf('세액공제 적용액')).getByText('-90,000원')).toBeInTheDocument();
    expect(within(rowOf('고향사랑기부금 세액공제')).getByText('0원')).toBeInTheDocument();
    expect(within(rowOf('결정세액')).getByText('4,550,850원')).toBeInTheDocument();
    expect(within(rowOf('지방소득세')).getByText('455,085원')).toBeInTheDocument();
    expect(within(rowOf('기납부: 원천징수 (소득세)')).getByText('-2,520,000원')).toBeInTheDocument();
    expect(within(rowOf('기납부: 원천징수 (지방소득세)')).getByText('-252,000원')).toBeInTheDocument();
    expect(within(rowOf('5월 종합소득세 납부')).getByText('2,030,850원')).toBeInTheDocument();
    expect(within(rowOf('연 적립 합계')).getByText('2,233,935원')).toBeInTheDocument();
    expect(within(rowOf('적립 비율')).getByText('4.5%')).toBeInTheDocument();
    expect(within(rowOf('월 적립액 2026-01 ~ 2026-06 (6개월)')).getByText('111,000원')).toBeInTheDocument();
    expect(within(rowOf('월 적립액 2026-07 ~ 2026-12 (6개월)')).getByText('135,000원')).toBeInTheDocument();
  });

  it('5월 납부액이 음수면 환급 예상으로 보여 준다', async () => {
    setup(taxReserveResponse({ result: taxReserveResult({ mayPayment: '-300000', mayLocalPayment: '-30000' }) }));
    await screen.findByText('지출 종류별 합계');
    const table = within(evidence());
    expect(within(table.getByText('5월 종합소득세 환급 예상').closest('tr') as HTMLElement).getByText('300,000원')).toBeInTheDocument();
    expect(table.getByText('5월 지방소득세 환급 예상')).toBeInTheDocument();
    expect(table.queryByText('5월 종합소득세 납부')).toBeNull();
  });

  describe('계산 기준 연도', () => {
    const NOTE = /년 (세법|경비율) 기준으로 계산했습니다/;
    const shown = async (result: TaxReserveResult) => {
      setup(taxReserveResponse({ result }));
      await screen.findByText('지출 종류별 합계');
    };

    it('조회 연도와 다른 해의 세법·경비율을 쓰면 알린다', async () => {
      await shown(taxReserveResult({ taxRuleYear: THIS_YEAR - 1, expenseRateYear: THIS_YEAR - 2 }));
      expect(screen.getByText(`${THIS_YEAR - 1}년 세법 기준으로 계산했습니다.`)).toBeInTheDocument();
      expect(screen.getByText(`${THIS_YEAR - 2}년 경비율 기준으로 계산했습니다.`)).toBeInTheDocument();
    });

    it('연도가 같으면 안내가 없다', async () => {
      await shown(taxReserveResult());
      expect(screen.queryByText(NOTE)).toBeNull();
    });

    it('장부로 계산하면 경비율 연도는 알리지 않는다', async () => {
      await shown(
        taxReserveResult({ expenseMethod: 'BOOK', expenseMethodReason: 'BOOK', expenseRateYear: THIS_YEAR - 1 }),
      );
      expect(screen.queryByText(NOTE)).toBeNull();
    });

    it('연도를 주지 않는 서버(배포 전)에서는 안내가 없다', async () => {
      const result = taxReserveResult();
      delete result.taxRuleYear;
      delete result.expenseRateYear;
      await shown(result);
      expect(screen.queryByText(NOTE)).toBeNull();
    });
  });

  it('result가 null이면 안내 문구를 보여 준다', async () => {
    setup(taxReserveResponse({ result: null }));
    expect(
      await screen.findByText('설정을 저장하거나 계약 기간이 이 연도와 겹치는지 확인하세요'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: '계산 근거' })).toBeNull();
  });

  describe('금융소득 연말 예상', () => {
    const card = () =>
      within(screen.getByRole('progressbar', { name: '금융소득 기준 대비' }).closest('.MuiCard-root') as HTMLElement);
    /** 금융소득 카드의 KeyValue 한 줄에서 라벨 옆 금액 */
    const valueOf = (label: string) => card().getByText(label).nextElementSibling;
    const NOT_INCLUDED = /반영하지 않은 것: 배당가산·배당세액공제, 고배당기업 배당 분리과세, 건강보험료/;

    it('받은 배당 + 예상 배당 + 직접 입력 = 합계와 2,000만 원까지 남은 금액을 보여 준다', async () => {
      // 기존 합계(financialIncome)는 새 합계와 나란히 보이지 않는다
      setup(
        taxReserveResponse({
          financialIncome: { krwAmount: '4444444', threshold: '20000000', exceeds: false, missingExchangeRate: false },
        }),
      );
      expect(await screen.findByText(`${THIS_YEAR}년 금융소득 연말 예상 (세전)`)).toBeInTheDocument();
      expect(valueOf('받은 배당')).toHaveTextContent('3,000,000원');
      expect(valueOf('+ 연말까지 예상 배당')).toHaveTextContent('2,000,000원');
      expect(valueOf('+ 직접 입력')).toHaveTextContent('0원');
      expect(valueOf('= 합계')).toHaveTextContent('5,000,000원');
      expect(screen.getByText('2,000만 원까지 15,000,000원 남았습니다.')).toBeInTheDocument();
      expect(screen.getByText('기준 20,000,000원 대비 25.00%')).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { name: '금융소득 기준 대비' })).toHaveAttribute('aria-valuenow', '25');
      expect(screen.queryByText('4,444,444원')).toBeNull();
      expect(screen.queryByText('추가 세금 (추정)')).toBeNull();
      expect(screen.queryByText(/합산 과세되어/)).toBeNull();
      expect(screen.queryByText(/환율이 없는 배당/)).toBeNull();
    });

    it('넘으면 추가 세금·모을 금액·계산 근거와 계산의 한계를 보여 준다', async () => {
      setup(taxReserveResponse({ financialIncomeForecast: taxReserveForecastOver() }));
      expect(await screen.findByText('2,000만 원을 12,100,000원 넘었습니다.')).toBeInTheDocument();
      expect(valueOf('소득세')).toHaveTextContent('610,000원');
      expect(valueOf('지방소득세')).toHaveTextContent('61,000원');
      expect(valueOf('합계')).toHaveTextContent('671,000원');
      expect(valueOf('추가로 모을 금액')).toHaveTextContent('671,000원');
      expect(valueOf('한 달에 (5개월)')).toHaveTextContent('134,200원');
      expect(screen.getByText('위의 월 적립액과 월 남는 돈에는 이 금액이 들어 있지 않습니다.')).toBeInTheDocument();
      expect(screen.queryByText(NOT_INCLUDED)).toBeNull();
      expect(screen.getByRole('button', { name: '추가 세금 계산의 한계' })).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByText('직접 입력한 이자·배당은 배당세액공제 대상이 아닙니다.')).toBeInTheDocument();
      expect(screen.getByText('추정치이니 신고 전에 홈택스에서 확인하세요.')).toBeInTheDocument();
      expect(screen.queryByText(/5월 환급 예상액으로 먼저/)).toBeNull();

      const toggle = screen.getByRole('button', { name: '추가 세금 계산 근거' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(valueOf('산출세액 ((가) 적용)')).toHaveTextContent('9,385,360원');
      expect(valueOf('− 외국납부세액공제')).toHaveTextContent('750,000원');
      expect(valueOf('= 추가 소득세 (0원 미만은 0원)')).toHaveTextContent('610,000원');
    });

    it('환급 예상으로 모을 금액이 줄면 이유를 알리고, 지난 연도처럼 월 금액이 없으면 그 줄을 뺀다', async () => {
      setup(
        taxReserveResponse({
          financialIncomeForecast: taxReserveForecastOver({
            reserveAmount: '100000',
            remainingMonths: 0,
            monthlyReserve: null,
          }),
        }),
      );
      expect(await screen.findByText('5월 환급 예상액으로 먼저 낼 수 있는 만큼은 모을 금액에서 뺐습니다.')).toBeInTheDocument();
      expect(screen.queryByText(/^한 달에/)).toBeNull();
    });

    it.each([
      [{ setting: null, result: null }, '설정을 저장하면 추가 세금을 계산합니다.'],
      [{ result: null }, '이 연도와 겹치는 계약을 저장하면 추가 세금을 계산합니다.'],
    ])('넘었지만 추가 세금을 계산하지 못하면 이유를 알린다 (%o)', async (overrides, message) => {
      setup(
        taxReserveResponse({
          ...overrides,
          financialIncomeForecast: { ...taxReserveForecastOver(), additionalTax: null },
        }),
      );
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByText('추가 세금 (추정)')).toBeNull();
    });

    it.each([
      ['ANNOUNCED', '+ 받을 배당 (공시분)', `${THIS_YEAR}년은 공시된 배당만 더했습니다.`],
      ['FORECAST_FAILED', '+ 받을 배당 (공시분)', '배당을 추정하지 못해 공시된 배당만 더했습니다.'],
      ['NONE', null, '지난 연도는 받은 배당과 직접 입력한 금액만 더했습니다.'],
    ] as const)('예상 기준 %s이면 그에 맞게 안내한다', async (expectedBasis, label, note) => {
      setup(taxReserveResponse({ financialIncomeForecast: taxReserveForecast({ expectedBasis, missingExchangeRate: true }) }));
      expect(await screen.findByText((text) => text.includes(note))).toBeInTheDocument();
      if (label) expect(screen.getByText(label)).toBeInTheDocument();
      else expect(screen.queryByText(/^\+ (연말까지|받을)/)).toBeNull();
      expect(screen.getByText('환율이 없는 배당이 있어 합계가 작게 나올 수 있습니다.')).toBeInTheDocument();
    });

    it('그 밖의 이자·배당을 저장된 값으로 채우고, 고쳐서 보낸다', async () => {
      setup(taxReserveResponse({ setting: taxReserveSetting({ otherFinancialIncome: '1200000' }) }));
      const field = await screen.findByLabelText('그 밖의 이자·배당 (연간, 세전)');
      expect(field).toHaveValue('1200000');
      expect(screen.getByText(/앱에 등록한 종목의 배당은 자동으로 더하니 넣지 마세요/)).toBeInTheDocument();

      fireEvent.change(field, { target: { value: '2,500,000' } });
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ otherFinancialIncome: '2500000' });
    });

    describe('배당가산과 고배당기업 분리과세', () => {
      const option = (overrides: Partial<TaxReserveHighDividendOption> = {}): TaxReserveHighDividendOption => ({
        separateTax: '1111111',
        withheldTax: '999999',
        remainingFinancialIncome: '25000000',
        incomeTax: '410000',
        localTax: '41000',
        totalAmount: '451000',
        difference: '-220000',
        betterChoice: 'APPLY',
        ...overrides,
      });
      const show = async (additionalTax: Parameters<typeof taxReserveForecastOver>[0]) => {
        setup(taxReserveResponse({ financialIncomeForecast: taxReserveForecastOver(additionalTax) }));
        await screen.findByText('추가 세금 (추정)');
      };

      it('신청 안 함과 전부 신청의 추가 세금, 차이, 유리한 쪽을 보여 준다', async () => {
        await show({ highDividendOption: option() });
        expect(screen.getByText('고배당기업 분리과세 비교 (추가 세금, 추정)')).toBeInTheDocument();
        expect(valueOf('신청 안 함')).toHaveTextContent('671,000원');
        // '전부 신청'은 "유리한 쪽" 값에도 나오므로 줄 이름(p)만 고른다
        expect(card().getByText('전부 신청', { selector: 'p' }).nextElementSibling).toHaveTextContent('451,000원');
        expect(valueOf('차이')).toHaveTextContent('220,000원');
        expect(valueOf('유리한 쪽')).toHaveTextContent('전부 신청');
        expect(screen.getByText(/5월 종합소득세 신고 때 직접 해야 합니다/)).toHaveTextContent('신청하지 않은 기준');
      });

      it.each([
        ['NOT_APPLY', '220000', '신청 안 함'],
        ['SAME', '0', '같음'],
      ] as const)('betterChoice %s', async (betterChoice, difference, label) => {
        await show({ highDividendOption: option({ betterChoice, difference }) });
        expect(valueOf('유리한 쪽')).toHaveTextContent(label);
      });

      it('고배당기업 배당이 없으면(null) 비교를 숨기고 새 한계 안내는 보인다', async () => {
        await show({ highDividendOption: null });
        expect(screen.queryByText(/고배당기업 분리과세 비교/)).toBeNull();
        expect(screen.getByRole('button', { name: '추가 세금 계산의 한계' })).toBeInTheDocument();
      });

      it('계산 근거에 배당가산과 배당세액공제를 넣는다', async () => {
        const calculation = taxReserveForecastOver().additionalTax!.calculation!;
        await show({
          calculation: {
            ...calculation,
            excessDomesticStockAmount: '7000000',
            grossUpAmount: '770000',
            dividendTaxCredit: '250000',
          },
        });
        expect(valueOf('그중 국내 주식 배당')).toHaveTextContent('7,000,000원');
        expect(valueOf('+ 배당가산액 (11%)')).toHaveTextContent('770,000원');
        expect(valueOf('− 배당세액공제')).toHaveTextContent('250,000원');
      });

      it('배당가산 값이 0이면 줄을 숨긴다', async () => {
        await show({});
        expect(screen.queryByText('그중 국내 주식 배당')).toBeNull();
        expect(screen.queryByText(/배당가산액/)).toBeNull();
        expect(screen.queryByText('− 배당세액공제')).toBeNull();
      });

      it('이 필드들을 주지 않는 서버(배포 전)에서는 예전 안내를 보인다', async () => {
        const forecast = taxReserveForecastOver();
        delete forecast.additionalTax!.highDividendOption;
        delete forecast.additionalTax!.calculation!.excessDomesticStockAmount;
        delete forecast.additionalTax!.calculation!.grossUpRate;
        delete forecast.additionalTax!.calculation!.grossUpAmount;
        delete forecast.additionalTax!.calculation!.dividendTaxCredit;
        setup(taxReserveResponse({ financialIncomeForecast: forecast }));

        expect(await screen.findByText(NOT_INCLUDED)).toHaveTextContent('추정치이니 신고 전에 홈택스에서 확인하세요.');
        expect(screen.queryByRole('button', { name: '추가 세금 계산의 한계' })).toBeNull();
        expect(screen.queryByText(/고배당기업 분리과세 비교/)).toBeNull();
        expect(screen.queryByText(/배당가산액|− 배당세액공제/)).toBeNull();
      });
    });

    describe('건강보험료', () => {
      const increase = (overrides: Partial<TaxReserveHealthInsurance> = {}): TaxReserveHealthInsurance => ({
        type: 'REGIONAL',
        threshold: '10000000',
        exceedsThreshold: true,
        countedFinancialIncome: '32100000',
        healthInsurance: '2307000',
        longTermCare: '303000',
        totalAmount: '2610000',
        rateYear: 2027,
        healthRate: '0.0719',
        longTermCareRatio: '0.139',
        appliedFrom: '2027-11',
        appliedTo: '2028-10',
        ...overrides,
      });
      const show = async (healthInsurance: TaxReserveHealthInsurance | null, type: 'REGIONAL' | null = 'REGIONAL') => {
        setup(
          taxReserveResponse({
            setting: taxReserveSetting({ healthInsuranceType: type }),
            financialIncomeForecast: taxReserveForecast({ healthInsurance }),
          }),
        );
        await screen.findByRole('progressbar', { name: '금융소득 기준 대비' });
      };
      const TITLE = '늘어나는 건강보험료 (추정)';

      it('1년 증가액과 두 보험료, 반영 기간, 요율 연도, 한계를 보여 준다', async () => {
        await show(increase());
        expect(valueOf('1년 예상 증가액')).toHaveTextContent('2,610,000원');
        expect(valueOf('건강보험료')).toHaveTextContent('2,307,000원');
        expect(valueOf('장기요양보험료')).toHaveTextContent('303,000원');
        expect(valueOf('반영 기간')).toHaveTextContent('2027-11 ~ 2028-10');
        expect(valueOf('적용 요율')).toHaveTextContent('2027년');
        expect(screen.getByText('월 적립액에는 이 금액이 들어 있지 않습니다.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '건강보험료 계산의 한계' })).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByText('재산보험료, 세대원 소득, 피부양자 자격은 계산하지 않습니다.')).toBeInTheDocument();
        expect(screen.getByText(/실제로 부과할지는 확정되지 않았습니다/)).toBeInTheDocument();
      });

      it('기준 이하면 늘지 않는다고만 알린다', async () => {
        await show(increase({ exceedsThreshold: false, totalAmount: '0' }));
        expect(screen.getByText('금융소득이 1,000만 원 이하라 늘지 않는 것으로 계산했습니다.')).toBeInTheDocument();
        expect(screen.queryByText('1년 예상 증가액')).toBeNull();
      });

      it('null이고 가입 유형이 없으면 고르라고 안내한다', async () => {
        await show(null, null);
        expect(screen.getByText(TITLE)).toBeInTheDocument();
        expect(screen.getByText('가입 유형을 골라 저장하면 계산합니다.')).toBeInTheDocument();
      });

      it('가입 유형이 있는데 null이면 숨긴다', async () => {
        await show(null);
        expect(screen.queryByText(TITLE)).toBeNull();
      });

      it('저장된 가입 유형을 채우고, 고쳐서 보낸다', async () => {
        await show(null);
        const select = screen.getByRole('combobox', { name: '건강보험 가입 유형' });
        expect(select).toHaveTextContent('지역가입자');

        selectOption('건강보험 가입 유형', '직장가입자');
        fireEvent.click(screen.getByRole('button', { name: '저장' }));
        await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
        expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ healthInsuranceType: 'EMPLOYEE' });
      });

      it('선택 안 함으로 바꾸면 null을 보낸다', async () => {
        await show(null);
        selectOption('건강보험 가입 유형', '선택 안 함');
        fireEvent.click(screen.getByRole('button', { name: '저장' }));
        await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
        expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ healthInsuranceType: null });
      });

      it('이 필드를 주지 않는 서버(배포 전)에서는 칸과 영역을 숨기고 보내지 않는다', async () => {
        const setting = taxReserveSetting();
        delete setting.healthInsuranceType;
        const forecast = taxReserveForecast();
        delete forecast.healthInsurance;
        setup(taxReserveResponse({ setting, financialIncomeForecast: forecast }));
        await screen.findByLabelText('그 밖의 이자·배당 (연간, 세전)');
        expect(screen.queryByRole('combobox', { name: '건강보험 가입 유형' })).toBeNull();
        expect(screen.queryByText(TITLE)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: '저장' }));
        await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
        expect(requestCalls('PUT', '/tax-reserve')[0].body).not.toHaveProperty('healthInsuranceType');
      });
    });

    describe('연말 예상을 주지 않는 서버(배포 전)', () => {
      const old = (overrides: Partial<TaxReserveResponse> = {}) => {
        const setting = taxReserveSetting();
        delete setting.otherFinancialIncome;
        return taxReserveResponse({ setting, financialIncomeForecast: undefined, ...overrides });
      };

      it('기존 금융소득 합계와 경고를 보여 준다', async () => {
        setup(
          old({
            financialIncome: { krwAmount: '23456789', threshold: '20000000', exceeds: true, missingExchangeRate: true },
          }),
        );
        expect(await screen.findByText(`${THIS_YEAR}년 금융소득 (과세 배당, 세전)`)).toBeInTheDocument();
        expect(screen.getByText('23,456,789원')).toBeInTheDocument();
        expect(screen.getByText('기준 20,000,000원 대비 117.28%')).toBeInTheDocument();
        expect(
          screen.getByText('금융소득이 2,000만 원을 넘어 사업소득과 합산 과세되어 세금이 늘 수 있습니다(이 계산에는 반영되지 않음)'),
        ).toBeInTheDocument();
        expect(screen.getByText('환율이 없는 배당이 있어 합계가 작게 나올 수 있습니다.')).toBeInTheDocument();
      });

      it('이자·배당 입력칸을 숨기고 그 값을 보내지 않는다', async () => {
        setup(old());
        await screen.findByLabelText(/계약 1 월 계약금/);
        expect(screen.queryByLabelText('그 밖의 이자·배당 (연간, 세전)')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: '저장' }));
        await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
        expect(requestCalls('PUT', '/tax-reserve')[0].body).not.toHaveProperty('otherFinancialIncome');
      });
    });
  });

  describe('일한 다음 달에 대금을 받음', () => {
    const LABEL = '일한 다음 달에 대금을 받음';
    const NOTICE = /다음 해 1월에 [\d,]+원 입금/;
    const putBody = async () => {
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      return requestCalls('PUT', '/tax-reserve')[0].body;
    };

    it('저장값을 보여 주고, 체크해서 보낸다', async () => {
      setup();
      const checkbox = await screen.findByRole('checkbox', { name: LABEL });
      expect(checkbox).not.toBeChecked();
      expect(screen.getByText('12월분을 다음 해 1월에 받으면 다음 해 원천징수율로 계산합니다.')).toBeInTheDocument();
      fireEvent.click(checkbox);
      expect(await putBody()).toMatchObject({ paidNextMonth: true });
    });

    it('세금계산서 사업자는 숨긴다', async () => {
      setup(taxReserveResponse({ setting: taxReserveSetting({ businessType: 'VAT_INVOICE' }) }));
      await screen.findByLabelText(/계약 1 월 계약금/);
      expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
    });

    it('필드를 주지 않는 서버에서는 숨기고 보내지 않는다', async () => {
      const setting = taxReserveSetting();
      delete setting.paidNextMonth;
      setup(taxReserveResponse({ setting }));
      await screen.findByLabelText(/계약 1 월 계약금/);
      expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
      expect(await putBody()).not.toHaveProperty('paidNextMonth');
    });

    it('설정이 없고 결과도 없으면 알 수 없으므로 보여 준다', async () => {
      setup(taxReserveResponse({ setting: null, result: null }));
      expect(await screen.findByRole('checkbox', { name: LABEL })).not.toBeChecked();
    });

    it('설정이 없어도 결과에 새 필드가 없으면 숨긴다', async () => {
      const result = taxReserveResult();
      delete result.decemberDeposit;
      setup(taxReserveResponse({ setting: null, result }));
      await screen.findByLabelText(/계약 1 월 계약금/);
      expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
    });

    it('12월이 든 구간 카드에만 다음 해 1월 입금액을 보여 준다', async () => {
      setup(taxReserveResponse({ result: taxReserveResult({ decemberDeposit: '4356000' }) }));
      const notices = await screen.findAllByText(NOTICE);
      expect(notices).toHaveLength(1);
      expect(notices[0]).toHaveTextContent('12월분은 다음 해 1월에 4,356,000원 입금');
      expect(notices[0].parentElement).toHaveTextContent(`${THIS_YEAR}-07 ~ ${THIS_YEAR}-12`);
    });

    it.each([
      ['null이면', null],
      ['필드가 없는 서버면', undefined],
    ])('12월분 입금액이 %s 안내를 숨긴다', async (_, decemberDeposit) => {
      setup(taxReserveResponse({ result: taxReserveResult({ decemberDeposit }) }));
      await screen.findByRole('table', { name: '계산 근거' });
      expect(screen.queryByText(NOTICE)).toBeNull();
    });
  });

  it('하단에 추정치 안내를 보여 준다', async () => {
    setup();
    expect(
      await screen.findByText('추정치이며 세무 신고가 아닙니다. 세율·경비율·공제 한도는 매년 바뀝니다.'),
    ).toBeInTheDocument();
  });

  it('조회가 실패하면 오류를 보여 준다', async () => {
    mockApi({ 'GET /tax-reserve': apiError(500, '서버 오류') });
    renderPage(<TaxReservePage />, { route: '/tax-reserve', path: '/tax-reserve' });
    expect(await screen.findByText('서버 오류')).toBeInTheDocument();
  });
});

describe('TaxReservePage 연도', () => {
  const PREV = THIS_YEAR - 1;
  const NEXT = THIS_YEAR + 1;
  /** 연도별로 응답을 달리 준다. 계약은 그 연도의 월로 채워진다 (taxReserveContracts) */
  const setupYears = (byYear: Record<number, Partial<TaxReserveResponse>>) => {
    const respond = (options: { query?: Record<string, unknown> }) => {
      const year = Number(options.query?.year);
      return taxReserveResponse({ year, ...byYear[year] });
    };
    mockApi({
      'GET /tax-reserve': respond,
       'PUT /tax-reserve': (o: { body?: unknown }) => taxReserveResponse({ year: (o.body as { year: number }).year }),
    });
    return renderPage(<TaxReservePage />, { route: '/tax-reserve', path: '/tax-reserve' });
  };

  it('연도 선택이 설정 폼 위에 하나만 있고, 처음에는 올해를 조회한다', async () => {
    setupYears({});
    await screen.findByLabelText(/계약 1 월 계약금/);
    expect(screen.getAllByRole('combobox', { name: '연도' })).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: '연도' })).toHaveTextContent(`${THIS_YEAR}년`);
    expect(screen.getByText(`${THIS_YEAR}년 설정`)).toBeInTheDocument();
    expect(requestCalls('GET', '/tax-reserve').map((c) => c.query?.year)).toEqual([THIS_YEAR]);
  });

  it('연도를 바꾸면 그 연도 응답으로 폼을 다시 채운다 (저장하지 않은 수정은 버린다)', async () => {
    setupYears({
      [PREV]: {
        setting: taxReserveSetting({ businessStartYear: 2022, dependents: 3 }),
        expenses: [{ name: '통신비', kind: 'UTILITY', monthlyAmount: '55000', sortOrder: 0 }],
      },
    });
    expect(await screen.findByLabelText('개업 연도')).toHaveValue('2024');
    fireEvent.change(screen.getByLabelText('기본공제 인원 (본인 포함)'), { target: { value: '5' } });

    selectOption('연도', `${PREV}년`);
    await waitFor(() => expect(screen.getByLabelText('개업 연도')).toHaveValue('2022'));
    expect(screen.getByLabelText('기본공제 인원 (본인 포함)')).toHaveValue('3');
    expect(screen.getByLabelText('지출 1 이름')).toHaveValue('통신비');
    expect(screen.queryByLabelText('지출 2 이름')).toBeNull();
    expect(screen.getByText(`${PREV}년 설정`)).toBeInTheDocument();
    expect(screen.getByText(`${PREV}년에 저장된 설정 기준입니다.`)).toBeInTheDocument();
    expect(screen.queryByText(/에 저장한 설정이 없습니다/)).toBeNull();
    expect(requestCalls('GET', '/tax-reserve').some((c) => c.query?.year === PREV)).toBe(true);

    // 다시 올해로 오면 입력하던 5가 아니라 저장된 값이다
    selectOption('연도', `${THIS_YEAR}년`);
    await waitFor(() => expect(screen.getByLabelText('개업 연도')).toHaveValue('2024'));
    expect(screen.getByLabelText('기본공제 인원 (본인 포함)')).toHaveValue('1');
  });

  it('저장한 설정·계약이 없는 연도는 앞 연도 값을 복사하지 않고 빈 폼과 안내를 보여 준다', async () => {
    setupYears({ [NEXT]: { setting: null, contracts: [], expenses: [], result: null } });
    expect(await screen.findByLabelText('지출 1 이름')).toHaveValue('국민연금');
    expect(screen.queryByText(/에 저장한 설정이 없습니다/)).toBeNull();

    selectOption('연도', `${NEXT}년`);
    expect(
      await screen.findByText(`${NEXT}년에 저장한 설정이 없습니다. 입력하고 저장하면 ${NEXT}년 설정으로 저장됩니다.`),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('개업 연도')).toHaveValue(String(NEXT));
    expect(screen.getByLabelText('기본공제 인원 (본인 포함)')).toHaveValue('1');
    expect(screen.queryByLabelText('지출 1 이름')).toBeNull();
    // 계약도 그 연도 것만이라 빈 행 하나로 시작한다
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('');
    expect(screen.queryByLabelText(/계약 2 월 계약금/)).toBeNull();
    expect(dateInput('계약 1 시작 월').value).toBe('');
    expect(screen.getByText(new RegExp(`${NEXT}년 안의 월만 고를 수 있고`))).toBeInTheDocument();
  });

  it('연도를 바꾸면 그 연도 계약만 보이고, 입력하던 이전 연도 계약은 남지 않는다', async () => {
    setupYears({
      [PREV]: { contracts: [taxReserveContract({ start: `${PREV}-03`, end: `${PREV}-11`, monthlyAmount: '2500000' })] },
    });
    expect(await screen.findByLabelText(/계약 2 월 계약금/)).toHaveValue('4500000');
    fireEvent.change(screen.getByLabelText(/계약 1 월 계약금/), { target: { value: '9999999' } });

    selectOption('연도', `${PREV}년`);
    await waitFor(() => expect(dateInput('계약 1 시작 월').value).toBe(`${PREV}.03`));
    expect(dateInput('계약 1 종료 월 (비우면 그해 12월까지)').value).toBe(`${PREV}.11`);
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('2500000');
    expect(screen.queryByLabelText(/계약 2 월 계약금/)).toBeNull();

    selectOption('연도', `${THIS_YEAR}년`);
    await waitFor(() => expect(dateInput('계약 1 시작 월').value).toBe(`${THIS_YEAR}.01`));
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('3700000');
    expect(screen.getByLabelText(/계약 2 월 계약금/)).toHaveValue('4500000');
  });

  it('계약의 시작·종료 월이 선택한 연도 밖이면 같은 문구로 알리고 저장하지 않는다', async () => {
    setupYears({});
    await screen.findByLabelText(/계약 1 월 계약금/);
    setDate('계약 1 시작 월', `${PREV}.12`);
    setDate('계약 2 종료 월 (비우면 그해 12월까지)', `${NEXT}.01`);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findAllByText(`${THIS_YEAR}년 안의 월이어야 합니다.`)).toHaveLength(2);
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);
  });

  it('서버가 연도 밖 월을 400으로 거절하면 그 계약의 칸 아래에 문구를 보여 준다', async () => {
    const issue = { path: ['contracts', 0, 'start'], message: `${THIS_YEAR}년 안의 월이어야 합니다.` };
    mockApi({
      'GET /tax-reserve': taxReserveResponse(),
      'PUT /tax-reserve': Object.assign(apiError(400, issue.message), { body: { statusCode: 400, message: [issue] } }),
    });
    renderPage(<TaxReservePage />, { route: '/tax-reserve', path: '/tax-reserve' });
    await screen.findByLabelText(/계약 1 월 계약금/);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(screen.getAllByText(issue.message)).toHaveLength(2));
  });

  describe('전년도 계산 결과 불러오기', () => {
    const fillButton = () => screen.getByRole('button', { name: '전년도 계산 결과 불러오기' });

    it('전년도 추정 결정세액이 있으면 값을 보여 주고, 누르면 칸에 채우되 저장은 하지 않는다', async () => {
      setupYears({ [THIS_YEAR]: { previousYearEstimatedTax: '1234567' } });
      const field = await screen.findByLabelText('전년도 종소세 결정세액');
      expect(field).toHaveValue('');
      expect(screen.getByText(new RegExp(`${PREV}년 추정 결정세액 1,234,567원`))).toBeInTheDocument();
      expect(fillButton()).toBeEnabled();

      fireEvent.click(fillButton());
      expect(field).toHaveValue('1234567');
      expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);

      // 채운 뒤 저장해야 반영된다
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ year: THIS_YEAR, previousYearTax: '1234567' });
    });

    it('이미 입력한 값이 있어도 누르면 전년도 계산 결과로 바꾼다', async () => {
      setupYears({ [THIS_YEAR]: { previousYearEstimatedTax: '700000' } });
      const field = await screen.findByLabelText('전년도 종소세 결정세액');
      fireEvent.change(field, { target: { value: '500000' } });
      fireEvent.click(fillButton());
      expect(field).toHaveValue('700000');
    });

    it('전년도 추정 결정세액이 null이면 버튼을 비활성하고 이유를 알리며, 중간예납 안내는 그대로 둔다', async () => {
      setupYears({ [THIS_YEAR]: { previousYearEstimatedTax: null } });
      await screen.findByLabelText('전년도 종소세 결정세액');
      expect(fillButton()).toBeDisabled();
      expect(screen.getByText(`${PREV}년 설정이나 계약이 없어 불러올 수 없습니다.`)).toBeInTheDocument();
      expect(screen.queryByText(/추정 결정세액/)).toBeNull();
      expect(screen.getByText('11월 중간예납(전년도 결정세액의 1/2) 계산에 쓰입니다. 비우면 0원으로 봅니다.')).toBeInTheDocument();
    });

    it('연도를 바꾸면 그 연도의 전년도(year−1) 값으로 안내한다', async () => {
      setupYears({
        [THIS_YEAR]: { previousYearEstimatedTax: '1234567' },
        [PREV]: { previousYearEstimatedTax: null },
      });
      await screen.findByText(new RegExp(`${PREV}년 추정 결정세액`));
      selectOption('연도', `${PREV}년`);
      expect(await screen.findByText(`${PREV - 1}년 설정이나 계약이 없어 불러올 수 없습니다.`)).toBeInTheDocument();
      expect(fillButton()).toBeDisabled();
    });
  });

  describe('전년도 계약으로 불러오기', () => {
    const fillButton = () => screen.getByRole('button', { name: '전년도 계약으로 불러오기' });
    const revenueField = () => screen.getByLabelText(/직전연도 수입금액/);

    it('전년도 계약 수입이 있으면 값을 보여 주고, 누르면 칸을 덮어쓰되 저장은 하지 않는다', async () => {
      setupYears({
        [THIS_YEAR]: { previousYearContractRevenue: '84000000', setting: taxReserveSetting({ previousYearRevenue: '50000000' }) },
      });
      await screen.findByLabelText(/계약 1 월 계약금/);
      expect(revenueField()).toHaveValue('50000000');
      expect(screen.getByText(new RegExp(`${PREV}년 계약 수입 84,000,000원 \\(채운 뒤 저장해야 반영됩니다\\)`))).toBeInTheDocument();
      expect(fillButton()).toBeEnabled();

      fireEvent.click(fillButton());
      expect(revenueField()).toHaveValue('84000000');
      expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);

      // 채운 뒤 저장해야 반영된다
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
      expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ year: THIS_YEAR, previousYearRevenue: '84000000' });
    });

    it('전년도 계약 수입이 null이면 버튼을 비활성하고 이유를 알린다', async () => {
      setupYears({ [THIS_YEAR]: { previousYearContractRevenue: null } });
      await screen.findByLabelText(/계약 1 월 계약금/);
      expect(fillButton()).toBeDisabled();
      expect(screen.getByText(`${PREV}년 계약이 없어 불러올 수 없습니다.`)).toBeInTheDocument();
      expect(screen.queryByText(/계약 수입/)).toBeNull();
    });

    it('연도를 바꾸면 그 연도의 전년도(year−1) 값으로 안내한다', async () => {
      setupYears({
        [THIS_YEAR]: { previousYearContractRevenue: '84000000' },
        [PREV]: { previousYearContractRevenue: null },
      });
      await screen.findByText(new RegExp(`${PREV}년 계약 수입`));
      selectOption('연도', `${PREV}년`);
      expect(await screen.findByText(`${PREV - 1}년 계약이 없어 불러올 수 없습니다.`)).toBeInTheDocument();
      expect(fillButton()).toBeDisabled();
    });
  });

  it('저장하면 선택한 연도를 year로 보내고 그 연도 설정으로 저장된다고 알린다', async () => {
    setupYears({ [PREV]: { setting: null, expenses: [], result: null } });
    await screen.findByLabelText(/계약 1 월 계약금/);
    selectOption('연도', `${PREV}년`);
    await screen.findByText(`${PREV}년에 저장한 설정이 없습니다. 입력하고 저장하면 ${PREV}년 설정으로 저장됩니다.`);
    expect(screen.getByText(`${PREV}년 설정으로 저장됩니다.`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(1));
    expect(requestCalls('PUT', '/tax-reserve')[0].body).toMatchObject({ year: PREV });
    expect(await screen.findByText('세금 적립 설정을 저장했습니다.')).toBeInTheDocument();
    // 저장 뒤 그 연도 쿼리를 다시 조회한다
    await waitFor(() => expect(requestCalls('GET', '/tax-reserve').filter((c) => c.query?.year === PREV).length).toBeGreaterThan(1));
  });

  it('결과와 금융소득도 선택한 연도 응답을 쓴다', async () => {
    setupYears({
      [PREV]: {
        result: taxReserveResult({
          periods: [{ ...taxReserveResult().periods[0], monthlyRemaining: '1111111' }],
        }),
        financialIncomeForecast: taxReserveForecast({ totalAmount: '9999999', receivedAmount: '9999999' }),
      },
    });
    expect(await screen.findByText(`${THIS_YEAR}년 금융소득 연말 예상 (세전)`)).toBeInTheDocument();
    expect(screen.queryByText('1,111,111원')).toBeNull();

    selectOption('연도', `${PREV}년`);
    expect(await screen.findByText(`${PREV}년 금융소득 연말 예상 (세전)`)).toBeInTheDocument();
    expect(screen.getAllByText('9,999,999원').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1,111,111원').length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('combobox', { name: '연도' })).toHaveLength(1);
  });
});

describe('TaxReservePage 앞 연도 설정 복사', () => {
  const PREV = THIS_YEAR - 1;
  const current = () =>
    taxReserveResponse({
      setting: null,
      contracts: [],
      expenses: [],
      result: null,
      previousYearContractRevenue: '99000000',
      previousYearEstimatedTax: '3300000',
    });
  const previous = () =>
    taxReserveResponse({
      year: PREV,
      setting: taxReserveSetting({ previousYearRevenue: '11111111', previousYearTax: '222222', dependents: 3 }),
    });
  const setupCopy = (previousResponse: TaxReserveResponse = previous()) =>
    setup(current(), {
      'GET /tax-reserve': ({ query }: { query?: Record<string, unknown> }) =>
        query?.year === PREV ? previousResponse : current(),
    });
  const findCopyButton = () => screen.findByRole('button', { name: `${PREV}년 설정 복사` });
  const previousYearRequested = () => requestCalls('GET', '/tax-reserve').some((c) => c.query?.year === PREV);

  it('앞 연도 설정을 폼에만 채우고 저장해야 반영된다고 알린다', async () => {
    setupCopy();
    fireEvent.click(await findCopyButton());

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(new RegExp(`${PREV}년 설정을 복사했습니다. 확인하고 저장해야 반영됩니다`))).toBeInTheDocument();
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('4500000');
    expect(dateInput('계약 1 시작 월').value).toBe(`${THIS_YEAR}.01`);
    expect(screen.queryByLabelText(/계약 2 월 계약금/)).toBeNull();
    expect(screen.getByLabelText(/직전연도 수입금액/)).toHaveValue('99000000');
    expect(screen.getByLabelText('전년도 종소세 결정세액')).toHaveValue('3300000');
    expect(screen.getByLabelText('기본공제 인원 (본인 포함)')).toHaveValue('3');
    expect(screen.getByLabelText('지출 2 이름')).toHaveValue('월세');
    expect(requestCalls('PUT', '/tax-reserve')).toHaveLength(0);
  });

  it('이미 입력한 값이 있으면 확인을 받고, 취소하면 그대로 둔다', async () => {
    setupCopy();
    const button = await findCopyButton();
    fireEvent.change(screen.getByLabelText(/계약 1 월 계약금/), { target: { value: '1000' } });

    fireEvent.click(button);
    expect(screen.getByText(`지금 입력한 값을 ${PREV}년 설정으로 덮어씁니다.`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('1000');

    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: '덮어쓰기' }));
    expect(screen.getByLabelText(/계약 1 월 계약금/)).toHaveValue('4500000');
  });

  it('앞 연도 설정이 없으면 버튼을 숨긴다', async () => {
    setupCopy(taxReserveResponse({ year: PREV, setting: null }));
    await screen.findByText(new RegExp(`${THIS_YEAR}년에 저장한 설정이 없습니다`));
    await waitFor(() => expect(previousYearRequested()).toBe(true));
    expect(screen.queryByRole('button', { name: `${PREV}년 설정 복사` })).toBeNull();
  });

  it('선택한 연도에 설정이 있으면 앞 연도를 조회하지 않는다', async () => {
    setup();
    await screen.findByLabelText(/계약 1 월 계약금/);
    expect(previousYearRequested()).toBe(false);
  });
});
