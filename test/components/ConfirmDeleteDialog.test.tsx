import { fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ConfirmDeleteDialog } from '../../src/components/ConfirmDeleteDialog';
import { renderPage } from '../testUtils';

type Mutation = { isPending: boolean; error: Error | null; reset: () => void };

function setup({
  target = { name: '삼성전자' } as { name: string } | null,
  mutation = {} as Partial<Mutation>,
  succeed = true,
  withDetails = true,
  description = '삭제 안내' as ReactNode | ((t: { name: string }) => ReactNode),
} = {}) {
  const reset = vi.fn();
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  const run = vi.fn((_target: { name: string }, options: { onSuccess: () => void }) => {
    if (succeed) options.onSuccess();
  });
  renderPage(
    <ConfirmDeleteDialog
      target={target}
      title="테스트 삭제"
      description={description}
      details={withDetails ? (t) => <p>상세 {t.name}</p> : undefined}
      notice={() => <p>추가 안내</p>}
      mutation={{ isPending: false, error: null, reset, ...mutation }}
      run={run}
      successMessage={(t) => `${t.name}을 삭제했습니다.`}
      onClose={onClose}
      onDeleted={onDeleted}
    />,
  );
  return { reset, onClose, onDeleted, run };
}

describe('ConfirmDeleteDialog', () => {
  it('target이 없으면 닫혀 있다', () => {
    setup({ target: null });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('제목, 안내, 상세, 추가 안내를 보여 준다', () => {
    setup();
    expect(screen.getByRole('dialog', { name: '테스트 삭제' })).toBeInTheDocument();
    expect(screen.getByText('삭제 안내')).toBeInTheDocument();
    expect(screen.getByText('상세 삼성전자')).toBeInTheDocument();
    expect(screen.getByText('추가 안내')).toBeInTheDocument();
  });

  it('details가 없으면 상세 박스를 그리지 않는다', () => {
    setup({ withDetails: false });
    expect(screen.getByText('삭제 안내')).toBeInTheDocument();
    expect(screen.queryByText(/^상세/)).not.toBeInTheDocument();
    expect(screen.getByText('추가 안내')).toBeInTheDocument();
  });

  it('description을 함수로 받으면 target으로 안내 문구를 만든다', () => {
    setup({ description: (t) => `${t.name} 삭제 안내` });
    expect(screen.getByText('삼성전자 삭제 안내')).toBeInTheDocument();
  });

  it('삭제에 성공하면 알림을 띄우고 reset한 뒤 닫고 onDeleted를 부른다', () => {
    const { run, reset, onClose, onDeleted } = setup();
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(run).toHaveBeenCalledWith({ name: '삼성전자' }, expect.any(Object));
    expect(screen.getByText('삼성전자을 삭제했습니다.')).toBeInTheDocument();
    expect(reset).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(onDeleted).toHaveBeenCalled();
  });

  it('삭제에 실패하면 닫지 않고, 오류를 보여 준다', () => {
    const { onClose, onDeleted } = setup({ succeed: false, mutation: { error: new Error('삭제 실패') } });
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(screen.getByText('삭제 실패')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('취소하면 reset하고 닫는다', () => {
    const { reset, onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(reset).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('요청 중에는 취소할 수 없다', () => {
    const { onClose } = setup({ mutation: { isPending: true } });
    expect(screen.getByRole('button', { name: '취소' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
