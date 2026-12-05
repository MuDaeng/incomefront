import { useState } from 'react';
import { nextSort, type SortState } from './tableSort';

/**
 * 표 정렬 상태와 열 제목 클릭 처리. 상태를 쓰는 컴포넌트가 가진다(탭·필터를 바꿔도 유지하려면 그 위에서 호출).
 * initial을 생략하면 정렬 전(null, 서버 순서)
 */
export const useTableSort = <K extends string>(initial: SortState<K> = null) => {
  const [sort, setSort] = useState<SortState<K>>(initial);
  return { sort, onSort: (key: K) => setSort((current) => nextSort(current, key)) };
};
