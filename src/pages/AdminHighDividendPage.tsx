import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Refresh from '@mui/icons-material/Refresh';
import {
  Button,
  Card,
  IconButton,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
} from '@mui/material';
import { useState } from 'react';
import { useDeleteHighDividendCompany, useHighDividendCompanies } from '../api/queries';
import type { HighDividendCompanyItem } from '../api/types';
import { EmptyState, ErrorAlert, KeyValue, PageHeader } from '../components/common';
import { ConfirmDeleteDialog } from '../components/ConfirmDeleteDialog';
import { RegisterHighDividendDialog } from '../components/RegisterHighDividendDialog';
import { SecurityLabel } from '../components/SecurityLabel';
import { TableCardSkeleton } from '../components/skeletons';
import { formatDateTime } from '../lib/format';
import { HIGH_DIVIDEND_SOURCE_URL } from '../lib/highDividend';
import { numericSx } from '../lib/numericSx';
import { stickyCellSx } from '../lib/stickyColumn';

/**
 * 관리자: 고배당기업 등록 (GET·POST·DELETE /admin/high-dividend-companies).
 * 고배당기업 여부를 주는 API가 없어 종목 + 배당 지급 연도를 직접 등록한다. 화면에는 종목명·심볼만 보여 준다 (securityId는 키 전용)
 */
export function AdminHighDividendPage() {
  const { data, isLoading, error, refetch, isFetching } = useHighDividendCompanies();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deleting, setDeleting] = useState<HighDividendCompanyItem | null>(null);

  return (
    <>
      <PageHeader
        title="고배당기업"
        subtitle={
          <>
            세금 적립의 분리과세 비교에 쓰는 종목 · 대상 확인:{' '}
            <Link href={HIGH_DIVIDEND_SOURCE_URL} target="_blank" rel="noopener noreferrer">
              KIND 기업 밸류업 정보 → 고배당기업
            </Link>
          </>
        }
        action={
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<Refresh />} onClick={() => refetch()} disabled={isFetching}>
              새로고침
            </Button>
            <Button variant="contained" startIcon={<Add />} onClick={() => setRegisterOpen(true)}>
              종목 등록
            </Button>
          </Stack>
        }
      />

      {isLoading ? (
        <TableCardSkeleton label="고배당기업" />
      ) : error ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <Card>
          <EmptyState title="등록한 고배당기업이 없습니다." description="‘종목 등록’으로 추가하세요." />
        </Card>
      ) : (
        <Card sx={{ opacity: isFetching ? 0.6 : 1, transition: 'opacity .2s' }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
                  <TableCell>지급 연도</TableCell>
                  <TableCell>메모</TableCell>
                  <TableCell>수정 시각</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map((item) => (
                  <TableRow key={`${item.securityId}-${item.year}`} hover>
                    <TableCell sx={stickyCellSx()}>
                      <SecurityLabel name={item.name ?? '-'} symbol={item.symbol} />
                    </TableCell>
                    <TableCell sx={numericSx}>{item.year}년</TableCell>
                    <TableCell sx={{ minWidth: 160, maxWidth: 320, overflowWrap: 'anywhere' }}>{item.memo ?? '-'}</TableCell>
                    <TableCell sx={numericSx}>{formatDateTime(item.updatedAt)}</TableCell>
                    <TableCell align="right">
                      <Tooltip title="삭제">
                        <IconButton
                          size="small"
                          aria-label={`${item.name ?? '종목'} ${item.year}년 삭제`}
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

      <RegisterHighDividendDialog open={registerOpen} onClose={() => setRegisterOpen(false)} />
      <DeleteHighDividendDialog item={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function DeleteHighDividendDialog({ item, onClose }: { item: HighDividendCompanyItem | null; onClose: () => void }) {
  const remove = useDeleteHighDividendCompany();

  return (
    <ConfirmDeleteDialog
      target={item}
      title="고배당기업 삭제"
      description="삭제하면 이 종목의 그 해 배당을 분리과세 비교에서 뺍니다."
      details={(t) => (
        <>
          <KeyValue label="종목" value={t.name ?? '-'} />
          <KeyValue label="지급 연도" value={`${t.year}년`} />
          {t.memo && <KeyValue label="메모" value={t.memo} />}
        </>
      )}
      mutation={remove}
      run={(t, options) => remove.mutate({ securityId: t.securityId, year: t.year }, options)}
      successMessage={(t) => `${t.name ?? '종목'}의 ${t.year}년 고배당기업 등록을 삭제했습니다.`}
      onClose={onClose}
    />
  );
}
