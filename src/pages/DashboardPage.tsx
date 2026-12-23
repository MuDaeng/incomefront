import Add from '@mui/icons-material/Add';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Grid,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useDrawingArea } from '@mui/x-charts/hooks';
import { PieChart } from '@mui/x-charts/PieChart';
import { type ReactNode, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAccounts, useDividendMetrics, useIntegratedBalance, usePeriodReturn } from '../api/queries';
import type { Account, BalanceItem, TotalReturnSummary } from '../api/types';
import { AccountSelect } from '../components/AccountSelect';
import { PRESETS } from '../components/DateRangeBar';
import {
  EmptyState,
  ErrorAlert,
  KeyValue,
  PageHeader,
  ProfitText,
  StatCard,
} from '../components/common';
import { useLayout } from '../components/Layout';
import { AccountAmountChips } from '../components/SecurityCompanySelect';
import { SecurityLabel } from '../components/SecurityLabel';
import { SortableHeaderCell } from '../components/SortableHeaderCell';
import {
  formatDate,
  formatExchangeRate,
  formatKrw,
  formatPercent,
  formatPrice,
  formatQuantity,
  formatSignedKrw,
  formatSignedUsd,
  formatUsd,
  toNumber,
} from '../lib/format';
import { CHART_COLORS, KRW_COLOR, USD_COLOR } from '../lib/chart';
import { accountLabel, securityDetailPath } from '../lib/account';
import { useAccountParam } from '../lib/useAccountParam';
import { monthlyAverage } from '../lib/dividendMetrics';
import { principalAllocation } from '../lib/principalAllocation';
import { DEFAULT_HOLDINGS_SORT, HOLDINGS_SORT_VALUES, type HoldingsSortKey } from '../lib/holdingsSort';
import { applySort, type SortState } from '../lib/tableSort';
import { stickyCellSx } from '../lib/stickyColumn';
import { useTableSort } from '../lib/useTableSort';

type Filter = 'ALL' | 'KRW' | 'USD';

/** 요약 카드 폭: 실제 카드와 스켈레톤이 같이 써서 불러온 뒤에도 자리가 그대로다 */
const TOTAL_CARD_SIZE = { xs: 12, sm: 6, md: 12, xl: 6 };
const SUMMARY_CARD_SIZE = { xs: 12, sm: 6, md: 4, xl: 2 };

export function DashboardPage() {
  const { openRegister } = useLayout();
  // 계좌 필터는 URL 쿼리(?accountId=)에 둔다: 새로고침·뒤로 가기에도 유지
  const [accountId, setAccountId] = useAccountParam();
  const { data, isLoading, error, refetch } = useIntegratedBalance(accountId);
  // 배당 지표는 잔고와 따로 불러온다 (배당 원천 갱신 때문에 느릴 수 있어 잔고 화면을 막지 않는다)
  const { data: dividendMetrics, isLoading: isMetricsLoading } = useDividendMetrics(accountId);
  const { data: accounts } = useAccounts();
  const selectedAccount = accounts?.find((a) => a.id === accountId);
  const [filter, setFilter] = useState<Filter>('ALL');

  // 정렬은 전체/국내/미국 필터를 바꿔도 유지한다
  const { sort, onSort } = useTableSort<HoldingsSortKey>(DEFAULT_HOLDINGS_SORT);

  const items = useMemo(
    () =>
      applySort(
        (data?.items ?? []).filter((i) => filter === 'ALL' || i.currency === filter),
        sort,
        HOLDINGS_SORT_VALUES,
      ),
    [data, filter, sort],
  );

  const registerButton = (
    <Button variant="contained" startIcon={<Add />} onClick={() => openRegister(undefined, accountId)}>
      매수 등록
    </Button>
  );
  const headerAction = (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <AccountSelect
        allowAll
        size="small"
        width={210}
        value={accountId ?? null}
        onChange={setAccountId}
        accounts={accounts}
      />
      {registerButton}
    </Stack>
  );

  // 제목·계좌 선택·매수 등록은 불러오는 동안에도 그대로 두고 아래 내용만 스켈레톤으로 채운다
  if (isLoading) {
    return (
      <>
        <PageHeader
          title="통합잔고"
          subtitle={<Skeleton sx={{ width: 280, maxWidth: '100%' }} />}
          action={headerAction}
        />
        <DashboardSkeleton />
      </>
    );
  }
  if (error) return <ErrorAlert error={error} onRetry={() => refetch()} />;
  if (!data) return null;

  if (data.items.length === 0) {
    return (
      <>
        <PageHeader title="통합잔고" action={headerAction} />
        <Card>
          {accountId ? (
            <EmptyState
              title={`${selectedAccount ? accountLabel(selectedAccount, accounts) : '이 계좌'}로 보유한 종목이 없어요`}
              description="다른 계좌를 고르거나 전체 계좌로 바꿔 보세요."
            />
          ) : (
            <EmptyState
              title="아직 보유 종목이 없어요"
              description="첫 매수 내역을 등록하면 잔고·배당금·수익률을 계산해 드려요."
              action={registerButton}
            />
          )}
        </Card>
      </>
    );
  }

  const { total, krwTotal, usdTotal } = data;
  const totalProfit = toNumber(total.evaluationAmount) - toNumber(total.purchaseAmount);
  const krwProfit = toNumber(krwTotal.evaluationAmount) - toNumber(krwTotal.purchaseAmount);
  const usdProfit = toNumber(usdTotal.usdEvaluationAmount) - toNumber(usdTotal.usdPurchaseAmount);
  const usdKrwProfit = toNumber(usdTotal.krwEvaluationAmount) - toNumber(usdTotal.krwPurchaseAmount);

  return (
    <>
      <PageHeader
        title="통합잔고"
        subtitle={
          data.exchangeRate
            ? `USD 환율 ${formatExchangeRate(data.exchangeRate)} (${formatDate(data.exchangeRateDate)} 기준) · 최신 종가 기준 평가`
            : '최신 종가 기준 평가'
        }
        action={headerAction}
      />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={TOTAL_CARD_SIZE}>
          <StatCard
            highlight
            label="총 평가금액"
            value={formatKrw(total.evaluationAmount)}
            sub={
              <ProfitText value={totalProfit}>
                {formatSignedKrw(totalProfit)} ({formatRateRaw(total.returnRate)})
              </ProfitText>
            }
            footer={<KeyValue label="총 매입금액" value={formatKrw(total.purchaseAmount)} />}
          />
        </Grid>
        <Grid size={SUMMARY_CARD_SIZE}>
          <StatCard
            label={
              <>
                <ColorDot color={KRW_COLOR} />
                국내 주식
              </>
            }
            value={formatKrw(krwTotal.evaluationAmount)}
            sub={
              <ProfitText value={krwProfit}>
                {formatSignedKrw(krwProfit)} ({formatRateRaw(krwTotal.returnRate)})
              </ProfitText>
            }
            footer={<KeyValue label="매입금액" value={formatKrw(krwTotal.purchaseAmount)} />}
          />
        </Grid>
        <Grid size={SUMMARY_CARD_SIZE}>
          <StatCard
            label={
              <>
                <ColorDot color={USD_COLOR} />
                미국 주식
              </>
            }
            value={formatKrw(usdTotal.krwEvaluationAmount)}
            sub={
              <ProfitText value={usdKrwProfit}>
                {formatSignedKrw(usdKrwProfit)} ({formatRateRaw(usdTotal.returnRate)})
              </ProfitText>
            }
            footer={
              <>
                <KeyValue
                  label="외화 평가 / 손익"
                  value={
                    <>
                      {formatUsd(usdTotal.usdEvaluationAmount)}{' '}
                      <ProfitText value={usdProfit}>{formatSignedUsd(usdProfit)}</ProfitText>
                    </>
                  }
                />
                <KeyValue label="매입금액(원화 환산)" value={formatKrw(usdTotal.krwPurchaseAmount)} />
              </>
            }
          />
        </Grid>
        <Grid size={SUMMARY_CARD_SIZE}>
          <StatCard
            label="예상 연배당 (세전)"
            value={
              isMetricsLoading ? (
                <Skeleton width="70%" sx={{ maxWidth: 220 }} />
              ) : dividendMetrics ? (
                formatKrw(dividendMetrics.total.krwAnnualDividend)
              ) : (
                '-'
              )
            }
            sub={
              isMetricsLoading ? (
                <SubSkeleton />
              ) : (
                dividendMetrics && (
                  <Typography variant="body2" color="text.secondary">
                    월 {formatKrw(monthlyAverage(dividendMetrics.total.krwAnnualDividend))}
                  </Typography>
                )
              )
            }
            footer={
              <>
                <KeyValue
                  label="매입가 대비 (YOC)"
                  value={isMetricsLoading ? <Skeleton width={48} /> : formatPercent(dividendMetrics?.total.yieldOnCost)}
                />
                <KeyValue
                  label="현재 배당률"
                  value={isMetricsLoading ? <Skeleton width={48} /> : formatPercent(dividendMetrics?.total.currentYield)}
                />
              </>
            }
          />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <AllocationCard items={data.items} accountId={accountId} />
        </Grid>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card>
            <CardHeader
              title="보유 종목"
              slotProps={{ title: { variant: 'h6' } }}
              action={
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={filter}
                  onChange={(_, v: Filter | null) => v && setFilter(v)}
                >
                  <ToggleButton value="ALL">전체</ToggleButton>
                  <ToggleButton value="KRW">국내</ToggleButton>
                  <ToggleButton value="USD">미국</ToggleButton>
                </ToggleButtonGroup>
              }
            />
            <HoldingsTable
              items={items}
              sort={sort}
              onSort={onSort}
              accountId={accountId}
              accounts={accounts}
            />
          </Card>
        </Grid>
      </Grid>
    </>
  );
}

/** StatCard의 sub 한 줄 자리 */
function SubSkeleton() {
  return (
    <Typography variant="body2">
      <Skeleton width="50%" sx={{ maxWidth: 160 }} />
    </Typography>
  );
}

/** 요약 카드 자리: footerLines는 그 카드의 footer(KeyValue) 줄 수 */
function StatCardSkeleton({ highlight, footerLines }: { highlight?: boolean; footerLines: number }) {
  return (
    <StatCard
      highlight={highlight}
      label={<Skeleton width="40%" sx={{ maxWidth: 96 }} />}
      value={<Skeleton width="70%" sx={{ maxWidth: 220 }} />}
      sub={<SubSkeleton />}
      footer={Array.from({ length: footerLines }, (_, i) => (
        <KeyValue key={i} label={<Skeleton width={64} />} value={<Skeleton width={72} />} />
      ))}
    />
  );
}

/** 잔고를 처음 불러오는 동안 요약 카드·자산 구성·보유 종목 자리를 채운다 */
function DashboardSkeleton() {
  return (
    <Box role="status" aria-label="통합잔고 불러오는 중">
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={TOTAL_CARD_SIZE}>
          <StatCardSkeleton highlight footerLines={1} />
        </Grid>
        {/* 국내 주식·미국 주식·예상 연배당 */}
        {[1, 2, 2].map((footerLines, i) => (
          <Grid key={i} size={SUMMARY_CARD_SIZE}>
            <StatCardSkeleton footerLines={footerLines} />
          </Grid>
        ))}
      </Grid>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title={<Skeleton width={96} />} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              <AllocationSkeleton rows={6} />
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title={<Skeleton width={96} />} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1.5}>
                {Array.from({ length: 7 }, (_, i) => (
                  <Skeleton key={i} variant="rounded" height={44} />
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}

const formatRateRaw = (v: string) => {
  const n = toNumber(v);
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
};

function HoldingsTable({
  items,
  sort,
  onSort,
  accountId,
  accounts,
}: {
  items: readonly BalanceItem[];
  sort: SortState<HoldingsSortKey>;
  onSort: (key: HoldingsSortKey) => void;
  /** 상세 화면에도 같은 계좌 필터를 넘긴다 */
  accountId?: number;
  /** 계좌 칩 이름에서 같은 증권사·타입 계좌를 구분할 때 쓴다 */
  accounts?: readonly Account[];
}) {
  const navigate = useNavigate();
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <SortableHeaderCell
              label="종목"
              sortKey="name"
              sort={sort}
              onSort={onSort}
              sx={stickyCellSx({ header: true })}
            />
            <SortableHeaderCell label="보유수량" sortKey="amount" sort={sort} onSort={onSort} align="right" />
            {/* 현재가는 원화·달러가 섞여 있어 정렬하지 않는다 */}
            <TableCell align="right">현재가</TableCell>
            <SortableHeaderCell label="매입평균가" sortKey="averagePrice" sort={sort} onSort={onSort} align="right" />
            <SortableHeaderCell label="평가금액" sortKey="evaluation" sort={sort} onSort={onSort} align="right" />
            <SortableHeaderCell label="평가손익" sortKey="profit" sort={sort} onSort={onSort} align="right" />
            <SortableHeaderCell label="수익률" sortKey="returnRate" sort={sort} onSort={onSort} align="right" />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => {
            const isUsd = item.currency === 'USD';
            const krwProfit = toNumber(item.krwEvaluationAmount) - toNumber(item.krwPurchaseAmount);
            const usdProfit = isUsd
              ? toNumber(item.usdEvaluationAmount) - toNumber(item.usdPurchaseAmount)
              : null;
            return (
              <TableRow
                key={item.securityId}
                hover
                onClick={() =>
                  navigate(securityDetailPath(item.securityId, accountId))
                }
                sx={{ cursor: 'pointer', '& td': { py: 1.25 } }}
              >
                <TableCell sx={stickyCellSx()}>
                  <SecurityLabel name={item.name} currency={item.currency} symbol={item.symbol} />
                </TableCell>
                <TableCell align="right">
                  {formatQuantity(item.amount)}
                  <AccountAmountChips
                    accountAmounts={item.accountAmounts}
                    accounts={accounts}
                    formatAmount={formatQuantity}
                    justify="flex-end"
                    hideSingleAmount
                  />
                </TableCell>
                <TableCell align="right">{formatPrice(item.currentPrice, item.currency)}</TableCell>
                <TableCell align="right">
                  {isUsd ? formatUsd(item.usdAveragePrice, 4) : formatKrw(item.krwAveragePrice)}
                  {isUsd && <Secondary>{formatKrw(item.krwAveragePrice)}</Secondary>}
                </TableCell>
                <TableCell align="right">
                  {formatKrw(item.krwEvaluationAmount)}
                  {isUsd && <Secondary>{formatUsd(item.usdEvaluationAmount)}</Secondary>}
                </TableCell>
                <TableCell align="right">
                  <ProfitText value={krwProfit}>{formatSignedKrw(krwProfit)}</ProfitText>
                  {usdProfit !== null && (
                    <Secondary>
                      <ProfitText value={usdProfit} fontWeight={400} variant="caption">
                        {formatSignedUsd(usdProfit)}
                      </ProfitText>
                    </Secondary>
                  )}
                </TableCell>
                <TableCell align="right">
                  <ProfitText value={item.returnRate} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function Secondary({ children }: { children: React.ReactNode }) {
  return (
    <Typography component="div" variant="caption" color="text.secondary">
      {children}
    </Typography>
  );
}

type AllocationBy = 'security' | 'currency' | 'principal';

interface PieSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

/** 지름 8px 색 점: 요약 카드 국내·미국 라벨과 자산 구성 범례 줄에만 쓴다 */
function ColorDot({ color }: { color: string }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{ display: 'inline-block', width: 8, height: 8, mr: 1, borderRadius: '50%', bgcolor: color, verticalAlign: 'middle' }}
    />
  );
}

/** 합계 표시: 위에 작은 라벨, 아래에 금액 (SVG라 theme 색은 CSS 변수로 읽는다). 도넛 가운데와 빈 상태가 같이 쓴다 */
function CenterText({ cx, cy, label, amount }: { cx: number | string; cy: number; label: string; amount: string }) {
  const theme = useTheme();
  const { palette } = theme.vars ?? theme;
  return (
    <g style={{ fontFamily: 'inherit', textAnchor: 'middle' }}>
      <text x={cx} y={cy - 6} fontSize={13} fill={palette.text.secondary}>
        {label}
      </text>
      <text
        x={cx}
        y={cy + 18}
        fontSize={17}
        fontWeight={600}
        fill={palette.text.primary}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {amount}
      </text>
    </g>
  );
}

function DonutCenter({ label, amount }: { label: string; amount: string }) {
  const { left, top, width, height } = useDrawingArea();
  return <CenterText cx={left + width / 2} cy={top + height / 2} label={label} amount={amount} />;
}

/** 도넛·빈 상태·로딩이 같은 높이를 쓴다 (탭을 바꿔도 카드가 출렁이지 않게) */
const DONUT_HEIGHT = 240;
const DONUT_SERIES_ID = 'allocation';

/**
 * 자산 구성 도넛 (얇은 링, 그리는 영역에 꽉 차게). 조각 사이는 작은 틈과 둥근 모서리로 나눈다.
 * 강조는 범례와 같이 쓰려고 밖에서 받는다(조각 id). 툴팁은 금액 + 조각 합계 대비 %
 */
function AllocationDonut({
  data,
  center,
  highlightedId,
  onHighlight,
}: {
  data: PieSlice[];
  /** 가운데 합계 (원금 탭만) */
  center?: { label: string; amount: string };
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
}) {
  const sum = data.reduce((s, d) => s + d.value, 0);
  const index = highlightedId === null ? -1 : data.findIndex((d) => d.id === highlightedId);
  return (
    <PieChart
      height={DONUT_HEIGHT}
      hideLegend
      highlightedItem={index >= 0 ? { seriesId: DONUT_SERIES_ID, dataIndex: index } : null}
      onHighlightChange={(item) =>
        onHighlight(item?.dataIndex === undefined ? null : (data[item.dataIndex]?.id ?? null))
      }
      series={[
        {
          id: DONUT_SERIES_ID,
          data,
          // 반지름은 그리는 영역 기준 비율: 카드 폭이 좁아져도 잘리지 않고 같은 비례로 줄어든다
          innerRadius: '70%',
          outerRadius: '100%',
          paddingAngle: 1.5,
          cornerRadius: 4,
          highlightScope: { highlight: 'item', fade: 'global' },
          valueFormatter: (v) => `${formatKrw(v.value)} (${formatPercent((v.value / sum) * 100, 1)})`,
        },
      ]}
    >
      {center && <DonutCenter label={center.label} amount={center.amount} />}
    </PieChart>
  );
}

/** 도넛과 범례 자리. 링은 도넛처럼 안쪽 70%를 비운다 (지름은 차트 여백 20px씩을 뺀 크기) */
function AllocationSkeleton({ rows }: { rows: number }) {
  const mask = 'radial-gradient(closest-side, transparent 70%, #000 71%)';
  return (
    <>
      <Box sx={{ height: DONUT_HEIGHT, display: 'grid', placeItems: 'center' }}>
        <Skeleton
          variant="circular"
          width={DONUT_HEIGHT - 40}
          height={DONUT_HEIGHT - 40}
          sx={{ mask, WebkitMask: mask }}
        />
      </Box>
      <Legend>
        {Array.from({ length: rows }, (_, i) => (
          <Typography key={i} variant="body2" component="div" sx={{ gridColumn: '1 / -1' }}>
            <Skeleton />
          </Typography>
        ))}
      </Legend>
    </>
  );
}

/** 범례: 라벨 | % | 금액 세 열을 한 grid로 맞춘다 (줄마다 subgrid라 숫자가 같은 열에 선다) */
function Legend({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        mt: 2,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto auto',
        columnGap: 2,
        rowGap: 1.5,
        alignItems: 'baseline',
      }}
    >
      {children}
    </Box>
  );
}

const numberCellSx = { fontVariantNumeric: 'tabular-nums', textAlign: 'right' } as const;

/** 범례 한 줄. color가 있으면 지름 8px 색 점, dimmed면 흐리게 (도넛·범례 hover 강조) */
function LegendRow({
  color,
  label,
  percent,
  amount,
  dimmed,
  onHover,
}: {
  color?: string;
  label: string;
  percent: string | null;
  amount: string;
  dimmed?: boolean;
  onHover?: (hovered: boolean) => void;
}) {
  return (
    <Box
      onMouseEnter={onHover && (() => onHover(true))}
      onMouseLeave={onHover && (() => onHover(false))}
      sx={{
        display: 'grid',
        gridTemplateColumns: 'subgrid',
        gridColumn: '1 / -1',
        alignItems: 'baseline',
        // 도넛 조각이 흐려질 때(x-charts 기본 0.3)와 같은 값
        opacity: dimmed ? 0.3 : 1,
        transition: 'opacity 150ms ease-out',
      }}
    >
      <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
        {color && <ColorDot color={color} />}
        {label}
      </Typography>
      <Typography variant="body2" sx={{ ...numberCellSx, fontWeight: 600 }}>
        {percent}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={numberCellSx}>
        {amount}
      </Typography>
    </Box>
  );
}

function AllocationCard({ items, accountId }: { items: BalanceItem[]; accountId?: number }) {
  const [by, setBy] = useState<AllocationBy>('security');
  const isPrincipal = by === 'principal';
  // 원금 탭을 열 때만 /balance/returns (from 없음 = 처음부터, to = 전체 프리셋과 같은 오늘)를 부른다
  const [to] = useState(() => PRESETS.sinceStart.range().to!);
  const returns = usePeriodReturn(undefined, to, accountId, isPrincipal);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const data = useMemo<PieSlice[]>(() => {
    if (by === 'currency') {
      const sum = (c: string) =>
        items.filter((i) => i.currency === c).reduce((s, i) => s + toNumber(i.krwEvaluationAmount), 0);
      return [
        { id: 'KRW', label: '국내', value: sum('KRW'), color: KRW_COLOR },
        { id: 'USD', label: '미국', value: sum('USD'), color: USD_COLOR },
      ].filter((d) => d.value > 0);
    }
    const sorted = [...items].sort(
      (a, b) => toNumber(b.krwEvaluationAmount) - toNumber(a.krwEvaluationAmount),
    );
    const top = sorted.slice(0, 6).map((i, idx) => ({
      id: i.securityId,
      label: i.name,
      value: toNumber(i.krwEvaluationAmount),
      color: CHART_COLORS[idx],
    }));
    const rest = sorted.slice(6).reduce((s, i) => s + toNumber(i.krwEvaluationAmount), 0);
    return rest > 0
      ? [...top, { id: 'etc', label: '기타', value: rest, color: CHART_COLORS[6] }]
      : top;
  }, [items, by]);

  const sum = data.reduce((s, d) => s + d.value, 0);
  const hover = (id: string) => (hovered: boolean) => setHighlightedId(hovered ? id : null);

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title="자산 구성"
        slotProps={{ title: { variant: 'h6' } }}
        action={
          <ToggleButtonGroup
            size="small"
            exclusive
            value={by}
            onChange={(_, v: AllocationBy | null) => {
              if (!v) return;
              setBy(v);
              setHighlightedId(null);
            }}
          >
            <ToggleButton value="security">종목</ToggleButton>
            <ToggleButton value="currency">시장</ToggleButton>
            <ToggleButton value="principal">원금</ToggleButton>
          </ToggleButtonGroup>
        }
      />
      <CardContent sx={{ pt: 0 }}>
        {isPrincipal ? (
          returns.isLoading ? (
            <Box role="status" aria-label="원금 불러오는 중">
              <AllocationSkeleton rows={2} />
            </Box>
          ) : returns.error ? (
            <ErrorAlert error={returns.error} onRetry={() => returns.refetch()} />
          ) : returns.data ? (
            <PrincipalAllocationBody
              total={returns.data.total.total}
              highlightedId={highlightedId}
              onHighlight={setHighlightedId}
            />
          ) : null
        ) : (
          <>
            <AllocationDonut data={data} highlightedId={highlightedId} onHighlight={setHighlightedId} />
            <Legend>
              {data.map((d) => (
                <LegendRow
                  key={d.id}
                  color={d.color}
                  label={d.label}
                  percent={formatPercent((d.value / sum) * 100, 1)}
                  amount={formatKrw(d.value)}
                  dimmed={highlightedId !== null && highlightedId !== d.id}
                  onHover={hover(d.id)}
                />
              ))}
            </Legend>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** 원금 탭: 실제 원금·세후 배당금 도넛(가운데 원금 합계)과 범례(금액 + 서버 %) */
function PrincipalAllocationBody({
  total,
  highlightedId,
  onHighlight,
}: {
  total: TotalReturnSummary;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
}) {
  const { purchaseAmount, slices, rows } = principalAllocation(total);
  return (
    <>
      {slices.length > 0 ? (
        <AllocationDonut
          data={slices}
          center={{ label: '원금', amount: formatKrw(purchaseAmount) }}
          highlightedId={highlightedId} onHighlight={onHighlight} />
      ) : (
        // 도넛과 같은 높이로 두고, 합계는 도넛 가운데와 같은 모양으로 보인다
        <Stack sx={{ height: DONUT_HEIGHT, justifyContent: 'center', alignItems: 'center' }}>
          <svg width={200} height={48} role="img" aria-label={`원금 ${formatKrw(purchaseAmount)}`}>
            <CenterText cx={100} cy={18} label="원금" amount={formatKrw(purchaseAmount)} />
          </svg>
          <Typography color="text.secondary">표시할 원금이 없어요</Typography>
        </Stack>
      )}
      <Legend>
        {rows.map((r) => (
          <LegendRow
            key={r.id}
            color={r.color}
            label={r.label}
            // 서버 share를 다시 계산하지 않고 소수 1자리로만 보인다
            percent={r.share === null ? null : formatPercent(r.share, 1)}
            amount={formatKrw(r.amount)}
            dimmed={highlightedId !== null && highlightedId !== r.id}
            onHover={(hovered) => onHighlight(hovered ? r.id : null)}
          />
        ))}
      </Legend>
    </>
  );
}
