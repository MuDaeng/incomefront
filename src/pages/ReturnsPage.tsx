import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Grid,
  Skeleton,
  LinearProgress,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import { useMemo, useState } from 'react';
import { usePeriodReturn, useAccounts } from '../api/queries';
import type { PeriodReturnResponse } from '../api/types';
import {
  EmptyState,
  ErrorAlert,
  KeyValue,
  PageHeader,
  ProfitText,
  StatCard,
} from '../components/common';
import { CardSkeleton, RowsSkeleton, SkeletonArea, StatCardSkeleton } from '../components/skeletons';
import { DateRange, DateRangeBar, PRESETS } from '../components/DateRangeBar';
import { CapitalGainsSection } from '../components/CapitalGainsSection';
import { MonthlyTrendSection } from '../components/MonthlyTrendSection';
import { SaleCountNotice } from '../components/SaleCountNotice';
import { SortableHeaderCell } from '../components/SortableHeaderCell';
import { AccountSelect } from '../components/AccountSelect';
import { useAccountParam } from '../lib/useAccountParam';
import { useTaxMode } from '../lib/useTaxMode';
import { useTabParam } from '../lib/useTabParam';
import { SecurityLabel } from '../components/SecurityLabel';
import { TaxModeToggle } from '../components/TaxModeToggle';
import { KRW_COLOR, REALIZED_COLOR, USD_COLOR } from '../lib/chart';
import { exchangeRateChange } from '../lib/exchangeRate';
import { dividendSumView, TAX_MODE_LABEL, type TaxMode, totalReturnView } from '../lib/dividendTax';
import {
  formatDate,
  formatExchangeRate,
  formatKrw,
  formatKrwCompact,
  formatPercent,
  formatPrice,
  formatQuantity,
  formatRate,
  formatSignedKrw,
  formatUsd,
  profitColor,
  toNumber,
} from '../lib/format';
import { addIsoDays } from '../lib/isoDate';
import { ROW_HOVER_OVERLAY, SECURITY_NAME_WIDTH, securityColumnSx, securityTableContainerSx, stickyCellSx } from '../lib/stickyColumn';
import { applySort, type SortValue } from '../lib/tableSort';
import { useTableSort } from '../lib/useTableSort';

type TotalItem = PeriodReturnResponse['total']['items'][number];
type EvaluationItem = PeriodReturnResponse['evaluation']['items'][number];
type DividendItem = PeriodReturnResponse['dividend']['items'][number];

type TotalSortKey =
  | 'name'
  | 'purchaseAmount'
  | 'baseAmount'
  | 'evaluationAmount'
  | 'realizedProfit'
  | 'dividendAmount'
  | 'principalAmount'
  | 'profit'
  | 'returnRate';
type EvaluationSortKey =
  | 'name'
  | 'quantity'
  | 'purchaseAmount'
  | 'baseAmount'
  | 'evaluationAmount'
  | 'profit'
  | 'returnRate';
type DividendSortKey = 'name' | 'usdAmount' | 'krwAmount';

const num = (value: string | null | undefined): SortValue => (value ? toNumber(value) : null);

const PRESET_LIST = [
  PRESETS.last1d,
  PRESETS.wtd,
  PRESETS.mtd,
  PRESETS.qtd,
  PRESETS.ytd,
  PRESETS.lastYear,
  PRESETS.last12m,
  PRESETS.sinceStart,
];

/** 페이지 탭 (?tab=). 양도세는 연도 단위라 기간·계좌·세전/세후 선택과 무관하다 */
const PAGE_TABS = ['returns', 'capital-gains'] as const;
type PageTab = (typeof PAGE_TABS)[number];

export function ReturnsPage() {
  const [pageTab, setPageTab] = useTabParam(PAGE_TABS);
  const isReturns = pageTab === 'returns';
  const [presetKey, setPresetKey] = useState<string | null>(PRESETS.ytd.key);
  const [range, setRange] = useState<DateRange>(PRESETS.ytd.range);
  /** 없으면 처음부터 ("전체" 프리셋) */
  const from = range.from;
  const to = range.to!;
  const [accountId, setAccountId] = useAccountParam();
  const [taxMode, setTaxMode] = useTaxMode();
  const { data: accounts } = useAccounts();
  const { data, isLoading, isFetching, error, refetch } = usePeriodReturn(from, to, accountId, isReturns);

  return (
    <>
      <PageHeader
        title="기간 수익률"
        action={
          isReturns && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TaxModeToggle value={taxMode} onChange={setTaxMode} />
              <AccountSelect
                allowAll
                size="small"
                width={210}
                value={accountId ?? null}
                onChange={setAccountId}
                accounts={accounts}
              />
            </Stack>
          )
        }
      />
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={pageTab} onChange={(_, v: PageTab) => setPageTab(v)} variant="scrollable">
          <Tab value="returns" label="수익률" />
          <Tab value="capital-gains" label="해외주식 양도세" />
        </Tabs>
      </Box>
      {isReturns ? (
        <>
          <DateRangeBar
            presets={PRESET_LIST}
            presetKey={presetKey}
            range={range}
            required
            onChange={(r, key) => {
              setRange(r);
              setPresetKey(key);
            }}
          />
          {isFetching && !isLoading && <LinearProgress sx={{ mb: 1, borderRadius: 1 }} />}
          {isLoading ? (
            <ReturnsSkeleton hasBase={from !== undefined} />
          ) : error ? (
            <ErrorAlert error={error} onRetry={() => refetch()} />
          ) : data ? (
            <ReturnsContent data={data} taxMode={taxMode} />
          ) : null}
          {/* 같은 기간의 월말별 추이 (기간 수익률 조회 결과와 무관하게 따로 조회) */}
          <MonthlyTrendSection from={from} to={to} accountId={accountId} />
        </>
      ) : (
        <CapitalGainsSection />
      )}
    </>
  );
}

/** 요약 카드 폭(총수익 + 평가손익·매매손익·배당금): 실제 카드와 스켈레톤이 같이 쓴다 */
const TOTAL_CARD_SIZE = { xs: 12, xl: 6 };
const PART_CARD_SIZE = { xs: 12, md: 4, xl: 2 };
/** 응답에 매매손익이 없으면(백엔드 배포 전) 두 장으로 채운다 */
const TWO_PART_CARD_SIZE = { xs: 12, md: 6, xl: 3 };

/** 환율 줄·요약 카드·종목별 수익 기여·표 자리. hasBase면 총수익 카드에 기준금액 3줄이 더 있다 */
function ReturnsSkeleton({ hasBase }: { hasBase: boolean }) {
  return (
    <SkeletonArea label="기간 수익률">
      <Typography variant="body2" sx={{ mb: 1.5 }}>
        <Skeleton sx={{ width: 320, maxWidth: '100%' }} />
      </Typography>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={TOTAL_CARD_SIZE}>
          <StatCardSkeleton highlight footerLines={hasBase ? 7 : 4} />
        </Grid>
        {['평가손익', '매매손익', '배당금'].map((part) => (
          <Grid key={part} size={PART_CARD_SIZE}>
            <StatCardSkeleton sub footerLines={1} />
          </Grid>
        ))}
      </Grid>
      <CardSkeleton>
        <Skeleton variant="rounded" height={300} />
      </CardSkeleton>
      <CardSkeleton sx={{ mt: 2 }}>
        <RowsSkeleton />
      </CardSkeleton>
    </SkeletonArea>
  );
}

function ReturnsContent({ data, taxMode }: { data: PeriodReturnResponse; taxMode: TaxMode }) {
  const [tab, setTab] = useState<'total' | 'evaluation' | 'dividend'>('total');
  const t = data.total.total;
  const tv = totalReturnView(t, taxMode);
  const dividendTotal = dividendSumView(data.dividend.total, taxMode);
  const taxLabel = TAX_MODE_LABEL[taxMode];
  const realizedProfit = t.realizedProfit;
  const partSize = realizedProfit === undefined ? TWO_PART_CARD_SIZE : PART_CARD_SIZE;
  // 평가손익은 서버 값(평가금액 − 기준금액)을 그대로 쓴다
  const evalProfit = data.evaluation.total.profit;
  // 시작일이 없으면(전체) 모든 매수분의 기준금액이 원금이라 따로 보여 주지 않는다
  const hasBase = data.from !== null;
  const baseAmount = toNumber(t.baseAmount);

  if (data.total.items.length === 0) {
    return (
      <Card>
        <EmptyState title="이 기간에 보유했던 종목이 없어요" description="기간을 바꿔서 조회해 보세요." />
      </Card>
    );
  }

  return (
    <>
      <ExchangeRateLine data={data} />
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={TOTAL_CARD_SIZE}>
          <StatCard
            highlight
            label={`총수익 ${taxLabel} (${data.from ? formatDate(data.from) : '처음부터'} ~ ${formatDate(data.to)})`}
            value={
              // 한국 시장 색: 수익 빨강, 손실 파랑, 0이면 기본 글자색 (highlight의 primary 대신)
              <Box component="span" sx={{ color: profitColor(tv.profit) ?? 'text.primary' }}>
                {formatSignedKrw(tv.profit)}
                <Typography component="span" variant="h6" sx={{ ml: 1, opacity: 0.9 }}>
                  {formatRate(tv.returnRate)}
                </Typography>
              </Box>
            }
            footer={
              <>
                <KeyValue label="원금" value={formatKrw(t.purchaseAmount)} />
                {hasBase && data.from && (
                  <>
                    <KeyValue label="기준금액" value={formatKrw(t.baseAmount)} />
                    <BaseSplitLine
                      label={`기존 보유분 (${formatDate(startValuationDate(data.from))} 평가)`}
                      value={formatKrw(t.heldBaseAmount)}
                    />
                    <BaseSplitLine label="기간 중 매수분" value={formatKrw(t.boughtBaseAmount)} />
                  </>
                )}
                <KeyValue label="평가금액" value={formatKrw(t.evaluationAmount)} />
                {/* 첫 매수일부터 to까지의 세후 배당 누계로 원금을 나눔 (세전/세후 토글·기간과 무관) */}
                <KeyValue
                  label="배당금(세후 누적)"
                  value={withPrincipalShare(t.cumulativeAfterTaxDividendAmount, t.cumulativeDividendShare)}
                />
                <KeyValue
                  label="실제 원금"
                  value={withPrincipalShare(t.cumulativePrincipalAmount, t.cumulativePrincipalShare)}
                />
                {realizedProfit !== undefined && (
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1, wordBreak: 'keep-all' }}>
                    수익률 기준 원금 = {hasBase ? '보유분 기준금액' : '보유분 원금'} − 매매손익 − 배당 (판 돈과 배당을
                    다시 투자했다고 봄)
                  </Typography>
                )}
              </>
            }
          />
        </Grid>
        <Grid size={partSize}>
          <StatCard
            label="평가손익"
            value={<ProfitText value={evalProfit} variant="h5">{formatSignedKrw(evalProfit)}</ProfitText>}
            sub={<ProfitText value={data.evaluation.total.returnRate} />}
            footer={<KeyValue label="평가금액" value={formatKrw(t.evaluationAmount)} />}
          />
        </Grid>
        {realizedProfit !== undefined && (
          <Grid size={partSize}>
            <StatCard
              label="매매손익"
              value={
                <ProfitText value={realizedProfit} variant="h5">
                  {formatSignedKrw(realizedProfit)}
                </ProfitText>
              }
              sub={
                <Typography variant="body2" color="text.secondary">
                  이 기간에 판 주식의 손익
                </Typography>
              }
            />
          </Grid>
        )}
        <Grid size={partSize}>
          <StatCard
            label={`배당금 (${taxLabel})`}
            value={formatKrw(tv.dividendAmount)}
            sub={
              <Typography variant="body2" color="text.secondary">
                {hasBase ? '기준금액' : '원금'} 대비{' '}
                {baseAmount > 0 ? `${((toNumber(tv.dividendAmount) / baseAmount) * 100).toFixed(2)}%` : '-'}
              </Typography>
            }
            footer={
              <KeyValue
                label="그중 미국 배당"
                value={toNumber(dividendTotal.usdAmount) > 0 ? formatUsd(dividendTotal.usdAmount) : '-'}
              />
            }
          />
        </Grid>
      </Grid>

      <SaleCountNotice estimated={t.estimatedSaleCount} missing={t.missingSaleCount} target="매매손익" />

      <ContributionChart data={data} taxMode={taxMode} />

      <Card sx={{ mt: 2 }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable">
            <Tab value="total" label="종합" />
            <Tab value="evaluation" label="평가금액" />
            <Tab value="dividend" label="배당금" />
          </Tabs>
        </Box>
        {tab === 'total' && <TotalTable data={data} taxMode={taxMode} />}
        {tab === 'evaluation' && <EvaluationTable data={data} />}
        {tab === 'dividend' && <DividendTable data={data} taxMode={taxMode} />}
      </Card>
    </>
  );
}

/** 기준환율(시작일 전날) → 현재환율(종료일 평가) 과 변동률. 미국 종목이 없어 둘 다 없으면 숨김 */
function ExchangeRateLine({ data }: { data: PeriodReturnResponse }) {
  const { startExchangeRate, startExchangeRateDate, exchangeRate, exchangeRateDate } = data;
  if (!startExchangeRate && !exchangeRate) return null;
  const change = exchangeRateChange(startExchangeRate, exchangeRate);
  const rate = (label: string, value: string, date: string | null) => (
    <span>
      <Typography component="span" variant="body2" color="text.secondary">
        {label}{' '}
      </Typography>
      <Typography component="span" variant="body2" sx={{ fontWeight: 600 }}>
        {formatExchangeRate(value)}
      </Typography>
      {date && (
        <Typography component="span" variant="caption" color="text.secondary">
          {' '}({formatDate(date)})
        </Typography>
      )}
    </span>
  );
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', mb: 1.5 }}>
      {startExchangeRate && rate('기준환율', startExchangeRate, startExchangeRateDate)}
      {startExchangeRate && exchangeRate && (
        <Typography component="span" variant="body2" color="text.secondary">
          →
        </Typography>
      )}
      {exchangeRate && rate('현재환율', exchangeRate, exchangeRateDate)}
      {change !== null && <ProfitText value={change.toFixed(2)} />}
    </Stack>
  );
}

/** 종목별 수익 기여: 평가손익 + 매매손익 + 배당금 */
function ContributionChart({ data, taxMode }: { data: PeriodReturnResponse; taxMode: TaxMode }) {
  const rows = useMemo(
    () =>
      data.total.items
        .map((item) => ({ item, view: totalReturnView(item, taxMode) }))
        .sort((a, b) => toNumber(b.view.profit) - toNumber(a.view.profit))
        .slice(0, 12)
        .map(({ item, view }) => ({
          name: item.name,
          evaluation: toNumber(item.evaluationAmount) - toNumber(item.baseAmount),
          realized: toNumber(item.realizedProfit ?? '0'),
          dividend: toNumber(view.dividendAmount),
        })),
    [data, taxMode],
  );
  const hasRealized = data.total.total.realizedProfit !== undefined;

  return (
    <Card>
      <CardHeader
        title="종목별 수익 기여"
        subheader="수익금 상위 12개 종목"
        slotProps={{ title: { variant: 'h6' } }}
      />
      <CardContent sx={{ pt: 0 }}>
        <BarChart
          height={Math.max(220, rows.length * 36 + 60)}
          layout="horizontal"
          grid={{ vertical: true }}
          yAxis={[
            {
              scaleType: 'band',
              data: rows.map((r) => r.name),
              width: 120,
              valueFormatter: (name: string, ctx) =>
                ctx.location === 'tick' && name.length > 9 ? `${name.slice(0, 9)}…` : name,
            },
          ]}
          xAxis={[{ valueFormatter: (v: number) => formatKrwCompact(v) }]}
          series={[
            {
              data: rows.map((r) => r.evaluation),
              label: '평가손익',
              stack: 'profit',
              color: KRW_COLOR,
              valueFormatter: (v) => formatSignedKrw(v),
            },
            ...(hasRealized
              ? [
                  {
                    data: rows.map((r) => r.realized),
                    label: '매매손익',
                    stack: 'profit',
                    color: REALIZED_COLOR,
                    valueFormatter: (v: number | null) => formatSignedKrw(v),
                  },
                ]
              : []),
            {
              data: rows.map((r) => r.dividend),
              label: `배당금(${TAX_MODE_LABEL[taxMode]})`,
              stack: 'profit',
              color: USD_COLOR,
              valueFormatter: (v) => formatKrw(v),
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function TotalTable({ data, taxMode }: { data: PeriodReturnResponse; taxMode: TaxMode }) {
  const t = data.total.total;
  const hasBase = data.from !== null;
  const hasRealized = t.realizedProfit !== undefined;
  const tv = totalReturnView(t, taxMode);
  const { sort, onSort } = useTableSort<TotalSortKey>();
  const items = useMemo(() => {
    const values: Record<TotalSortKey, (i: TotalItem) => SortValue> = {
      name: (i) => i.name,
      purchaseAmount: (i) => num(i.purchaseAmount),
      baseAmount: (i) => num(i.baseAmount),
      evaluationAmount: (i) => num(i.evaluationAmount),
      realizedProfit: (i) => num(i.realizedProfit),
      dividendAmount: (i) => num(i.cumulativeAfterTaxDividendAmount),
      principalAmount: (i) => num(i.cumulativePrincipalAmount),
      profit: (i) => num(totalReturnView(i, taxMode).profit),
      returnRate: (i) => num(totalReturnView(i, taxMode).returnRate),
    };
    return applySort(data.total.items, sort, values);
  }, [data.total.items, sort, taxMode]);
  const header = (key: TotalSortKey, label: React.ReactNode, align: 'left' | 'right' = 'right') => (
    <SortableHeaderCell
      label={label}
      sortKey={key}
      sort={sort}
      onSort={onSort}
      align={align}
      sx={key === 'name' ? { ...stickyCellSx({ header: true }), ...securityColumnSx } : undefined}
    />
  );
  return (
    <TableContainer sx={securityTableContainerSx}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {header('name', '종목', 'left')}
            {header('purchaseAmount', '원금')}
            {hasBase && header('baseAmount', '기준금액')}
            {header('evaluationAmount', '평가금액')}
            {hasRealized && header('realizedProfit', '매매손익')}
            {header('dividendAmount', '배당금(세후 누적)')}
            {header('principalAmount', '실제 원금')}
            {header('profit', '수익금')}
            {header('returnRate', '수익률')}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((i) => {
            const v = totalReturnView(i, taxMode);
            return (
              <TableRow key={i.securityId} hover>
                <NameCell name={i.name} soldOut={isSoldOut(i.evaluationAmount)} />
                <TableCell align="right">{formatKrw(i.purchaseAmount)}</TableCell>
                {hasBase && (
                  <TableCell align="right">
                    <BaseAmountCell amounts={i} />
                  </TableCell>
                )}
                <TableCell align="right">{formatKrw(i.evaluationAmount)}</TableCell>
                {hasRealized && (
                  <TableCell align="right">
                    <ProfitText value={i.realizedProfit}>{formatSignedKrw(i.realizedProfit)}</ProfitText>
                  </TableCell>
                )}
                <TableCell align="right">
                  <AmountWithShare amount={i.cumulativeAfterTaxDividendAmount} share={i.cumulativeDividendShare} />
                </TableCell>
                <TableCell align="right">
                  <AmountWithShare amount={i.cumulativePrincipalAmount} share={i.cumulativePrincipalShare} />
                </TableCell>
                <TableCell align="right">
                  <ProfitText value={v.profit}>{formatSignedKrw(v.profit)}</ProfitText>
                </TableCell>
                <TableCell align="right">
                  <ProfitText value={v.returnRate} />
                </TableCell>
              </TableRow>
            );
          })}
          <TotalRow
            cells={[
              formatKrw(t.purchaseAmount),
              ...(hasBase ? [<BaseAmountCell amounts={t} />] : []),
              formatKrw(t.evaluationAmount),
              ...(hasRealized
                ? [<ProfitText value={t.realizedProfit}>{formatSignedKrw(t.realizedProfit)}</ProfitText>]
                : []),
              <AmountWithShare amount={t.cumulativeAfterTaxDividendAmount} share={t.cumulativeDividendShare} />,
              <AmountWithShare amount={t.cumulativePrincipalAmount} share={t.cumulativePrincipalShare} />,
              <ProfitText value={tv.profit}>{formatSignedKrw(tv.profit)}</ProfitText>,
              <ProfitText value={tv.returnRate} />,
            ]}
          />
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function EvaluationTable({ data }: { data: PeriodReturnResponse }) {
  const t = data.evaluation.total;
  const hasBase = data.from !== null;
  const { sort, onSort } = useTableSort<EvaluationSortKey>();
  const items = useMemo(() => {
    const values: Record<EvaluationSortKey, (i: EvaluationItem) => SortValue> = {
      name: (i) => i.name,
      quantity: (i) => num(i.quantity),
      purchaseAmount: (i) => num(i.krwPurchaseAmount),
      baseAmount: (i) => num(i.krwBaseAmount),
      evaluationAmount: (i) => num(i.krwEvaluationAmount),
      profit: (i) => num(i.profit),
      returnRate: (i) => (isSoldOut(i.krwEvaluationAmount) ? null : num(i.returnRate)),
    };
    return applySort(data.evaluation.items, sort, values);
  }, [data.evaluation.items, sort]);
  const header = (key: EvaluationSortKey, label: string, align: 'left' | 'right' = 'right') => (
    <SortableHeaderCell
      label={label}
      sortKey={key}
      sort={sort}
      onSort={onSort}
      align={align}
      sx={key === 'name' ? { ...stickyCellSx({ header: true }), ...securityColumnSx } : undefined}
    />
  );
  return (
    <TableContainer sx={securityTableContainerSx}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {header('name', '종목', 'left')}
            {header('quantity', '보유 수량')}
            {/* 원화·달러 종가가 섞여 있어 정렬하지 않는다 */}
            <TableCell align="right">종료 종가</TableCell>
            {header('purchaseAmount', '원금')}
            {hasBase && header('baseAmount', '기준금액')}
            {header('evaluationAmount', '평가금액')}
            {header('profit', '평가손익')}
            {header('returnRate', '수익률')}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((i) => (
            <TableRow key={i.securityId} hover>
              <NameCell name={i.name} currency={i.currency} soldOut={isSoldOut(i.krwEvaluationAmount)} />
              <TableCell align="right">{formatQuantity(i.quantity)}</TableCell>
              <TableCell align="right">
                {i.closingPrice ? formatPrice(i.closingPrice, i.currency) : '-'}
                {i.priceDate && (
                  <Typography component="div" variant="caption" color="text.secondary">
                    {formatDate(i.priceDate)}
                  </Typography>
                )}
              </TableCell>
              <TableCell align="right">
                {formatKrw(i.krwPurchaseAmount)}
                {i.usdPurchaseAmount && <Sub>{formatUsd(i.usdPurchaseAmount)}</Sub>}
              </TableCell>
              {hasBase && (
                <TableCell align="right">
                  {formatKrw(i.krwBaseAmount)}
                  {i.usdBaseAmount && <Sub>{formatUsd(i.usdBaseAmount)}</Sub>}
                  {i.startClosingPrice && (
                    <Sub>
                      시작 {formatPrice(i.startClosingPrice, i.currency)}
                      {i.startPriceDate && ` · ${formatDate(i.startPriceDate)}`}
                    </Sub>
                  )}
                </TableCell>
              )}
              <TableCell align="right">
                {formatKrw(i.krwEvaluationAmount)}
                {i.usdEvaluationAmount && <Sub>{formatUsd(i.usdEvaluationAmount)}</Sub>}
              </TableCell>
              <TableCell align="right">
                <ProfitText value={i.profit}>{formatSignedKrw(i.profit)}</ProfitText>
              </TableCell>
              <TableCell align="right">
                <ProfitText value={isSoldOut(i.krwEvaluationAmount) ? null : i.returnRate} />
              </TableCell>
            </TableRow>
          ))}
          <TotalRow
            cells={[
              '',
              '',
              formatKrw(t.purchaseAmount),
              ...(hasBase ? [formatKrw(t.baseAmount)] : []),
              formatKrw(t.evaluationAmount),
              <ProfitText value={t.profit}>{formatSignedKrw(t.profit)}</ProfitText>,
              <ProfitText value={t.returnRate} />,
            ]}
          />
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function DividendTable({ data, taxMode }: { data: PeriodReturnResponse; taxMode: TaxMode }) {
  const total = dividendSumView(data.dividend.total, taxMode);
  const taxLabel = TAX_MODE_LABEL[taxMode];
  const { sort, onSort } = useTableSort<DividendSortKey>();
  const items = useMemo(() => {
    const values: Record<DividendSortKey, (i: DividendItem) => SortValue> = {
      name: (i) => i.name,
      usdAmount: (i) => num(dividendSumView(i, taxMode).usdAmount),
      krwAmount: (i) => num(dividendSumView(i, taxMode).krwAmount),
    };
    return applySort(data.dividend.items, sort, values);
  }, [data.dividend.items, sort, taxMode]);
  if (data.dividend.items.length === 0) {
    return <EmptyState title="이 기간에 받은 배당금이 없어요" />;
  }
  return (
    <TableContainer sx={securityTableContainerSx}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <SortableHeaderCell
              label="종목"
              sortKey="name"
              sort={sort}
              onSort={onSort}
              sx={{ ...stickyCellSx({ header: true }), ...securityColumnSx }}
            />
            <SortableHeaderCell
              label={`달러 배당금(${taxLabel})`}
              sortKey="usdAmount"
              sort={sort}
              onSort={onSort}
              align="right"
            />
            <SortableHeaderCell
              label={`원화 배당금(${taxLabel})`}
              sortKey="krwAmount"
              sort={sort}
              onSort={onSort}
              align="right"
            />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((i) => {
            const v = dividendSumView(i, taxMode);
            return (
              <TableRow key={i.securityId} hover>
                <NameCell name={i.name} currency={i.currency} />
                <TableCell align="right">{v.usdAmount ? formatUsd(v.usdAmount) : '-'}</TableCell>
                <TableCell align="right">{formatKrw(v.krwAmount)}</TableCell>
              </TableRow>
            );
          })}
          <TotalRow cells={[formatUsd(total.usdAmount), formatKrw(total.krwAmount)]} />
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** 다 팔았거나(출고 포함) 종료일에 보유가 없는 종목: 평가금액이 0 */
const isSoldOut = (evaluationAmount: string) => toNumber(evaluationAmount) === 0;

function NameCell({ name, currency, soldOut }: { name: string; currency?: 'KRW' | 'USD'; soldOut?: boolean }) {
  return (
    <TableCell sx={stickyCellSx()}>
      <SecurityLabel
        name={name}
        currency={currency}
        desktopMaxWidth={SECURITY_NAME_WIDTH}
        extra={soldOut && <Chip size="small" variant="outlined" label="보유 없음" sx={{ height: 20 }} />}
      />
    </TableCell>
  );
}

function TotalRow({ cells }: { cells: React.ReactNode[] }) {
  return (
    <TableRow
      sx={{
        // 고정 칸 뒤로 지나가는 숫자가 비치지 않게 불투명 배경 위에 hover 색을 덮는다
        '& td': { fontWeight: 700, bgcolor: 'background.paper', backgroundImage: ROW_HOVER_OVERLAY, borderBottom: 0 },
      }}
    >
      <TableCell sx={stickyCellSx()}>합계</TableCell>
      {cells.map((c, idx) => (
        <TableCell key={idx} align="right">
          {c}
        </TableCell>
      ))}
    </TableRow>
  );
}

/** 금액 (원금 대비 %): 총수익 카드 footer용 문자열 */
const withPrincipalShare = (amount: string, share: string | null) =>
  share === null ? formatKrw(amount) : `${formatKrw(amount)} (원금 대비 ${formatPercent(share)})`;

/** 종합 표 칸: 금액 오른쪽에 원금 대비 %를 작은 회색 글씨로 */
function AmountWithShare({ amount, share }: { amount: string; share: string | null }) {
  return (
    <>
      {formatKrw(amount)}
      {share !== null && (
        <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
          ({formatPercent(share)})
        </Typography>
      )}
    </>
  );
}

/** 기준금액을 잡는 날 = 시작일 전날 (서버 startValuationDate와 같음) */
const startValuationDate = (from: string): string => addIsoDays(from, -1);

/** 총수익 카드: 기준금액 아래에 들여 쓴 작은 글씨 한 줄 */
function BaseSplitLine({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2, pl: 1.5, opacity: 0.75 }}>
      <Typography variant="caption">{label}</Typography>
      <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
        {value}
      </Typography>
    </Stack>
  );
}

/** 종합 표 기준금액 칸: 금액 아래에 기존 보유분·기간 중 매수분 */
function BaseAmountCell({
  amounts,
}: {
  amounts: { baseAmount: string; heldBaseAmount: string; boughtBaseAmount: string };
}) {
  return (
    <>
      {formatKrw(amounts.baseAmount)}
      <Sub>기존 보유 {formatKrw(amounts.heldBaseAmount)}</Sub>
      <Sub>기간 매수 {formatKrw(amounts.boughtBaseAmount)}</Sub>
    </>
  );
}

function Sub({ children }: { children: React.ReactNode }) {
  return (
    <Typography component="div" variant="caption" color="text.secondary">
      {children}
    </Typography>
  );
}
