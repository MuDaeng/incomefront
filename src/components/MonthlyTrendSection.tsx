import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Collapse,
  IconButton,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { LineChart } from '@mui/x-charts/LineChart';
import dayjs from 'dayjs';
import { Fragment, useState } from 'react';
import { useMonthlyBalance } from '../api/queries';
import type { MonthlyBalanceMonth } from '../api/types';
import { CHART_COLORS } from '../lib/chart';
import { formatDate, formatKrw, formatKrwCompact, formatQuantity, formatSignedKrw, toNumber } from '../lib/format';
import { MAX_MONTHS, monthsForDateRange, trimLeadingEmptyMonths } from '../lib/months';
import { securityDetailPath } from '../lib/account';
import { CHECKBOX_COLUMN_WIDTH, stickyCellSx, stickyCheckboxCellSx } from '../lib/stickyColumn';
import { EmptyState, ErrorAlert, ProfitText } from './common';
import { RowsSkeleton, SkeletonArea } from './skeletons';
import { SecurityLabel } from './SecurityLabel';

const PURCHASE_COLOR = '#9A9A9A';
const EVALUATION_COLOR = CHART_COLORS[2];
const PRINCIPAL_COLOR = CHART_COLORS[0];

const shortMonth = (month: string) => dayjs(`${month}-01`).format('YY.MM');
const dotMonth = (month: string) => dayjs(`${month}-01`).format('YYYY.MM');

/** 실제 차트와 스켈레톤이 같이 쓰는 높이 */
const CHART_HEIGHT = 320;

/**
 * 월별 추이 (GET /balance/monthly). 기간 수익률의 날짜 범위('YYYY-MM-DD')를 받아
 * 년월로 바꿔 조회한다 (이번 달·최대 120개월로 줄임). from이 없으면(전체) 최근 120개월을 조회하고,
 * 첫 매수 전의 빈 달은 잘라서 보여 준다.
 */
export function MonthlyTrendSection({
  from,
  to,
  accountId,
}: {
  /** 없으면 처음부터 (최근 120개월) */
  from?: string;
  to: string;
  /** 계좌 필터 (없으면 전체 계좌) */
  accountId?: number;
}) {
  const range = monthsForDateRange(from, to, dayjs().format('YYYY-MM-DD'));
  const { data, isLoading, error, refetch } = useMonthlyBalance(
    range?.from ?? '',
    range?.to ?? '',
    !!range,
    accountId,
  );

  const months = data ? trimLeadingEmptyMonths(data.months) : [];
  // 앞쪽 빈 달을 잘랐으면 실제로 보이는 첫 달부터 표시 (그때는 120개월 제한에 걸린 것도 아님)
  const trimmed = !!data && months.length > 0 && months.length < data.months.length;

  const subheader = range
    ? [
        `${dotMonth(trimmed ? months[0].month : range.from)} ~ ${dotMonth(range.to)}`,
        range.cappedToCurrentMonth && '(이번 달까지)',
        range.cappedToMaxMonths && !trimmed && `(최근 ${MAX_MONTHS}개월)`,
      ]
        .filter(Boolean)
        .join(' ')
    : undefined;

  return (
    <Card sx={{ mt: 2 }}>
      <CardHeader title="월별 추이" subheader={subheader} slotProps={{ title: { variant: 'h6' } }} />
      {!range ? (
        <EmptyState title="선택한 기간에 조회할 달이 없습니다." />
      ) : isLoading ? (
        <CardContent sx={{ pt: 0 }}>
          <SkeletonArea label="월별 추이">
            <Skeleton variant="rounded" height={CHART_HEIGHT} sx={{ mb: 2 }} />
            <RowsSkeleton />
          </SkeletonArea>
        </CardContent>
      ) : error ? (
        <CardContent>
          <ErrorAlert error={error} onRetry={() => refetch()} />
        </CardContent>
      ) : months.length === 0 ? (
        <EmptyState title="이 기간에 보유했던 종목이 없어요" />
      ) : (
        <>
          <CardContent sx={{ pt: 0 }}>
            <TrendChart months={months} />
          </CardContent>
          <MonthTable months={months} accountId={accountId} />
        </>
      )}
    </Card>
  );
}

function TrendChart({ months }: { months: MonthlyBalanceMonth[] }) {
  const series = (key: 'purchaseAmount' | 'evaluationAmount' | 'principalAmount') =>
    months.map((m) => toNumber(m.total[key]));
  const showMark = months.length <= 24;
  const krw = (v: number | null) => (v === null ? '-' : formatKrw(v));

  return (
    <LineChart
      height={CHART_HEIGHT}
      grid={{ horizontal: true }}
      margin={{ left: 8, right: 8 }}
      xAxis={[{ scaleType: 'point', data: months.map((m) => m.month), valueFormatter: shortMonth }]}
      yAxis={[{ width: 64, valueFormatter: (v: number) => formatKrwCompact(v) }]}
      // 선 아래를 채우지 않는다 (채우면 다른 선이 가려짐)
      series={[
        { id: 'evaluation', label: '평가금액', data: series('evaluationAmount'), color: EVALUATION_COLOR, showMark, valueFormatter: krw },
        { id: 'principal', label: '실제 원금', data: series('principalAmount'), color: PRINCIPAL_COLOR, showMark: false, valueFormatter: krw },
        { id: 'purchase', label: '원금', data: series('purchaseAmount'), color: PURCHASE_COLOR, showMark: false, valueFormatter: krw },
      ]}
      sx={{
        '& path[data-series="evaluation"]': { strokeWidth: 2.5 },
        '& path[data-series="purchase"]': { strokeDasharray: '4 4', strokeWidth: 1.5 },
      }}
    />
  );
}

function MonthTable({
  months,
  accountId,
}: {
  months: MonthlyBalanceMonth[];
  accountId?: number;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // 최근 달이 위로
  const rows = [...months].reverse();
  // 백엔드 배포 전 응답에는 매매손익이 없다
  const hasRealized = months.some((m) => m.total.realizedProfit !== undefined);

  return (
    <TableContainer>
      {hasRealized && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ px: 2, pb: 1, wordBreak: 'keep-all' }}>
          실제 원금 = 원금 − 누적 매매손익 − 세후 누적배당금 (판 돈과 배당을 다시 투자했다고 봄)
        </Typography>
      )}
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox" sx={stickyCheckboxCellSx({ header: true })} />
            <TableCell sx={stickyCellSx({ header: true, left: CHECKBOX_COLUMN_WIDTH })}>년월</TableCell>
            <TableCell align="right">원금</TableCell>
            <TableCell align="right">실제 원금</TableCell>
            <TableCell align="right">평가금액</TableCell>
            <TableCell align="right">누적배당금</TableCell>
            {hasRealized && <TableCell align="right">누적 매매손익</TableCell>}
            <TableCell align="right">수익금</TableCell>
            <TableCell align="right">수익률</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((m) => {
            const isOpen = open === m.month;
            return (
              <Fragment key={m.month}>
                <TableRow
                  hover
                  onClick={() => setOpen(isOpen ? null : m.month)}
                  sx={{ cursor: 'pointer', '& > td': { borderBottom: isOpen ? 'unset' : undefined } }}
                >
                  <TableCell padding="checkbox" sx={stickyCheckboxCellSx()}>
                    <IconButton size="small" aria-label={isOpen ? '접기' : '종목별 보기'}>
                      {isOpen ? <KeyboardArrowUp fontSize="small" /> : <KeyboardArrowDown fontSize="small" />}
                    </IconButton>
                  </TableCell>
                  <TableCell sx={stickyCellSx({ left: CHECKBOX_COLUMN_WIDTH })}>
                    <Tooltip title={`${formatDate(m.date)} 기준`}>
                      <span>{dayjs(`${m.month}-01`).format('YYYY년 M월')}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell align="right">{formatKrw(m.total.purchaseAmount)}</TableCell>
                  <TableCell align="right">{formatKrw(m.total.principalAmount)}</TableCell>
                  <TableCell align="right">{formatKrw(m.total.evaluationAmount)}</TableCell>
                  <TableCell align="right">{formatKrw(m.total.dividendAmount)}</TableCell>
                  {hasRealized && (
                    <TableCell align="right">
                      <ProfitText value={m.total.realizedProfit}>{formatSignedKrw(m.total.realizedProfit)}</ProfitText>
                    </TableCell>
                  )}
                  <TableCell align="right">
                    <ProfitText value={m.total.profit}>{formatSignedKrw(m.total.profit)}</ProfitText>
                  </TableCell>
                  <TableCell align="right">
                    <ProfitText value={m.total.returnRate} />
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={hasRealized ? 9 : 8} sx={{ py: 0, ...(isOpen ? {} : { borderBottom: 'none' }) }}>
                    <Collapse in={isOpen} timeout="auto" unmountOnExit>
                      <Box sx={{ py: 1.5 }}>
                        <ItemTable month={m} accountId={accountId} hasRealized={hasRealized} />
                      </Box>
                    </Collapse>
                  </TableCell>
                </TableRow>
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function ItemTable({
  month,
  accountId,
  hasRealized,
}: {
  month: MonthlyBalanceMonth;
  accountId?: number;
  hasRealized: boolean;
}) {
  if (month.items.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ px: 1 }}>
        이 달에 보유했거나 배당을 받은 종목이 없습니다.
      </Typography>
    );
  }
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
          <TableCell align="right">수량</TableCell>
          <TableCell align="right">원금</TableCell>
          <TableCell align="right">평가금액</TableCell>
          <TableCell align="right">누적배당금</TableCell>
          {hasRealized && <TableCell align="right">누적 매매손익</TableCell>}
          <TableCell align="right">수익금</TableCell>
          <TableCell align="right">수익률</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {month.items.map((i) => (
          <TableRow key={i.securityId}>
            <TableCell sx={stickyCellSx()}>
              <SecurityLabel
                name={i.name}
                currency={i.currency}
                to={securityDetailPath(i.securityId, accountId)}
                desktopMaxWidth={240}
              />
            </TableCell>
            <TableCell align="right">
              {toNumber(i.quantity) > 0 ? `${formatQuantity(i.quantity)}주` : '매도'}
            </TableCell>
            <TableCell align="right">{formatKrw(i.purchaseAmount)}</TableCell>
            <TableCell align="right">{formatKrw(i.evaluationAmount)}</TableCell>
            <TableCell align="right">{formatKrw(i.dividendAmount)}</TableCell>
            {hasRealized && (
              <TableCell align="right">
                <ProfitText value={i.realizedProfit}>{formatSignedKrw(i.realizedProfit)}</ProfitText>
              </TableCell>
            )}
            <TableCell align="right">
              <ProfitText value={i.profit}>{formatSignedKrw(i.profit)}</ProfitText>
            </TableCell>
            <TableCell align="right">
              <ProfitText value={i.returnRate} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
