import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AdminRequestLogPage } from '../../src/pages/AdminRequestLogPage';
import { requestLogItem } from '../fixtures';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls, selectOption } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const render = () => renderPage(<AdminRequestLogPage />, { route: '/admin/request-logs', path: '/admin/request-logs' });

const MIXED = [
  requestLogItem({ id: 14, status: 200, ip: '203.0.113.7', userId: 7 }),
  requestLogItem({ id: 13, status: 301, ip: '198.51.100.2', userId: 8 }),
  requestLogItem({ id: 12, status: 404, ip: null, userId: null, userAgent: null, url: '/nope' }),
  requestLogItem({ id: 11, status: 503, ip: '203.0.113.9', userId: 9 }),
];

/** 마지막으로 보낸 요청 쿼리 */
const lastQuery = () => requestCalls('GET', '/admin/request-logs').at(-1)?.query;

describe('AdminRequestLogPage', () => {
  it('열 순서대로 표를 그리고 처음에는 조건 없이 50건을 요청한다', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();

    await screen.findByText('/nope');
    expect(columnHeaderTexts(screen.getByRole('table'))).toEqual([
      '시각',
      'IP',
      '사용자 ID',
      '메서드',
      'URL',
      '상태',
      '처리 시간(ms)',
      'User-Agent',
    ]);
    expect(lastQuery()).toMatchObject({ limit: 50, beforeId: undefined, ip: undefined, userId: undefined });
    expect(screen.getByText('4건 표시')).toBeInTheDocument();
  });

  it('로그인하지 않은 요청은 사용자 ID·IP·User-Agent가 없으면 "-"로 보인다', async () => {
    mockApi({ 'GET /admin/request-logs': [MIXED[2]] });
    render();

    const row = (await screen.findByText('/nope')).closest('tr')!;
    const cells = within(row).getAllByRole('cell');
    // 시각, IP, 사용자 ID, 메서드, URL, 상태, 처리 시간, User-Agent
    expect([cells[1], cells[2], cells[7]].map((c) => c.textContent)).toEqual(['-', '-', '-']);
    expect(within(row).queryByRole('button')).toBeNull();
  });

  it('상태 칩 색은 2xx success, 3xx default, 4xx warning, 5xx error', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();

    const chip = async (status: string) => (await screen.findByText(status)).closest('.MuiChip-root')!;
    expect(await chip('200')).toHaveClass('MuiChip-colorSuccess');
    expect(await chip('301')).toHaveClass('MuiChip-colorDefault');
    expect(await chip('404')).toHaveClass('MuiChip-colorWarning');
    expect(await chip('503')).toHaveClass('MuiChip-colorError');
  });

  it('필터를 채우고 조회하면 그 조건으로 다시 요청한다', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();
    await screen.findByText('/nope');

    fireEvent.change(screen.getByRole('textbox', { name: 'IP' }), { target: { value: '203.0.113.7' } });
    fireEvent.change(screen.getByRole('textbox', { name: '사용자 ID' }), { target: { value: '7' } });
    fireEvent.change(screen.getByRole('textbox', { name: '경로' }), { target: { value: '/balance' } });
    selectOption('상태', '4xx');
    // 조회를 누르기 전에는 요청하지 않는다
    expect(lastQuery()).toMatchObject({ ip: undefined });
    fireEvent.click(screen.getByRole('button', { name: '조회' }));

    await waitFor(() =>
      expect(lastQuery()).toMatchObject({
        ip: '203.0.113.7',
        userId: 7,
        statusGroup: '4',
        path: '/balance',
        beforeId: undefined,
        limit: 50,
      }),
    );
  });

  it('사용자 ID가 정수가 아니면 안내하고 조회를 막는다', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();
    await screen.findByText('/nope');

    fireEvent.change(screen.getByRole('textbox', { name: '사용자 ID' }), { target: { value: 'abc' } });

    expect(screen.getByText('사용자 ID는 1 이상의 정수여야 합니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '조회' })).toBeDisabled();
  });

  it('초기화하면 입력을 비우고 조건 없는 목록으로 돌아간다', async () => {
    mockApi({
      'GET /admin/request-logs': (options: { query?: Record<string, unknown> }) => (options.query?.ip ? [requestLogItem({ id: 1, url: '/only-mine' })] : MIXED),
    });
    render();
    await screen.findByText('/nope');
    fireEvent.change(screen.getByRole('textbox', { name: 'IP' }), { target: { value: '203.0.113.7' } });
    fireEvent.click(screen.getByRole('button', { name: '조회' }));
    await screen.findByText('/only-mine');

    fireEvent.click(screen.getByRole('button', { name: '초기화' }));

    expect(await screen.findByText('/nope')).toBeInTheDocument();
    expect(screen.queryByText('/only-mine')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'IP' })).toHaveValue('');
  });

  it('IP 칸을 누르면 그 IP로 필터를 채우고 다시 조회한다', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();

    fireEvent.click(await screen.findByRole('button', { name: '198.51.100.2' }));

    await waitFor(() => expect(lastQuery()).toMatchObject({ ip: '198.51.100.2', userId: undefined }));
    expect(screen.getByRole('textbox', { name: 'IP' })).toHaveValue('198.51.100.2');
  });

  it('사용자 ID 칸을 누르면 그 사용자로 필터를 채우고, 이미 채운 다른 조건은 유지한다', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();
    await screen.findByText('/nope');
    fireEvent.change(screen.getByRole('textbox', { name: '경로' }), { target: { value: '/balance' } });

    fireEvent.click(screen.getByRole('button', { name: '9' }));

    await waitFor(() => expect(lastQuery()).toMatchObject({ userId: 9, path: '/balance' }));
    expect(screen.getByRole('textbox', { name: '사용자 ID' })).toHaveValue('9');
  });

  it('50건을 받으면 "더 보기"로 마지막 id보다 작은 다음 쪽을 이어 붙인다', async () => {
    const firstPage = Array.from({ length: 50 }, (_, i) => requestLogItem({ id: 200 - i, url: `/first/${200 - i}` }));
    const secondPage = [requestLogItem({ id: 150, url: '/second/150' }), requestLogItem({ id: 149, url: '/second/149' })];
    mockApi({
      'GET /admin/request-logs': (options: { query?: Record<string, unknown> }) =>
        options.query?.beforeId === undefined ? firstPage : options.query.beforeId === 151 ? secondPage : [],
    });
    render();

    await screen.findByText('/first/200');
    fireEvent.click(screen.getByRole('button', { name: '더 보기' }));

    await screen.findByText('/second/150');
    expect(lastQuery()).toMatchObject({ beforeId: 151, limit: 50 });
    expect(screen.getByText('/first/200')).toBeInTheDocument();
    expect(screen.getByText('52건 표시')).toBeInTheDocument();
    // 두 번째 쪽이 50건보다 적으니 끝이다
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull();
    expect(screen.getByText('마지막 기록입니다.')).toBeInTheDocument();
  });

  it('첫 쪽이 50건보다 적으면 "더 보기"를 보이지 않는다', async () => {
    mockApi({ 'GET /admin/request-logs': MIXED });
    render();

    await screen.findByText('/nope');
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull();
  });

  it('기록이 없으면 안내 문구를 보인다', async () => {
    mockApi({ 'GET /admin/request-logs': [] });
    render();

    expect(await screen.findByText('요청 기록이 없습니다.')).toBeInTheDocument();
  });

  it('서버가 400을 주면 그 메시지를 오류로 보인다', async () => {
    mockApi({ 'GET /admin/request-logs': apiError(400, '시작일은 종료일과 같거나 이전이어야 합니다.') });
    render();

    expect(await screen.findByText('시작일은 종료일과 같거나 이전이어야 합니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });

  it('User-Agent는 한 줄로 보이고 전체는 툴팁으로 확인한다', async () => {
    const userAgent = 'Mozilla/5.0 (X11; Linux x86_64) 아주 긴 User-Agent';
    mockApi({ 'GET /admin/request-logs': [requestLogItem({ userAgent })] });
    render();

    const text = await screen.findByText(userAgent);
    expect(text).toHaveClass('MuiTypography-noWrap');
    fireEvent.mouseOver(text);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(userAgent);
  });
});
