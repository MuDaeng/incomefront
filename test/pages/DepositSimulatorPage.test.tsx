import { fireEvent, screen, within } from '@testing-library/react';
import { DepositSimulatorPage } from '../../src/pages/DepositSimulatorPage';
import { renderPage } from '../testUtils';

const row = (name: string) => within(screen.getByText(name, { selector: 'td *' }).closest('tr')!);
const group = (n: number) => within(screen.getByRole('group', { name: `항목 ${n}` }));

beforeEach(() => localStorage.clear());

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
