import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTaxReserve } from '../api/queries';
import type { TaxReserveFinancialIncome, TaxReservePeriod, TaxReserveResult } from '../api/types';
import {
  cashFlowRows,
  evidenceRows,
  expenseKindLabel,
  expenseKindTotals,
  financialIncomeShare,
  periodLabel,
  taxYearOptions,
} from '../lib/taxReserve';
import { formatKrw, formatPercent, toNumber } from '../lib/format';
import { EmptyState, ErrorAlert, KeyValue, Loading } from './common';

const numericSx = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const;

/** 계약 구간 하나의 월 현금흐름: 월 입금액 − 적립 − 지출 = 월 남는 돈(투자 가능액) */
function PeriodCard({ period, result }: { period: TaxReservePeriod; result: TaxReserveResult }) {
  const remaining = toNumber(period.monthlyRemaining);
  const remainingSx = { color: remaining < 0 ? 'error.main' : undefined };
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {periodLabel(period)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          월 계약금 {formatKrw(period.monthlyAmount)}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          월 남는 돈 (투자 가능액)
        </Typography>
        <Typography variant="h5" sx={{ ...remainingSx, fontVariantNumeric: 'tabular-nums', wordBreak: 'keep-all' }}>
          {formatKrw(period.monthlyRemaining)}
        </Typography>
        <Stack spacing={0.5} sx={{ mt: 1.5, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
          {cashFlowRows(period, result).map((row) => (
            <KeyValue
              key={row.key}
              label={row.sign === '+' ? row.label : `− ${row.label}`}
              value={formatKrw(row.amount)}
            />
          ))}
          <KeyValue
            label="= 월 남는 돈"
            value={
              <Box component="span" sx={{ fontWeight: 700, ...remainingSx }}>
                {formatKrw(period.monthlyRemaining)}
              </Box>
            }
          />
        </Stack>
      </CardContent>
    </Card>
  );
}

/** 구간별 월 현금흐름 카드와 (공통) 지출 종류별 합계 */
function CashFlow({ result }: { result: TaxReserveResult }) {
  const totals = expenseKindTotals(result);
  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        {result.periods.map((period) => (
          <Grid key={period.start} size={{ xs: 12, md: 6 }}>
            <PeriodCard period={period} result={result} />
          </Grid>
        ))}
      </Grid>
      {totals.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
              지출 종류별 합계
            </Typography>
            {totals.map((t) => (
              <KeyValue key={t.kind} label={expenseKindLabel(t.kind)} value={formatKrw(t.amount)} />
            ))}
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}

/** 계산 근거 표: 수입에서 월 적립액까지 */
function Evidence({ result, excludePenalty }: { result: TaxReserveResult; excludePenalty: boolean }) {
  return (
    <Card>
      <CardContent sx={{ pb: 0 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          계산 근거
        </Typography>
      </CardContent>
      <TableContainer>
        <Table size="small" aria-label="계산 근거">
          <TableHead>
            <TableRow>
              <TableCell>항목</TableCell>
              <TableCell align="right">금액</TableCell>
              <TableCell>비고</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {evidenceRows(result, excludePenalty).map((row) => (
              <TableRow key={row.key}>
                <TableCell sx={{ pl: row.level === 1 ? 4 : 2, fontWeight: row.emphasis ? 700 : undefined }}>
                  {row.label}
                </TableCell>
                <TableCell align="right" sx={{ ...numericSx, fontWeight: row.emphasis ? 700 : undefined }}>
                  {row.value}
                </TableCell>
                <TableCell sx={{ color: 'text.secondary' }}>{row.note}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}

/** 그해 과세 배당이 금융소득 종합과세 기준(2,000만 원)에 얼마나 다가갔는지 */
function FinancialIncomeCard({ financial, year }: { financial: TaxReserveFinancialIncome; year: number }) {
  const { percent, barPercent } = financialIncomeShare(financial);
  return (
    <Card>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 2 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {year}년 금융소득 (과세 배당, 세전)
          </Typography>
          <Chip size="small" label={`기준 ${formatKrw(financial.threshold)} 대비 ${formatPercent(percent)}`} />
        </Stack>
        <Typography variant="h5" sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}>
          {formatKrw(financial.krwAmount)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          지급 예정 배당 포함, 일반 계좌의 과세 배당만 합산합니다.
        </Typography>
        <LinearProgress
          variant="determinate"
          value={barPercent}
          color={financial.exceeds ? 'warning' : 'primary'}
          sx={{ mt: 1.5, height: 8, borderRadius: 4 }}
          aria-label="금융소득 기준 대비"
        />
        {financial.exceeds && (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            금융소득이 2,000만 원을 넘어 사업소득과 합산 과세되어 세금이 늘 수 있습니다(이 계산에는 반영되지 않음)
          </Alert>
        )}
        {financial.missingExchangeRate && (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            환율이 없는 배당이 있어 합계가 작게 나올 수 있습니다.
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

/** 선택한 연도의 계산 결과: 월 현금흐름, 계산 근거, 금융소득 */
export function TaxReserveResultSection({
  year,
  currentYear,
  onYearChange,
}: {
  year: number;
  currentYear: number;
  onYearChange: (year: number) => void;
}) {
  const { data, isLoading, error, refetch } = useTaxReserve(year);

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
        <Typography variant="h6" component="h2">
          결과
        </Typography>
        <TextField
          select
          size="small"
          label="연도"
          value={year}
          onChange={(e) => onYearChange(Number(e.target.value))}
          sx={{ width: 120 }}
        >
          {taxYearOptions(year, currentYear).map((y) => (
            <MenuItem key={y} value={y}>
              {y}년
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {isLoading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : (
        <>
          {data.result ? (
            <>
              <CashFlow result={data.result} />
              <Evidence result={data.result} excludePenalty={data.setting?.excludeNoBookkeepingPenalty ?? false} />
            </>
          ) : (
            <Card>
              <EmptyState title="설정을 저장하거나 계약 기간이 이 연도와 겹치는지 확인하세요" />
            </Card>
          )}
          <FinancialIncomeCard financial={data.financialIncome} year={data.year} />
        </>
      )}
    </Stack>
  );
}
