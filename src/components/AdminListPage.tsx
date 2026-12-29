import Add from '@mui/icons-material/Add';
import Refresh from '@mui/icons-material/Refresh';
import { Button, Card, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { stickyCellSx } from '../lib/stickyColumn';
import { EmptyState, ErrorAlert, PageHeader } from './common';
import { TableCardSkeleton } from './skeletons';

interface Props<T> {
  title: string;
  subtitle: ReactNode;
  query: { data: T[] | undefined; isLoading: boolean; isFetching: boolean; error: unknown; refetch: () => unknown };
  /** 새로고침 버튼 앞에 둘 것 (검색 칸) */
  toolbar?: ReactNode;
  addLabel: string;
  onAdd: () => void;
  skeletonLabel: string;
  empty: { title: string; description?: string };
  /** 화면에서 거른 행. 생략하면 data 전부이고, 거른 결과가 비면 "검색 결과가 없습니다." */
  rows?: T[];
  /** 표 위 한 줄 (건수) */
  caption?: ReactNode;
  /** 종목 열과 삭제 열 사이의 머리글 */
  columns: string[];
  rowKey: (item: T) => string;
  /** 고정 열(종목) 칸의 내용 */
  security: (item: T) => ReactNode;
  /** columns에 맞는 TableCell들 */
  cells: (item: T) => ReactNode;
  /** 마지막 칸 (삭제 버튼) */
  action: (item: T) => ReactNode;
  /** 등록·삭제 대화상자 */
  children?: ReactNode;
}

/** 관리자 등록 목록 화면: 머리글(새로고침·등록) → 로딩·오류·빈 상태 → 종목 열이 고정된 표 */
export function AdminListPage<T>({
  title,
  subtitle,
  query,
  toolbar,
  addLabel,
  onAdd,
  skeletonLabel,
  empty,
  rows,
  caption,
  columns,
  rowKey,
  security,
  cells,
  action,
  children,
}: Props<T>) {
  const { data, isLoading, error, refetch, isFetching } = query;
  const shown = rows ?? data ?? [];

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          <Stack direction="row" spacing={1} sx={toolbar ? { flexWrap: 'wrap', rowGap: 1 } : undefined}>
            {toolbar}
            <Button variant="outlined" startIcon={<Refresh />} onClick={() => refetch()} disabled={isFetching}>
              새로고침
            </Button>
            <Button variant="contained" startIcon={<Add />} onClick={onAdd}>
              {addLabel}
            </Button>
          </Stack>
        }
      />

      {isLoading ? (
        <TableCardSkeleton label={skeletonLabel} />
      ) : error ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <Card>
          <EmptyState title={empty.title} description={empty.description} />
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState title="검색 결과가 없습니다." />
        </Card>
      ) : (
        <Card sx={{ opacity: isFetching ? 0.6 : 1, transition: 'opacity .2s' }}>
          {caption && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, pt: 1.5 }}>
              {caption}
            </Typography>
          )}
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
                  {columns.map((column) => (
                    <TableCell key={column}>{column}</TableCell>
                  ))}
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((item) => (
                  <TableRow key={rowKey(item)} hover>
                    <TableCell sx={stickyCellSx()}>{security(item)}</TableCell>
                    {cells(item)}
                    <TableCell align="right">{action(item)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {children}
    </>
  );
}
