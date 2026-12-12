import { TableCell, TableSortLabel } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import type { SortState } from '../lib/tableSort';

/** 누르면 정렬하는 열 제목 (처음 내림차순, 다시 누르면 오름차순) */
export function SortableHeaderCell<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  align,
  sx,
}: {
  label: ReactNode;
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  align?: 'left' | 'right';
  /** 추가 스타일 (예: 가로 스크롤 때 고정하는 `stickyCellSx`) */
  sx?: SxProps<Theme>;
}) {
  const active = sort?.key === sortKey;
  const direction = active ? sort.direction : 'desc';
  return (
    <TableCell
      align={align}
      sortDirection={active ? direction : false}
      sx={[{ whiteSpace: 'nowrap' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      <TableSortLabel
        active={active}
        direction={direction}
        onClick={() => onSort(sortKey)}
        // 오른쪽 정렬 열은 화살표를 글자 왼쪽에 둔다
        sx={align === 'right' ? { flexDirection: 'row-reverse' } : undefined}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  );
}
