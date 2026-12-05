import { act, renderHook } from '@testing-library/react';
import { useTableSort } from '../../src/lib/useTableSort';

type Key = 'name' | 'amount';

describe('useTableSort', () => {
  it('초기값을 생략하면 정렬 전(null)', () => {
    const { result } = renderHook(() => useTableSort<Key>());
    expect(result.current.sort).toBeNull();
  });

  it('초기값을 주면 그 정렬로 시작', () => {
    const { result } = renderHook(() => useTableSort<Key>({ key: 'amount', direction: 'desc' }));
    expect(result.current.sort).toEqual({ key: 'amount', direction: 'desc' });
  });

  it('onSort는 nextSort 규칙대로 바뀐다: 새 열은 내림차순, 같은 열은 방향 뒤집기', () => {
    const { result } = renderHook(() => useTableSort<Key>());
    act(() => result.current.onSort('name'));
    expect(result.current.sort).toEqual({ key: 'name', direction: 'desc' });
    act(() => result.current.onSort('name'));
    expect(result.current.sort).toEqual({ key: 'name', direction: 'asc' });
    act(() => result.current.onSort('name'));
    expect(result.current.sort).toEqual({ key: 'name', direction: 'desc' });
    act(() => result.current.onSort('amount'));
    expect(result.current.sort).toEqual({ key: 'amount', direction: 'desc' });
  });

  it('초기 정렬에서 다른 열을 누르면 그 열 내림차순, 같은 열이면 뒤집는다', () => {
    const { result } = renderHook(() => useTableSort<Key>({ key: 'amount', direction: 'desc' }));
    act(() => result.current.onSort('amount'));
    expect(result.current.sort).toEqual({ key: 'amount', direction: 'asc' });
    act(() => result.current.onSort('name'));
    expect(result.current.sort).toEqual({ key: 'name', direction: 'desc' });
  });
});
