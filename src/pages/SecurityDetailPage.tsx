import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Grid,
  Skeleton,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import dayjs from 'dayjs';
import { type ReactNode, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  useDailyPrices,
  useDividendMetrics,
  useMonthlyBalance,
  usePurchases,
  useAccounts,
  useSecurityDividends,
} from '../api/queries';
import type { Account, PurchaseHistoryItem, SecurityInfo, StockSplit } from '../api/types';
import { AccountSelect } from '../components/AccountSelect';
import {
  EmptyState,
  ErrorAlert,
  ProfitText,
  StatCard,
  staticFocusSx,
} from '../components/common';
import { BarChartSkeleton, CardSkeleton, RowsSkeleton, SkeletonArea, StatCardSkeleton } from '../components/skeletons';
import { useLayout } from '../components/Layout';
import { DeletePurchaseDialog } from '../components/DeletePurchaseDialog';
import { EditExchangeRateDialog } from '../components/EditExchangeRateDialog';
import { EditSaleDialog } from '../components/EditSaleDialog';
import { MovePurchaseAccountDialog } from '../components/MovePurchaseAccountDialog';
import { CurrencyChip, SymbolChip } from '../components/SecuritySearch';
import { AccountAmountChips, AccountChip } from '../components/SecurityCompanySelect';
import { SellDialog } from '../components/SellDialog';
import { BulkSellDialog } from '../components/BulkSellDialog';
import { CandleChart } from '../components/CandleChart';
import { type CandleInterval, toCandles, weekStart } from '../lib/candles';
import { KRW_COLOR, USD_COLOR } from '../lib/chart';
import { fillDividendMonths, monthTickLabel, toCurrentDividends, trailingYearDividend } from '../lib/dividends';
import { accountLabel } from '../lib/account';
import { findMetricsItem, growthBasisNote } from '../lib/dividendMetrics';
import { dividendRecoveryItems, formatRecoveryPeriod, recoveryMonth, withoutRealized } from '../lib/dividendRecovery';
import { RECOVERY_NOTE } from '../components/DividendRecoveryCard';
import { useAccountParam } from '../lib/useAccountParam';
import {
  formatDate,
  formatExchangeRate,
  formatMoney,
  formatKrw,
  formatMonth,
  formatPercent,
  formatPrice,
  formatQuantity,
  formatRate,
  formatSignedKrw,
  formatSignedMoney,
  toNumber,
} from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { purchaseCost, purchaseProfit } from '../lib/purchaseProfit';
import { originalPurchaseLabel, purchaseView, splitRatioLabel, toCurrentPrices } from '../lib/stockSplit';

/** 차트 높이: 실제 차트와 스켈레톤이 같이 쓴다 */
const PRICE_CHART_HEIGHT = 300;
const DIVIDEND_CHART_HEIGHT = 260;

export function SecurityDetailPage() {
  const { securityId = '' } = useParams();
  const { openRegister } = useLayout();
  // 계좌 필터는 URL 쿼리(?accountId=)에 둔다 (통합잔고에서 넘어올 때도 유지)
  const [accountId, setAccountId] = useAccountParam();
  const { data, isLoading, error, refetch } = usePurchases(securityId, accountId);
  const { data: accounts } = useAccounts();
  const [selling, setSelling] = useState<PurchaseHistoryItem | null>(null);
  const [bulkSelling, setBulkSelling] = useState(false);
  const [deleting, setDeleting] = useState<PurchaseHistoryItem | null>(null);
  const [editingRate, setEditingRate] = useState<PurchaseHistoryItem | null>(null);
  const [movingAccount, setMovingAccount] = useState<PurchaseHistoryItem | null>(null);
  const [editingSale, setEditingSale] = useState<PurchaseHistoryItem | null>(null);
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const items = data?.items ?? [];
    const held = items.filter((i) => !i.saleDate);
    // 수량은 분할을 반영한 오늘 기준, 원금은 저장값(분할해도 그대로)
    const quantity = held.reduce((s, i) => s + toNumber(purchaseView(i).amount), 0);
    const cost = held.reduce((s, i) => s + purchaseCost(i), 0);
    return {
      quantity,
      cost,
      average: quantity > 0 ? cost / quantity : null,
      heldCount: held.length,
      soldCount: items.length - held.length,
    };
  }, [data]);

  // 카드와 매수 내역의 현재가: 저장된 마지막 종가 (통합잔고와 같은 기준). 응답을 줄이려고 최근 한 달만 먼저 받고,
  // 그 안에 시세가 없을 때만 전체를 받는다 (날짜는 일 단위로 고정해 캐시 키를 유지)
  const recentFrom = dayjs().subtract(1, 'month').format('YYYY-MM-DD');
  const { data: recentPrices } = useDailyPrices(securityId, recentFrom);
  const noRecentPrice = recentPrices?.prices.length === 0;
  const { data: allPrices } = useDailyPrices(noRecentPrice ? securityId : undefined);
  const priceData = noRecentPrice ? allPrices : recentPrices;
  const rawLastPrice = priceData?.prices.at(-1);
  // 매수 내역의 수량과 같게, 마지막 종가도 분할을 반영한 현재 기준으로
  const lastPrice = rawLastPrice && toCurrentPrices([rawLastPrice], priceData?.splits)[0];
  const splits = recentPrices?.splits ?? allPrices?.splits;
  const currentPrice = lastPrice ? toNumber(lastPrice.closingPrice) : null;

  if (isLoading) return <SecurityDetailSkeleton />;
  if (error) return <ErrorAlert error={error} onRetry={() => refetch()} />;
  if (!data) return null;

  const { security } = data;
  // 계좌 필터 중에는 다른 계좌 매수분이 남아 있을 수 있어 "마지막 매수분"으로 보지 않는다
  const isLastLot = !accountId && data.items.length === 1;
  const selectedAccount = accounts?.find((a) => a.id === accountId);

  return (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 3 }}>
        <BackButton />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="h5" component="h1" noWrap>
              {security.name}
            </Typography>
            <CurrencyChip currency={security.currency} />
          </Stack>
          <Box sx={{ mt: 0.5 }}>
            <SymbolChip symbol={security.symbol} />
          </Box>
        </Box>
        {/* 매수 등록 창이 닫히면 포커스가 이 버튼으로 돌아오므로 포커스 펄스 애니메이션을 끈다 */}
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => openRegister(security, accountId)}
          disableFocusRipple
          sx={staticFocusSx}
        >
          추가 매수
        </Button>
        <Button
          variant="outlined"
          color="error"
          onClick={() => setBulkSelling(true)}
          disabled={data.accountAmounts.length === 0}
        >
          일괄매도
        </Button>
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="보유 수량"
            value={`${formatQuantity(data.amount)}주`}
            sub={
              <AccountAmountChips
                accountAmounts={data.accountAmounts}
                accounts={accounts}
                formatAmount={formatQuantity}
              />
            }
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="평균 매수가"
            value={stats.average === null ? '-' : formatPrice(stats.average, security.currency)}
            sub={
              currentPrice !== null && (
                <Typography variant="caption" color="text.secondary">
                  현재가 {formatPrice(currentPrice, security.currency)}
                  {stats.average !== null && stats.average > 0 && (
                    <>
                      {' '}
                      <ProfitText value={(currentPrice / stats.average - 1) * 100} variant="caption">
                        ({formatRate((currentPrice / stats.average - 1) * 100)})
                      </ProfitText>
                    </>
                  )}
                </Typography>
              )
            }
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="보유 원금"
            value={formatMoney(stats.cost, security.currency)}
            sub={
              currentPrice !== null &&
              stats.quantity > 0 && (
                <Typography variant="caption" color="text.secondary">
                  현재금액 {formatMoney(currentPrice * stats.quantity, security.currency)}
                  {stats.cost > 0 && (
                    <>
                      {' '}
                      <ProfitText value={(currentPrice * stats.quantity / stats.cost - 1) * 100} variant="caption">
                        ({formatRate((currentPrice * stats.quantity / stats.cost - 1) * 100)})
                      </ProfitText>
                    </>
                  )}
                </Typography>
              )
            }
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="매수 / 매도 건" value={`${stats.heldCount} / ${stats.soldCount}`} />
        </Grid>
      </Grid>

      <PriceChartCard security={security} average={stats.average} splits={splits} />

      <DividendHistoryCard security={security} accountId={accountId} />

      <Card sx={{ mt: 2 }}>
        <CardHeader
          title="매수 내역"
          slotProps={{ title: { variant: 'h6' } }}
          subheader={
            lastPrice &&
            `수익은 ${formatDate(lastPrice.date)} 종가 ${formatPrice(lastPrice.closingPrice, security.currency)} 기준`
          }
          action={
            <AccountSelect
              allowAll
              size="small"
              width={210}
              value={accountId ?? null}
              onChange={setAccountId}
              accounts={accounts}
            />
          }
          sx={{ flexWrap: 'wrap', gap: 1 }}
        />
        {data.items.length === 0 ? (
          <EmptyState
            title={
              accountId
                ? `${selectedAccount ? accountLabel(selectedAccount, accounts) : '이 계좌'} 매수 내역이 없습니다.`
                : '매수 내역이 없습니다.'
            }
          />
        ) : (
          <PurchaseTable
            security={security}
            items={data.items}
            currentPrice={currentPrice}
            onSell={setSelling}
            onDelete={setDeleting}
            onEditRate={setEditingRate}
            onMoveAccount={setMovingAccount}
            onEditSale={setEditingSale}
            accounts={accounts}
          />
        )}
      </Card>

      <SellDialog security={security} purchase={selling} splits={splits} onClose={() => setSelling(null)} />
      <BulkSellDialog
        open={bulkSelling}
        security={security}
        accountAmounts={data.accountAmounts}
        items={data.items}
        splits={splits}
        accounts={accounts}
        initialAccountId={accountId}
        onClose={() => setBulkSelling(false)}
      />
      <MovePurchaseAccountDialog
        security={security}
        purchase={movingAccount}
        onClose={() => setMovingAccount(null)}
      />
      <EditExchangeRateDialog
        security={security}
        purchase={editingRate}
        onClose={() => setEditingRate(null)}
      />
      <EditSaleDialog security={security} purchase={editingSale} onClose={() => setEditingSale(null)} />
      <DeletePurchaseDialog
        security={security}
        purchase={deleting}
        isLast={isLastLot}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          // 마지막 매수분을 지우면 보유 종목에서 빠지므로 통합잔고로 돌아간다
          if (isLastLot) navigate('/');
        }}
      />
    </>
  );
}

/** 종목 이름·요약 카드·시세·배당·매수 내역 자리. 뒤로 가기는 불러오는 동안에도 쓸 수 있다 */
function SecurityDetailSkeleton() {
  return (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 3 }}>
        <BackButton />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h5" component="div">
            <Skeleton width="60%" sx={{ maxWidth: 240 }} />
          </Typography>
          <Skeleton variant="rounded" width={64} height={20} sx={{ mt: 0.5 }} />
        </Box>
        <Skeleton variant="rounded" width={104} height={36} />
        <Skeleton variant="rounded" width={80} height={36} />
      </Stack>
      <SkeletonArea label="종목 정보">
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {[0, 1, 2, 3].map((i) => (
            <Grid key={i} size={{ xs: 6, md: 3 }}>
              <StatCardSkeleton sub={i < 3} />
            </Grid>
          ))}
        </Grid>
        <CardSkeleton>
          <Skeleton variant="rounded" height={PRICE_CHART_HEIGHT} />
        </CardSkeleton>
        <CardSkeleton sx={{ mt: 2 }}>
          <BarChartSkeleton height={DIVIDEND_CHART_HEIGHT} />
        </CardSkeleton>
        <CardSkeleton sx={{ mt: 2 }}>
          <RowsSkeleton rows={4} />
        </CardSkeleton>
      </SkeletonArea>
    </>
  );
}

function BackButton() {
  return (
    <IconButton component={RouterLink} to="/" aria-label="통합잔고로">
      <ArrowBack />
    </IconButton>
  );
}

function PurchaseTable({
  security,
  items,
  currentPrice,
  onSell,
  onDelete,
  onEditRate,
  onMoveAccount,
  onEditSale,
  accounts,
}: {
  security: SecurityInfo;
  items: PurchaseHistoryItem[];
  /** 최신 종가 (종목 통화). 아직 모르면 null */
  currentPrice: number | null;
  onSell: (item: PurchaseHistoryItem) => void;
  onDelete: (item: PurchaseHistoryItem) => void;
  onEditRate: (item: PurchaseHistoryItem) => void;
  onMoveAccount: (item: PurchaseHistoryItem) => void;
  onEditSale: (item: PurchaseHistoryItem) => void;
  accounts?: readonly Account[];
}) {
  const isUsd = security.currency === 'USD';
  // 판 행이 있을 때만 매도가 열을 둔다 (백엔드 배포 전 응답에는 saleKind가 없다)
  const showSale = items.some((i) => i.saleDate && i.saleKind !== undefined);
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>매수일</TableCell>
            <TableCell>계좌</TableCell>
            <TableCell align="right">수량</TableCell>
            <TableCell align="right">매수가</TableCell>
            <TableCell align="right">매수금액</TableCell>
            {showSale && <TableCell align="right">매도가</TableCell>}
            <TableCell align="right">수익금</TableCell>
            <TableCell align="right">수익률</TableCell>
            {isUsd && <TableCell align="right">구매 환율</TableCell>}
            <TableCell>상태</TableCell>
            <TableCell align="right" />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => {
            const view = purchaseView(item);
            const original = originalPurchaseLabel(item, security.currency);
            return (
              <TableRow key={`${item.purchaseDate}-${item.sequence}`} hover>
                <TableCell>
                  {formatDate(item.purchaseDate)}
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.75 }}>
                    #{item.sequence}
                  </Typography>
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {/* 표에서는 짧은 이름(토스, 토스 ISA 등), 마우스를 올리면 정식 이름 */}
                  <AccountChip account={item} accounts={accounts} />
                  <Tooltip title="계좌 이동">
                    <IconButton
                      size="small"
                      aria-label="계좌 이동"
                      onClick={() => onMoveAccount(item)}
                      sx={{ ml: 0.25 }}
                    >
                      <EditOutlined sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                </TableCell>
                <TableCell align="right">
                  {formatQuantity(view.amount)}
                  {original && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'nowrap' }}>
                      {original}
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">{formatPrice(view.price, security.currency)}</TableCell>
                <TableCell align="right">
                  {formatMoney(purchaseCost(item), security.currency)}
                </TableCell>
                {showSale && <SalePriceCell item={item} currency={security.currency} onEdit={onEditSale} />}
                <PurchaseProfitCells item={item} currentPrice={currentPrice} currency={security.currency} />
                {isUsd && (
                  <TableCell align="right">
                    {item.exchangeRate ? (
                      <Tooltip
                        title={
                          // exchangeRateDate가 null이면 매수 시 저장한 환율, 있으면 그날 종가 환율로 대체한 값
                          item.exchangeRateDate
                            ? `${formatDate(item.exchangeRateDate)} 종가 환율 (저장된 구매 환율 없음)`
                            : '매수 시 저장한 구매 환율'
                        }
                      >
                        <span>{formatExchangeRate(item.exchangeRate)}</span>
                      </Tooltip>
                    ) : (
                      '-'
                    )}
                    <Tooltip title="구매 환율 수정">
                      <IconButton
                        size="small"
                        aria-label="구매 환율 수정"
                        onClick={() => onEditRate(item)}
                        sx={{ ml: 0.25 }}
                      >
                        <EditOutlined sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                )}
                <TableCell>
                  {item.saleDate ? (
                    <Chip
                      size="small"
                      label={`${formatDate(item.saleDate)} ${item.saleKind === 'TRANSFER_OUT' ? '출고' : '매도'}`}
                    />
                  ) : (
                    <Chip size="small" color="primary" variant="outlined" label="보유 중" />
                  )}
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {!item.saleDate && (
                    <Button size="small" color="error" onClick={() => onSell(item)}>
                      매도
                    </Button>
                  )}
                  <Tooltip title="매수 내역 삭제">
                    <IconButton
                      size="small"
                      aria-label="매수 내역 삭제"
                      onClick={() => onDelete(item)}
                      sx={{ ml: 0.5 }}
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
  );
}

/** 매수 내역 표의 매도가 칸. 보유 행과 출고 행(매매가 아니라 손익이 없음)은 '-' */
function SalePriceCell({
  item,
  currency,
  onEdit,
}: {
  item: PurchaseHistoryItem;
  currency: SecurityInfo['currency'];
  onEdit: (item: PurchaseHistoryItem) => void;
}) {
  const isTrade = !!item.saleDate && item.saleKind === 'TRADE';
  return (
    <TableCell align="right" sx={numericSx}>
      {isTrade && item.salePrice ? formatPrice(item.salePrice, currency) : '-'}
      {isTrade && item.salePriceEstimated && (
        <Tooltip title="매도일 종가로 추정한 값이에요. 실제 체결가로 고칠 수 있어요.">
          <Chip size="small" variant="outlined" label="추정" sx={{ ml: 0.5, height: 20 }} />
        </Tooltip>
      )}
      {isTrade && (
        <Tooltip title="매도가 수정">
          <IconButton size="small" aria-label="매도가 수정" onClick={() => onEdit(item)} sx={{ ml: 0.25 }}>
            <EditOutlined sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
    </TableCell>
  );
}

/** 매수 내역 표의 수익금·수익률 칸. 보유분은 현재가 대비, 판 매수분은 서버의 매매손익. 모르면 '-' */
function PurchaseProfitCells({
  item,
  currentPrice,
  currency,
}: {
  item: PurchaseHistoryItem;
  currentPrice: number | null;
  currency: SecurityInfo['currency'];
}) {
  const sold = !!item.saleDate;
  // 출고 행과 매도가를 모르는 행은 매매손익이 null
  const result = sold
    ? item.realizedProfit
      ? { profit: toNumber(item.realizedProfit), rate: item.realizedReturnRate ?? null }
      : null
    : purchaseProfit(item, currentPrice);
  return (
    <>
      <TableCell align="right" sx={numericSx}>
        {result ? (
          <ProfitText value={result.profit}>{formatSignedMoney(result.profit, currency)}</ProfitText>
        ) : (
          '-'
        )}
        {sold && result && (
          <Typography variant="caption" color="text.secondary" component="div">
            {currency === 'USD' && item.realizedKrwProfit ? (
              <>
                매매손익{' '}
                <ProfitText value={item.realizedKrwProfit} variant="caption">
                  {formatSignedKrw(item.realizedKrwProfit)}
                </ProfitText>
              </>
            ) : (
              '매매손익'
            )}
          </Typography>
        )}
      </TableCell>
      <TableCell align="right" sx={numericSx}>
        {result ? <ProfitText value={result.rate} /> : '-'}
      </TableCell>
    </>
  );
}

const RANGES = [
  { key: '1M', label: '1개월', months: 1 },
  { key: '3M', label: '3개월', months: 3 },
  { key: '6M', label: '6개월', months: 6 },
  { key: '1Y', label: '1년', months: 12 },
  { key: 'ALL', label: '전체', months: null },
] as const;

const INTERVALS: { key: CandleInterval; label: string }[] = [
  { key: 'day', label: '일봉' },
  { key: 'week', label: '주봉' },
];

/** 차트에 그리는 최대 개월 수 (KRW 배당은 2020년부터 쌓인다) */
const DIVIDEND_CHART_MONTHS = 36;

function DividendHistoryCard({
  security,
  accountId,
}: {
  security: SecurityInfo;
  accountId?: number;
}) {
  const { data, isLoading, error } = useSecurityDividends(security.id);
  // 보유 기준 지표 (현재 보유하지 않으면 없음)
  const { data: metricsData } = useDividendMetrics(accountId);
  const metrics = findMetricsItem(metricsData, security.id);
  // 배당으로 원금 회복 예상 (보유 중일 때. 평가금액 + 누적배당금 < 원금이면 회복 기간, 아니면 안내)
  const today = dayjs().format('YYYY-MM-DD');
  const thisMonth = today.slice(0, 7);
  const { data: monthlyData, error: monthlyError } = useMonthlyBalance(
    thisMonth,
    thisMonth,
    !!metrics,
    accountId,
  );
  const monthlyItem = useMemo(
    () =>
      monthlyData?.months[monthlyData.months.length - 1]?.items.find(
        (i) => i.securityId === security.id && toNumber(i.quantity) > 0,
      ) ?? null,
    [monthlyData, security.id],
  );
  // 원금 회복은 매매손익을 뺀 값(평가손익 + 배당)으로 본다
  const monthlyRecovery = monthlyItem ? withoutRealized(monthlyItem) : null;
  const monthlyGain = monthlyRecovery?.profit ?? 0;
  const recovery = useMemo(
    () => (metrics && monthlyItem ? (dividendRecoveryItems([monthlyItem], [metrics])[0] ?? null) : null),
    [monthlyItem, metrics],
  );
  // 1주당 배당은 분할을 반영한 현재 기준
  const months = useMemo(() => toCurrentDividends(data?.months ?? []), [data]);
  const chartMonths = useMemo(() => fillDividendMonths(months, DIVIDEND_CHART_MONTHS), [months]);
  const trailing = useMemo(
    () => trailingYearDividend(months, dayjs().format('YYYY-MM-DD')),
    [months],
  );

  return (
    <Card sx={{ mt: 2 }}>
      <CardHeader
        title="월별 배당금 (1주당)"
        slotProps={{ title: { variant: 'h6' } }}
        subheader={
          months.length > 0
            ? `최근 12개월 ${formatPrice(trailing.amount, security.currency)} · ${trailing.count}회 지급`
            : undefined
        }
      />
      <CardContent sx={{ pt: 0 }}>
        {metrics && (
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid size={{ xs: 6, md: 3 }}>
              <MetricBox
                label="예상 연배당 (세전)"
                value={formatKrw(metrics.krwAnnualDividend)}
                sub={
                  security.currency === 'USD'
                    ? formatMoney(metrics.annualDividend, security.currency)
                    : `월 ${formatKrw(toNumber(metrics.krwAnnualDividend) / 12)}`
                }
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <MetricBox label="매입가 대비 (YOC)" value={formatPercent(metrics.yieldOnCost)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <MetricBox
                label="현재 배당률"
                value={formatPercent(metrics.currentYield)}
                sub={metrics.closingPrice ? `종가 ${formatPrice(metrics.closingPrice, security.currency)}` : undefined}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <MetricBox
                label="배당 성장률 (전년 12개월 대비)"
                value={<ProfitText value={metrics.growthRate} variant="h6" fontWeight={700} />}
                sub={growthBasisNote(metrics, security.currency)}
              />
            </Grid>
            {recovery ? (
              <Grid size={12}>
                <Tooltip title={RECOVERY_NOTE}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                    <Typography variant="caption" color="text.secondary">
                      배당으로 원금 회복 (평가금액 {formatKrw(recovery.evaluationAmount)} / 실제 원금{' '}
                      {formatKrw(recovery.principalAmount)})
                    </Typography>
                    <Typography variant="body1" sx={{ fontWeight: 700 }}>
                      손실 <ProfitText value={-recovery.loss}>{formatKrw(-recovery.loss)}</ProfitText>
                      {' · '}
                      {recovery.months === null
                        ? '최근 12개월 배당이 없어 배당으로 회복할 수 없어요'
                        : `지금 배당이면 ${formatRecoveryPeriod(recovery.months)} 뒤 (${formatMonth(
                            recoveryMonth(recovery.months, today) ?? '',
                          )}경) 회복`}
                    </Typography>
                  </Box>
                </Tooltip>
              </Grid>
            ) : monthlyItem ? (
              <Grid size={12}>
                <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                  <Typography variant="caption" color="text.secondary">
                    배당으로 원금 회복 (평가금액 {formatKrw(monthlyItem.evaluationAmount)} / 실제 원금{' '}
                    {formatKrw(monthlyRecovery?.principalAmount)})
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 700 }}>
                    배당 포함 손실이 없어요 (
                    <ProfitText value={monthlyGain}>
                      {monthlyGain > 0 ? '+' : ''}
                      {formatKrw(monthlyGain)}
                    </ProfitText>
                    )
                  </Typography>
                </Box>
              </Grid>
            ) : (
              monthlyError && (
                <Grid size={12}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                    <Typography variant="caption" color="text.secondary">
                      배당으로 원금 회복
                    </Typography>
                    <Typography variant="body2" color="error">
                      정보를 불러오지 못했어요. {monthlyError.message}
                    </Typography>
                  </Box>
                </Grid>
              )
            )}
          </Grid>
        )}
        {isLoading ? (
          <SkeletonArea label="월별 배당금">
            <BarChartSkeleton height={DIVIDEND_CHART_HEIGHT} />
          </SkeletonArea>
        ) : error ? (
          <ErrorAlert error={error} />
        ) : chartMonths.length === 0 ? (
          <EmptyState title="배당 내역이 없습니다." />
        ) : (
          <BarChart
            height={DIVIDEND_CHART_HEIGHT}
            grid={{ horizontal: true }}
            xAxis={[
              {
                scaleType: 'band',
                data: chartMonths.map((m) => m.month),
                valueFormatter: (m: string, ctx) =>
                  ctx.location === 'tick' ? monthTickLabel(m) : formatMonth(m),
              },
            ]}
            yAxis={[{ width: 64, valueFormatter: (v: number) => formatPrice(v, security.currency) }]}
            series={[
              {
                data: chartMonths.map((m) => m.amount),
                label: '1주당 배당금',
                color: security.currency === 'KRW' ? KRW_COLOR : USD_COLOR,
                valueFormatter: (v, { dataIndex }) => {
                  const count = chartMonths[dataIndex]?.count ?? 0;
                  const amount = formatPrice(v ?? 0, security.currency);
                  return count > 1 ? `${amount} (${count}회)` : amount;
                },
              },
            ]}
            hideLegend
            borderRadius={4}
          />
        )}
      </CardContent>
    </Card>
  );
}

function MetricBox({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover', height: '100%' }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
      {sub && (
        <Typography variant="caption" color="text.secondary">
          {sub}
        </Typography>
      )}
    </Box>
  );
}

function PriceChartCard({
  security,
  average,
  splits,
}: {
  security: SecurityInfo;
  average: number | null;
  /** 분할 이력 (기간 선택과 무관하게 전부) */
  splits?: StockSplit[];
}) {
  const [rangeKey, setRangeKey] = useState<(typeof RANGES)[number]['key']>('6M');
  const [interval, setCandleInterval] = useState<CandleInterval>('day');
  const months = RANGES.find((r) => r.key === rangeKey)?.months ?? null;
  // 날짜가 바뀌어도 캐시 키가 매 렌더마다 바뀌지 않도록 일 단위로 고정
  const rawFrom = months ? dayjs().subtract(months, 'month').format('YYYY-MM-DD') : undefined;
  // 주봉은 첫 주가 잘리지 않도록 그 주 월요일부터 받는다
  const from = rawFrom && interval === 'week' ? weekStart(rawFrom) : rawFrom;
  const { data, isLoading, error } = useDailyPrices(security.id, from);

  // 응답 가격은 그날의 실제 가격이라 분할을 반영해 그린다
  const prices = useMemo(() => toCurrentPrices(data?.prices ?? [], data?.splits), [data]);
  const candles = useMemo(() => toCandles(prices, interval), [prices, interval]);
  const first = prices[0];
  const last = prices[prices.length - 1];
  const change = first && last ? toNumber(last.closingPrice) - toNumber(first.closingPrice) : null;
  const changeRate = change !== null && first ? (change / toNumber(first.closingPrice)) * 100 : null;

  return (
    <Card>
      <CardHeader
        title="시세"
        slotProps={{ title: { variant: 'h6' } }}
        subheader={
          last ? (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', mt: 0.5 }}>
              <Typography variant="h6" component="span" color="text.primary">
                {formatPrice(last.closingPrice, security.currency)}
              </Typography>
              {changeRate !== null && (
                <ProfitText value={changeRate}>
                  {formatRate(changeRate)} (기간)
                </ProfitText>
              )}
              <Typography variant="caption" color="text.secondary">
                {formatDate(last.date)} 종가
              </Typography>
            </Stack>
          ) : undefined
        }
        action={
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={interval}
              onChange={(_, v) => v && setCandleInterval(v)}
              aria-label="봉 단위"
            >
              {INTERVALS.map((i) => (
                <ToggleButton key={i.key} value={i.key}>
                  {i.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={rangeKey}
              onChange={(_, v) => v && setRangeKey(v)}
              aria-label="기간"
            >
              {RANGES.map((r) => (
                <ToggleButton key={r.key} value={r.key}>
                  {r.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        }
        sx={{ flexWrap: 'wrap', gap: 1 }}
      />
      <CardContent sx={{ pt: 0 }}>
        {isLoading ? (
          <SkeletonArea label="시세">
            <Skeleton variant="rounded" height={PRICE_CHART_HEIGHT} />
          </SkeletonArea>
        ) : error ? (
          <ErrorAlert error={error} />
        ) : candles.length === 0 ? (
          <EmptyState title="시세 데이터가 없습니다." />
        ) : (
          <CandleChart
            candles={candles}
            currency={security.currency}
            interval={interval}
            average={average}
            height={PRICE_CHART_HEIGHT}
          />
        )}
        {splits && splits.length > 0 && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">
              주식 분할
            </Typography>
            {splits.map((s) => (
              <Chip
                key={s.effectiveDate}
                size="small"
                variant="outlined"
                label={`${formatDate(s.effectiveDate)} · ${splitRatioLabel(s)}`}
              />
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
