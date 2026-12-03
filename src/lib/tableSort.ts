/** 표 열 정렬 방향 */
export type SortDirection = 'asc' | 'desc';

/** 정렬 중인 열과 방향. null = 정렬 전(서버 순서) */
export type SortState<K extends string> = { key: K; direction: SortDirection } | null;

/** 열 제목을 눌렀을 때의 다음 정렬: 다른 열이면 내림차순부터, 같은 열이면 방향을 뒤집는다 */
export const nextSort = <K extends string>(current: SortState<K>, key: K): SortState<K> =>
  current?.key === key
    ? { key, direction: current.direction === 'desc' ? 'asc' : 'desc' }
    : { key, direction: 'desc' };

export type SortValue = number | string | null | undefined;

const isMissing = (value: SortValue): boolean =>
  value === null || value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value));

/**
 * rows를 value 기준으로 정렬한 새 배열. 값이 없으면(null·빈 문자열·NaN) 방향과 상관없이 맨 뒤,
 * 같은 값은 원래 순서를 지킨다. 문자열은 한국어 순서로 비교한다
 */
export const sortRows = <T>(rows: readonly T[], value: (row: T) => SortValue, direction: SortDirection): T[] => {
  const sign = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: value(row) }))
    .sort((a, b) => {
      const aMissing = isMissing(a.value);
      const bMissing = isMissing(b.value);
      if (aMissing || bMissing) return aMissing === bMissing ? a.index - b.index : aMissing ? 1 : -1;
      const diff =
        typeof a.value === 'number' && typeof b.value === 'number'
          ? a.value - b.value
          : String(a.value).localeCompare(String(b.value), 'ko');
      return diff === 0 ? a.index - b.index : diff * sign;
    })
    .map(({ row }) => row);
};

/** 정렬 상태가 있으면 그 열의 값 함수로 정렬, 없으면 원래 배열 */
export const applySort = <T, K extends string>(
  rows: readonly T[],
  sort: SortState<K>,
  values: Record<K, (row: T) => SortValue>,
): readonly T[] => (sort ? sortRows(rows, values[sort.key], sort.direction) : rows);
