import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Refresh from '@mui/icons-material/Refresh';
import {
  Button,
  Card,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useDeleteStockSplit, useStockSplits } from '../api/queries';
import type { StockSplitItem, StockSplitSource } from '../api/types';
import { EmptyState, ErrorAlert, KeyValue, PageHeader } from '../components/common';
import { TableCardSkeleton } from '../components/skeletons';
import { ConfirmDeleteDialog } from '../components/ConfirmDeleteDialog';
import { RegisterStockSplitDialog } from '../components/RegisterStockSplitDialog';
import { SecurityLabel } from '../components/SecurityLabel';
import { formatDate } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { filterBySecurity } from '../lib/securityFilter';
import { stickyCellSx } from '../lib/stickyColumn';
import { splitRatioLabel } from '../lib/stockSplit';

const SOURCE_LABELS: Record<StockSplitSource, string> = {
  KIS: '자동 (KIS)',
  MASSIVE: '자동 (Massive)',
  MANUAL: '직접 등록',
};

/**
 * 관리자: 주식 분할·병합 (GET·POST·DELETE /admin/stock-splits).
 * 자동 수집분은 보기만 하고, 직접 등록한 것만 지운다. 화면에는 종목명·심볼만 보여 준다 (securityId는 키 전용).
 * 백엔드가 전체를 한 번에 주므로 검색은 화면에서만 한다
 */
export function AdminStockSplitPage() {
  const { data, isLoading, error, refetch, isFetching } = useStockSplits();
  const [keyword, setKeyword] = useState('');
  const rows = useMemo(() => filterBySecurity(data ?? [], keyword), [data, keyword]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deleting, setDeleting] = useState<StockSplitItem | null>(null);

  return (
    <>
      <PageHeader
        title="주식 분할"
        subtitle="분할·병합을 반영해 수량과 시세를 계산 · 자동 수집 + 직접 등록"
        action={
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <TextField
              size="small"
              label="종목 검색"
              placeholder="종목명·심볼"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              sx={{ width: 200 }}
            />
            <Button variant="outlined" startIcon={<Refresh />} onClick={() => refetch()} disabled={isFetching}>
              새로고침
            </Button>
            <Button variant="contained" startIcon={<Add />} onClick={() => setRegisterOpen(true)}>
              분할 등록
            </Button>
          </Stack>
        }
      />

      {isLoading ? (
        <TableCardSkeleton label="주식 분할" />
      ) : error ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <Card>
          <EmptyState title="등록된 주식 분할이 없습니다." />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title="검색 결과가 없습니다." />
        </Card>
      ) : (
        <Card sx={{ opacity: isFetching ? 0.6 : 1, transition: 'opacity .2s' }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, pt: 1.5 }}>
            {keyword.trim() ? `${rows.length} / ${data.length}건` : `${data.length}건`}
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
                  <TableCell>적용일</TableCell>
                  <TableCell>비율</TableCell>
                  <TableCell>출처</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((item) => (
                  <TableRow key={`${item.securityId}-${item.effectiveDate}`} hover>
                    <TableCell sx={stickyCellSx()}>
                      <SecurityLabel name={item.name ?? '-'} symbol={item.symbol} />
                    </TableCell>
                    <TableCell sx={numericSx}>{formatDate(item.effectiveDate)}</TableCell>
                    <TableCell sx={numericSx}>{splitRatioLabel(item)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{SOURCE_LABELS[item.source] ?? item.source}</TableCell>
                    <TableCell align="right">
                      {item.source === 'MANUAL' && (
                        <Tooltip title="삭제">
                          <IconButton
                            size="small"
                            aria-label={`${item.name ?? '종목'} ${formatDate(item.effectiveDate)} 삭제`}
                            onClick={() => setDeleting(item)}
                          >
                            <DeleteOutline fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <RegisterStockSplitDialog open={registerOpen} onClose={() => setRegisterOpen(false)} />
      <DeleteStockSplitDialog item={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function DeleteStockSplitDialog({ item, onClose }: { item: StockSplitItem | null; onClose: () => void }) {
  const remove = useDeleteStockSplit();

  return (
    <ConfirmDeleteDialog
      target={item}
      title="주식 분할 삭제"
      description="삭제하면 이 분할을 빼고 수량과 수익을 다시 계산합니다."
      details={(t) => (
        <>
          <KeyValue label="종목" value={t.name ?? '-'} />
          <KeyValue label="적용일" value={formatDate(t.effectiveDate)} />
          <KeyValue label="비율" value={splitRatioLabel(t)} />
        </>
      )}
      mutation={remove}
      run={(t, options) => remove.mutate({ securityId: t.securityId, effectiveDate: t.effectiveDate }, options)}
      successMessage={(t) => `${t.name ?? '종목'}의 주식 분할을 삭제했습니다.`}
      onClose={onClose}
    />
  );
}
