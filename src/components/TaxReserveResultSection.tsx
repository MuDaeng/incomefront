import {
  Box,
  Card,
  CardContent,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid';
import type { TaxReservePeriod, TaxReserveResponse, TaxReserveResult } from '../api/types';
import {
  cashFlowRows,
  decemberDepositOf,
  evidenceRows,
  expenseKindLabel,
  expenseKindTotals,
  periodLabel,
  ruleYearNotes,
} from '../lib/taxReserve';
import { formatKrw, toNumber } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { EmptyState, KeyValue } from './common';
import { TaxReserveFinancialIncomeCard } from './TaxReserveFinancialIncomeCard';

/** 계약 구간 하나의 월 현금흐름: 월 입금액 − 적립 − 지출 = 월 남는 돈(투자 가능액) */
function PeriodCard({ period, result }: { period: TaxReservePeriod; result: TaxReserveResult }) {
  const remaining = toNumber(period.monthlyRemaining);
  const remainingSx = { color: remaining < 0 ? 'error.main' : undefined };
  const decemberDeposit = decemberDepositOf(period, result);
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
        {decemberDeposit !== null && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, wordBreak: 'keep-all' }}>
            12월분은 다음 해 1월에 {formatKrw(decemberDeposit)} 입금
          </Typography>
        )}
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

/** 선택한 연도 응답(data)의 계산 결과: 월 현금흐름, 계산 근거, 금융소득 */
export function TaxReserveResultSection({ data }: { data: TaxReserveResponse }) {
  return (
    <Stack spacing={2}>
      <Typography variant="h6" component="h2">
        결과
      </Typography>
      {data.result ? (
        <>
          {ruleYearNotes(data.result, data.year).map((note) => (
            <Typography key={note} variant="body2" color="text.secondary">
              {note}
            </Typography>
          ))}
          <CashFlow result={data.result} />
          <Evidence result={data.result} excludePenalty={data.setting?.excludeNoBookkeepingPenalty ?? false} />
        </>
      ) : (
        <Card>
          <EmptyState title="설정을 저장하거나 계약 기간이 이 연도와 겹치는지 확인하세요" />
        </Card>
      )}
      <TaxReserveFinancialIncomeCard data={data} />
    </Stack>
  );
}
