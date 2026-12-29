import { fireEvent, screen, within } from '@testing-library/react';
import { DepositSimulatorPage } from '../../src/pages/DepositSimulatorPage';
import { dividendMetrics, dividendMetricsItem } from '../fixtures';
import { apiError, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const row = (name: string) => within(screen.getByText(name, { selector: 'td *' }).closest('tr')!);
const group = (n: number) => within(screen.getByRole('group', { name: `항목 ${n}` }));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('DepositSimulatorPage', () => {
  it('예금·RP·파킹통장·채권을 기준 항목과 비교해 보여 준다', () => {
    renderPage(<DepositSimulatorPage />);

    expect(row('예금').getByText('기준')).toBeInTheDocument();
    expect(row('예금').getByText('253,800원')).toBeInTheDocument();
    ['RP', '파킹통장', '채권'].forEach((name) => expect(row(name).getByText(/^[+-][\d,]+원$/)).toBeInTheDocument());
  });

  it('비과세로 복제하면 같은 상품의 과세·비과세 차이가 나온다', () => {
    renderPage(<DepositSimulatorPage />);

    fireEvent.click(screen.getByRole('button', { name: '항목 1 비과세로 복제' }));

    expect(group(2).getByRole('checkbox', { name: '비과세' })).toBeChecked();
    expect(group(1).getByRole('checkbox', { name: '비과세' })).not.toBeChecked();
    expect(row('예금 (비과세)').getByText('+46,200원')).toBeInTheDocument();
    expect(row('예금 (비과세)').getByText('300,000원')).toBeInTheDocument();
  });

  it('비과세는 항목마다 따로 체크되고, 입력은 다시 열어도 남는다', () => {
    const { unmount } = renderPage(<DepositSimulatorPage />);
    fireEvent.click(group(4).getByRole('checkbox', { name: '비과세' }));
    fireEvent.change(group(1).getByLabelText('연 금리 (세전)'), { target: { value: '4' } });
    unmount();

    renderPage(<DepositSimulatorPage />);

    expect(group(4).getByRole('checkbox', { name: '비과세' })).toBeChecked();
    expect(group(3).getByRole('checkbox', { name: '비과세' })).not.toBeChecked();
    expect(row('예금').getByText('338,400원')).toBeInTheDocument();
  });

  it('만기가 기간과 안 맞으면 만기 전 이자를 따로 알려 준다', () => {
    renderPage(<DepositSimulatorPage />);
    fireEvent.change(group(1).getByLabelText('만기'), { target: { value: '5' } });

    expect(row('예금').getByText(/만기 전 .*원 포함/)).toBeInTheDocument();
    expect(row('예금').getByText('2회')).toBeInTheDocument();
  });

  it('기준 항목을 지우면 첫 항목이 기준이 되고, 금액이 비면 안내한다', () => {
    renderPage(<DepositSimulatorPage />);
    fireEvent.click(screen.getByRole('button', { name: '항목 1 삭제' }));
    expect(row('RP').getByText('기준')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('넣을 금액'), { target: { value: '' } });
    expect(screen.getByText('넣을 금액을 입력하세요.')).toBeInTheDocument();
    expect(screen.getByText('계산할 항목이 없습니다.')).toBeInTheDocument();
  });
});

describe('DepositSimulatorPage 배당주', () => {
  const METRICS = 'GET /balance/dividend-metrics';
  const holding = dividendMetricsItem({
    securityId: 'US1',
    symbol: 'ABC',
    name: '미국종목',
    currency: 'USD',
    paymentCount: 12,
    yieldOnCost: '9.99',
    currentYield: '3.25',
  });
  const open = (label: string) => fireEvent.mouseDown(group(1).getByRole('combobox', { name: label }));
  const pick = (label: string, option: string) => {
    open(label);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
  };
  const input = (label: string) => group(1).getByLabelText(label);

  it('배당주가 없으면 보유 종목을 조회하지 않는다', () => {
    renderPage(<DepositSimulatorPage />);
    expect(requestCalls('GET', '/balance/dividend-metrics')).toHaveLength(0);
    expect(screen.queryByText('주가 손익')).toBeNull();
    expect(screen.queryByText(/예금과 같은 상품이 아닙니다/)).toBeNull();
  });

  it('보유 종목을 고르면 이름·배당률·주기·국내/미국을 채우고 고칠 수 있다', async () => {
    mockApi({ [METRICS]: dividendMetrics([holding]) });
    renderPage(<DepositSimulatorPage />);
    pick('종류', '배당주');
    expect(await group(1).findByText('고르면 현재가 기준 배당률을 채웁니다.')).toBeInTheDocument();
    expect(screen.getByText(/예금과 같은 상품이 아닙니다/)).toBeInTheDocument();

    pick('보유 종목 (선택)', '미국종목 (ABC)');
    expect(input('이름 (선택)')).toHaveValue('미국종목');
    expect(input('연 배당률 (세전)')).toHaveValue('3.25');
    expect(group(1).getByRole('combobox', { name: '배당 주기' })).toHaveTextContent('매월');
    expect(group(1).getByRole('combobox', { name: '국내/미국' })).toHaveTextContent('미국 (15%)');
    expect(input('연 주가 상승률')).toHaveValue('0');

    fireEvent.change(input('연 배당률 (세전)'), { target: { value: '5' } });
    expect(input('연 배당률 (세전)')).toHaveValue('5');
  });

  it('주가 하락은 배당과 손익을 나눠 음수로 보인다', () => {
    mockApi({ [METRICS]: dividendMetrics([]) });
    renderPage(<DepositSimulatorPage />);
    pick('종류', '배당주');
    pick('배당 주기', '매년');
    fireEvent.change(input('연 주가 상승률'), { target: { value: '-20' } });

    const stockRow = row('배당주');
    expect(stockRow.getByText('270,720원')).toBeInTheDocument();
    expect(stockRow.getByText('-2,000,000원')).toBeInTheDocument();
    expect(stockRow.getByText('-1,729,280원')).toBeInTheDocument();
    expect(screen.getByText('주가 손익')).toBeInTheDocument();
    expect(screen.getByText('세후 누적 손익')).toBeInTheDocument();
  });

  it.each([
    ['조회에 실패해도', apiError(500, '서버 오류'), '보유 종목을 불러오지 못했습니다. 직접 입력하세요.'],
    ['보유 종목이 없어도', dividendMetrics([]), '보유 종목이 없습니다. 직접 입력하세요.'],
  ])('%s 직접 입력으로 계산한다', async (_, response, message) => {
    mockApi({ [METRICS]: response });
    renderPage(<DepositSimulatorPage />);
    pick('종류', '배당주');
    expect(await group(1).findByText(message)).toBeInTheDocument();

    fireEvent.change(input('연 배당률 (세전)'), { target: { value: '4' } });
    expect(row('배당주').getAllByText('+342,718원').length).toBeGreaterThan(0);
  });
});
