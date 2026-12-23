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
  Tooltip,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { useDeleteTaxFreeDividend, useTaxFreeDividends } from '../api/queries';
import type { TaxFreeDividendItem } from '../api/types';
import { EmptyState, ErrorAlert, KeyValue, PageHeader } from '../components/common';
import { TableCardSkeleton } from '../components/skeletons';
import { ConfirmDeleteDialog } from '../components/ConfirmDeleteDialog';
import { RegisterTaxFreeDividendDialog } from '../components/RegisterTaxFreeDividendDialog';
import { formatDate, formatDateTime } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { securityNameSx, stickyCellSx } from '../lib/stickyColumn';
import { taxFreeRangeLabel } from '../lib/taxFreeDividends';

/**
 * 관리자: 감액배당(비과세) 지정 (GET·POST·DELETE /admin/tax-free-dividends).
 * 외부 API에 감액배당 구분이 없어 종목 + 배당 기준일 기간을 직접 지정한다. 화면에는 종목명만 보여 준다 (securityId는 키 전용)
 */
export function AdminTaxFreeDividendPage() {
  const { data, isLoading, error, refetch, isFetching } = useTaxFreeDividends();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deleting, setDeleting] = useState<TaxFreeDividendItem | null>(null);

  return (
    <>
      <PageHeader
        title="감액배당(비과세) 지정"
        subtitle="배당 기준일이 기간 안인 배당은 모든 계좌에서 세금 0 · 국내 종목만 · 외부 API에 구분이 없어 직접 지정"
        action={
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<Refresh />} onClick={() => refetch()} disabled={isFetching}>
              새로고침
            </Button>
            <Button variant="contained" startIcon={<Add />} onClick={() => setRegisterOpen(true)}>
              기간 등록
            </Button>
          </Stack>
        }
      />

      {isLoading ? (
        <TableCardSkeleton label="비과세 배당" />
      ) : error ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <Card>
          <EmptyState title="비과세로 지정한 배당이 없습니다." description="‘기간 등록’으로 감액배당 종목을 추가하세요." />
        </Card>
      ) : (
        <Card sx={{ opacity: isFetching ? 0.6 : 1, transition: 'opacity .2s' }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
                  <TableCell>시작 기준일</TableCell>
                  <TableCell>마지막 기준일</TableCell>
                  <TableCell>메모</TableCell>
                  <TableCell>수정 시각</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map((item) => (
                  <TableRow key={`${item.securityId}-${item.from}`} hover>
                    <TableCell sx={stickyCellSx()}>
                      <Typography variant="body2" sx={{ fontWeight: 600, ...securityNameSx() }}>
                        {item.name ?? '-'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={numericSx}>{formatDate(item.from)}</TableCell>
                    <TableCell sx={numericSx}>{item.to ? formatDate(item.to) : '끝 없음'}</TableCell>
                    <TableCell sx={{ maxWidth: 320, overflowWrap: 'anywhere' }}>{item.memo ?? '-'}</TableCell>
                    <TableCell sx={numericSx}>{formatDateTime(item.updatedAt)}</TableCell>
                    <TableCell align="right">
                      <Tooltip title="삭제">
                        <IconButton
                          size="small"
                          aria-label={`${item.name ?? '종목'} ${formatDate(item.from)} 삭제`}
                          onClick={() => setDeleting(item)}
                        >
                          <DeleteOutline fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <RegisterTaxFreeDividendDialog open={registerOpen} onClose={() => setRegisterOpen(false)} />
      <DeleteTaxFreeDividendDialog item={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function DeleteTaxFreeDividendDialog({ item, onClose }: { item: TaxFreeDividendItem | null; onClose: () => void }) {
  const remove = useDeleteTaxFreeDividend();

  return (
    <ConfirmDeleteDialog
      target={item}
      title="비과세 지정 삭제"
      description="삭제하면 배당 기준일이 이 기간인 배당에 다시 세금을 계산합니다."
      details={(t) => (
        <>
          <KeyValue label="종목" value={t.name ?? '-'} />
          <KeyValue label="기간" value={taxFreeRangeLabel(t.from, t.to)} />
          {t.memo && <KeyValue label="메모" value={t.memo} />}
        </>
      )}
      mutation={remove}
      run={(t, options) => remove.mutate({ securityId: t.securityId, from: t.from }, options)}
      successMessage={(t) => `${t.name ?? '종목'}의 비과세 지정을 삭제했습니다.`}
      onClose={onClose}
    />
  );
}
