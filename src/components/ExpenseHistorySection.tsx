import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useExpenseSummary, useExpenseTransactions, useUpdateExpenseTransactionKind } from '../api/queries';
import type { ExpenseSummaryResponse, ExpenseTransaction } from '../api/types';
import { EXPENSE_KIND_COLORS } from '../lib/chart';
import { expenseCategoryLabel } from '../lib/expenseImport';
import {
  formatDisplayedRows,
  formatKrw,
  formatKrwCompact,
  formatMonth,
  formatOccurredAt,
  toNumber,
  truncateDecimals,
} from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { EXPENSE_KINDS, taxYearOptions } from '../lib/taxReserve';
import { EmptyState, ErrorAlert } from './common';
import { BarChartSkeleton, RowsSkeleton, SkeletonArea } from './skeletons';
import { DeleteExpenseTransactionDialog } from './DeleteExpenseTransactionDialog';
import { ExpenseKindSelect } from './ExpenseKindSelect';
import { useNotify } from './Notifier';

const ROWS_PER_PAGE = 50;
/** 실제 차트와 스켈레톤이 같이 쓰는 높이 */
const CHART_HEIGHT = 320;

/**
 * 저장된 지출 내역: 연도를 고르면 월별·종류별 합계(막대 차트와 표)를 보이고, 월을 고르면 그달 거래 목록을 보인다.
 * 거래 목록에서 종류를 바꾸거나 거래를 삭제하면 저장해 월 합계와 세금 적립 채우기에도 반영된다
 */
export function ExpenseHistorySection() {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState<string | null>(null);
  const { data, error, refetch, isLoading } = useExpenseSummary(year);

  const changeYear = (next: number) => {
    setYear(next);
    setMonth(null);
  };

  return (
    <Card>
      <CardHeader
        title="저장된 내역"
        slotProps={{ title: { variant: 'h6', component: 'h2' } }}
        action={
          <TextField
            select
            size="small"
            label="연도"
            value={year}
            onChange={(e) => changeYear(Number(e.target.value))}
            sx={{ width: 120 }}
          >
            {taxYearOptions(year, currentYear).map((y) => (
              <MenuItem key={y} value={y}>
                {y}년
              </MenuItem>
            ))}
          </TextField>
        }
      />
      {isLoading ? (
        <CardContent sx={{ pt: 0 }}>
          <SkeletonArea label="저장된 내역">
            <Box sx={{ mb: 2 }}>
              <BarChartSkeleton height={CHART_HEIGHT} />
            </Box>
            <RowsSkeleton />
          </SkeletonArea>
        </CardContent>
      ) : error ? (
        <CardContent>
          <ErrorAlert error={error} onRetry={() => refetch()} />
        </CardContent>
      ) : !data || data.monthCount === 0 ? (
        <EmptyState
          title={`${year}년에 저장된 지출 거래가 없어요`}
          description="위에서 뱅크샐러드 엑셀 파일을 올리면 월별 고정비·생활비를 볼 수 있습니다."
        />
      ) : (
        <>
          <CardContent sx={{ pt: 0 }}>
            <SummaryChart data={data} />
          </CardContent>
          <MonthTable data={data} month={month} onSelect={setMonth} />
          {month && <MonthTransactions key={month} year={year} month={month} />}
        </>
      )}
    </Card>
  );
}

function SummaryChart({ data }: { data: ExpenseSummaryResponse }) {
  // 한 번도 쓰지 않은 종류는 범례에서 뺀다
  const kinds = EXPENSE_KINDS.filter((k) => data.months.some((m) => toNumber(m.byKind[k.value]) !== 0));
  return (
    <BarChart
      height={CHART_HEIGHT}
      grid={{ horizontal: true }}
      xAxis={[
        {
          scaleType: 'band',
          data: data.months.map((m) => m.month),
          valueFormatter: (m: string, ctx) => (ctx.location === 'tick' ? `${Number(m.slice(5))}월` : formatMonth(m)),
        },
      ]}
      yAxis={[{ width: 56, valueFormatter: (v: number) => formatKrwCompact(v) }]}
      series={kinds.map((k) => ({
        data: data.months.map((m) => toNumber(m.byKind[k.value])),
        label: k.label,
        stack: 'total',
        color: EXPENSE_KIND_COLORS[k.value],
        valueFormatter: (v: number | null) => formatKrw(v),
      }))}
      borderRadius={4}
    />
  );
}

const totalSx = { ...numericSx, fontWeight: 700 } as const;

function MonthTable({
  data,
  month,
  onSelect,
}: {
  data: ExpenseSummaryResponse;
  month: string | null;
  onSelect: (month: string) => void;
}) {
  const sum = (pick: (m: ExpenseSummaryResponse['months'][number]) => string) =>
    data.months.reduce((acc, m) => acc + toNumber(pick(m)), 0);
  // 세금 적립 채우기와 같은 계산: 합계 ÷ 거래가 있는 달 수, 원 단위 버림
  const average = (total: number) => truncateDecimals(total / data.monthCount, 0);
  const grandTotal = sum((m) => m.total);

  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1 }}>
        월을 누르면 그달 거래를 볼 수 있습니다.
      </Typography>
      <TableContainer>
        <Table size="small" aria-label="월별 지출 합계">
          <TableHead>
            <TableRow>
              <TableCell>월</TableCell>
              <TableCell align="right">합계</TableCell>
              {EXPENSE_KINDS.map((k) => (
                <TableCell key={k.value} align="right">
                  {k.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {data.months.map((m) => (
              <TableRow key={m.month} hover selected={m.month === month}>
                <TableCell>
                  <Button
                    size="small"
                    color={m.month === month ? 'primary' : 'inherit'}
                    aria-pressed={m.month === month}
                    onClick={() => onSelect(m.month)}
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    {formatMonth(m.month)}
                  </Button>
                </TableCell>
                <TableCell align="right" sx={totalSx}>
                  {formatKrw(m.total)}
                </TableCell>
                {EXPENSE_KINDS.map((k) => (
                  <TableCell key={k.value} align="right" sx={numericSx}>
                    {formatKrw(m.byKind[k.value])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>합계</TableCell>
              <TableCell align="right" sx={totalSx}>
                {formatKrw(grandTotal)}
              </TableCell>
              {EXPENSE_KINDS.map((k) => (
                <TableCell key={k.value} align="right" sx={totalSx}>
                  {formatKrw(sum((m) => m.byKind[k.value]))}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>월평균 ({data.monthCount}개월)</TableCell>
              <TableCell align="right" sx={totalSx}>
                {formatKrw(average(grandTotal))}
              </TableCell>
              {EXPENSE_KINDS.map((k) => (
                <TableCell key={k.value} align="right" sx={totalSx}>
                  {formatKrw(average(sum((m) => m.byKind[k.value])))}
                </TableCell>
              ))}
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}

/** 고른 달의 거래 목록. 종류를 바꾸면 PATCH로 저장하고, 삭제 아이콘은 확인 대화상자를 거쳐 지운다 (달을 바꾸면 key로 새로 그려 첫 페이지부터) */
function MonthTransactions({ year, month }: { year: number; month: string }) {
  const notify = useNotify();
  const { data, error, refetch, isLoading } = useExpenseTransactions(year, Number(month.slice(5)));
  const update = useUpdateExpenseTransactionKind();
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<ExpenseTransaction | null>(null);
  // 마지막 쪽의 거래를 모두 지우면 남은 마지막 쪽으로 돌아온다
  const lastPage = Math.max(0, Math.ceil((data?.length ?? 0) / ROWS_PER_PAGE) - 1);
  const currentPage = Math.min(page, lastPage);

  return (
    <Box sx={{ mt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, px: 2, pt: 2 }}>
        {formatMonth(month)} 거래{data ? ` ${data.length}건` : ''}
      </Typography>
      {isLoading ? (
        <Box sx={{ p: 2 }}>
          <SkeletonArea label="거래">
            <RowsSkeleton />
          </SkeletonArea>
        </Box>
      ) : error ? (
        <Stack sx={{ p: 2 }}>
          <ErrorAlert error={error} onRetry={() => refetch()} />
        </Stack>
      ) : !data || data.length === 0 ? (
        <EmptyState title="이 달에 저장된 거래가 없어요" />
      ) : (
        <>
          <TableContainer sx={{ maxHeight: 520 }}>
            <Table size="small" stickyHeader aria-label={`${formatMonth(month)} 거래`}>
              <TableHead>
                <TableRow>
                  <TableCell>날짜·시간</TableCell>
                  <TableCell>내용</TableCell>
                  <TableCell>분류</TableCell>
                  <TableCell>결제수단</TableCell>
                  <TableCell align="right">금액</TableCell>
                  <TableCell>종류</TableCell>
                  <TableCell align="right">삭제</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.slice(currentPage * ROWS_PER_PAGE, (currentPage + 1) * ROWS_PER_PAGE).map((t) => {
                  const saving =
                    update.isPending &&
                    update.variables?.occurredAt === t.occurredAt &&
                    update.variables.sequence === t.sequence;
                  return (
                    <TableRow key={`${t.occurredAt}#${t.sequence}`} hover>
                      <TableCell sx={numericSx}>{formatOccurredAt(t.occurredAt)}</TableCell>
                      <TableCell>{t.content || '-'}</TableCell>
                      <TableCell>{expenseCategoryLabel(t)}</TableCell>
                      <TableCell>{t.paymentMethod || '-'}</TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {formatKrw(t.amount)}
                      </TableCell>
                      <TableCell>
                        <ExpenseKindSelect
                          value={saving && update.variables ? update.variables.kind : t.kind}
                          onChange={(kind) =>
                            update.mutate(
                              { occurredAt: t.occurredAt, sequence: t.sequence, kind },
                              { onError: (e) => notify(`종류를 바꾸지 못했습니다.\n${e.message}`, 'error') },
                            )
                          }
                          label={`${formatOccurredAt(t.occurredAt)} ${t.content || t.category} 종류`}
                          disabled={saving}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="거래 삭제">
                          <IconButton
                            size="small"
                            aria-label={`${formatOccurredAt(t.occurredAt)} ${t.content || t.category} 거래 삭제`}
                            onClick={() => setDeleting(t)}
                          >
                            <DeleteOutline fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={data.length}
            page={currentPage}
            onPageChange={(_, next) => setPage(next)}
            rowsPerPage={ROWS_PER_PAGE}
            rowsPerPageOptions={[ROWS_PER_PAGE]}
            labelDisplayedRows={formatDisplayedRows}
          />
        </>
      )}
      <DeleteExpenseTransactionDialog transaction={deleting} onClose={() => setDeleting(null)} />
    </Box>
  );
}
