import ExpandMore from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Grid,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import { useDividendForecast } from '../api/queries';
import type {
  DividendForecastExcludedSecurity,
  DividendForecastItem,
  DividendForecastMonth,
  DividendForecastResponse,
  DividendForecastType,
} from '../api/types';
import { FORECAST_COLORS } from '../lib/chart';
import {
  EXCLUDED_REASON_LABEL,
  expectedDateLabel,
  FORECAST_TYPE_LABEL,
  FORECAST_TYPES,
  forecastAmounts,
  forecastError,
  type ForecastAmounts,
} from '../lib/dividendForecast';
import { TAX_MODE_LABEL, type TaxMode } from '../lib/dividendTax';
import { formatDate, formatKrw, formatKrwCompact, formatMonth, formatPrice, formatQuantity } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { SECURITY_NAME_WIDTH, securityColumnSx, securityTableContainerSx, stickyCellSx } from '../lib/stickyColumn';
import { EmptyState, ErrorAlert, KeyValue, StatCard } from './common';
import { DividendGoalCard } from './DividendGoalCard';
import { SecurityLabel } from './SecurityLabel';
import { SymbolChip } from './SecuritySearch';
import { BarChartSkeleton, CardSkeleton, RowsSkeleton, SkeletonArea, StatCardSkeleton } from './skeletons';

const CHART_HEIGHT = 300;
const SUMMARY_CARD_SIZE = { xs: 12, sm: 6 };

/**
 * 배당금 페이지 예상 탭: 월 배당 목표, 이번 달부터 12개월 합계·세후 월평균, 월별 누적 막대, 달별 종목 목록, 제외 종목.
 * 페이지의 기간 필터와 무관하고 계좌 필터·세전/세후만 따른다 (목표 카드는 전체 계좌 기준).
 */
export function DividendForecastSection({ accountId, taxMode }: { accountId?: number; taxMode: TaxMode }) {
  const { data, isLoading, isFetching, error, refetch } = useDividendForecast(accountId);

  return (
    <Box>
      <Typography variant="h6">예상 배당</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        이번 달부터 12개월 · 위에서 고른 기간과는 상관없어요
      </Typography>
      <DividendGoalCard editable />
      {isFetching && !isLoading && <LinearProgress sx={{ mb: 1, borderRadius: 1 }} />}

      {isLoading ? (
        <SkeletonArea label="예상 배당">
          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid size={SUMMARY_CARD_SIZE}>
              <StatCardSkeleton highlight footerLines={3} />
            </Grid>
            <Grid size={SUMMARY_CARD_SIZE}>
              <StatCardSkeleton sub />
            </Grid>
          </Grid>
          <CardSkeleton sx={{ mb: 2 }}>
            <BarChartSkeleton height={CHART_HEIGHT} />
          </CardSkeleton>
          <RowsSkeleton rows={3} />
        </SkeletonArea>
      ) : error ? (
        <ErrorAlert error={forecastError(error)} onRetry={() => refetch()} />
      ) : data ? (
        <ForecastBody data={data} taxMode={taxMode} />
      ) : null}
    </Box>
  );
}

function ForecastBody({ data, taxMode }: { data: DividendForecastResponse; taxMode: TaxMode }) {
  const allItems = data.months.flatMap((m) => m.items);
  const excluded = data.excludedSecurities.length > 0 && <ExcludedCard securities={data.excludedSecurities} />;

  if (allItems.length === 0) {
    return (
      <>
        <Card sx={{ mb: 2 }}>
          <EmptyState
            title="12개월 안에 예상되는 배당이 없어요"
            description="배당 종목의 매수 내역을 등록하면 여기에서 볼 수 있어요."
          />
        </Card>
        {excluded}
      </>
    );
  }

  const total = forecastAmounts(data.total, allItems, taxMode);
  const months = data.months.map((m) => ({ ...m, amounts: forecastAmounts(m, m.items, taxMode) }));
  const firstMonth = months.find((m) => m.items.length > 0)?.month;

  return (
    <>
      <Alert severity="info" sx={{ mb: 2 }}>
        추정은 지난 지급 기록으로 계산한 값이라 실제와 다를 수 있어요.
      </Alert>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={SUMMARY_CARD_SIZE}>
          <StatCard
            highlight
            label={`12개월 합계 (${TAX_MODE_LABEL[taxMode]})`}
            value={formatKrw(total.total)}
            footer={FORECAST_TYPES.map((type) => (
              <KeyValue key={type} label={FORECAST_TYPE_LABEL[type]} value={formatKrw(total[type])} />
            ))}
          />
        </Grid>
        <Grid size={SUMMARY_CARD_SIZE}>
          <StatCard
            label="세후 월평균"
            value={formatKrw(data.afterTaxMonthlyAverage)}
            sub={
              <Typography variant="body2" color="text.secondary">
                12개월 세후 합계 ÷ 12
              </Typography>
            }
          />
        </Grid>
      </Grid>

      <Card sx={{ mb: 2 }}>
        <CardHeader title={`월별 예상 배당 (${TAX_MODE_LABEL[taxMode]})`} slotProps={{ title: { variant: 'h6' } }} />
        <CardContent sx={{ pt: 0 }}>
          <BarChart
            height={CHART_HEIGHT}
            grid={{ horizontal: true }}
            xAxis={[
              {
                scaleType: 'band',
                data: months.map((m) => m.month),
                valueFormatter: (m: string, ctx) =>
                  ctx.location === 'tick' ? `${Number(m.slice(5))}월` : formatMonth(m),
              },
            ]}
            yAxis={[{ width: 56, valueFormatter: (v: number) => formatKrwCompact(v) }]}
            series={FORECAST_TYPES.map((type) => ({
              data: months.map((m) => m.amounts[type]),
              label: FORECAST_TYPE_LABEL[type],
              stack: 'total',
              color: FORECAST_COLORS[type],
              valueFormatter: (v: number | null) => formatKrw(v),
            }))}
            borderRadius={4}
          />
        </CardContent>
      </Card>

      <Typography variant="h6" sx={{ mb: 1.5 }}>
        달별 종목
      </Typography>
      {months.map((m) => (
        <ForecastMonthAccordion
          key={m.month}
          month={m}
          amounts={m.amounts}
          defaultExpanded={m.month === firstMonth}
          taxMode={taxMode}
        />
      ))}
      {excluded && <Box sx={{ mt: 2 }}>{excluded}</Box>}
    </>
  );
}

function ForecastMonthAccordion({
  month,
  amounts,
  defaultExpanded,
  taxMode,
}: {
  month: DividendForecastMonth;
  amounts: ForecastAmounts;
  defaultExpanded: boolean;
  taxMode: TaxMode;
}) {
  const breakdown = FORECAST_TYPES.filter((type) => amounts[type] > 0)
    .map((type) => `${FORECAST_TYPE_LABEL[type]} ${formatKrw(amounts[type])}`)
    .join(' · ');
  const items = [...month.items].sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

  return (
    <Accordion
      defaultExpanded={defaultExpanded}
      disableGutters
      variant="outlined"
      sx={{ '&:not(:last-child)': { mb: 1 }, borderRadius: 2, '&::before': { display: 'none' } }}
      slotProps={{ transition: { unmountOnExit: true } }}
    >
      <AccordionSummary expandIcon={<ExpandMore />}>
        <Stack
          direction="row"
          spacing={2}
          sx={{ width: '100%', alignItems: 'center', justifyContent: 'space-between', pr: 1 }}
        >
          <Box sx={{ flexShrink: 0 }}>
            <Typography sx={{ fontWeight: 700 }}>{formatMonth(month.month)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {month.items.length}건
            </Typography>
          </Box>
          <Box sx={{ minWidth: 0, textAlign: 'right', wordBreak: 'keep-all' }}>
            <Typography sx={{ fontWeight: 700 }}>{formatKrw(amounts.total)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {breakdown}
            </Typography>
          </Box>
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 0 }}>
        {items.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
            이 달에는 예상되는 배당이 없어요.
          </Typography>
        ) : (
          <TableContainer sx={securityTableContainerSx}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ ...stickyCellSx({ header: true }), ...securityColumnSx }}>종목</TableCell>
                  <TableCell sx={numericSx}>상태</TableCell>
                  <TableCell sx={numericSx}>지급일</TableCell>
                  <TableCell align="right" sx={numericSx}>주당 배당금</TableCell>
                  <TableCell align="right" sx={numericSx}>수량</TableCell>
                  <TableCell align="right" sx={numericSx}>금액 ({TAX_MODE_LABEL[taxMode]})</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item, index) => (
                  <ForecastRow
                    key={`${item.securityId}-${item.type}-${item.paymentDate}-${index}`}
                    item={item}
                    taxMode={taxMode}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </AccordionDetails>
    </Accordion>
  );
}

function ForecastRow({ item, taxMode }: { item: DividendForecastItem; taxMode: TaxMode }) {
  return (
    <TableRow hover>
      <TableCell sx={stickyCellSx()}>
        <SecurityLabel
          name={item.name}
          currency={item.currency}
          symbol={item.symbol}
          desktopMaxWidth={SECURITY_NAME_WIDTH}
        />
      </TableCell>
      <TableCell sx={numericSx}>
        <StatusChip type={item.type} />
      </TableCell>
      <TableCell sx={numericSx}>
        {item.type === 'ESTIMATED' ? expectedDateLabel(item.paymentDate) : formatDate(item.paymentDate)}
      </TableCell>
      <TableCell align="right" sx={numericSx}>{formatPrice(item.dividendPerShare, item.currency)}</TableCell>
      <TableCell align="right" sx={numericSx}>{formatQuantity(item.quantity)}</TableCell>
      <TableCell align="right" sx={numericSx}>
        {formatKrw(taxMode === 'after' ? item.afterTaxKrwAmount : item.krwAmount)}
      </TableCell>
    </TableRow>
  );
}

/** 받음은 채운 칩, 확정은 primary 외곽선, 추정은 점선 외곽선 */
function StatusChip({ type }: { type: DividendForecastType }) {
  return (
    <Chip
      size="small"
      label={FORECAST_TYPE_LABEL[type]}
      variant={type === 'PAID' ? 'filled' : 'outlined'}
      color={type === 'CONFIRMED' ? 'primary' : 'default'}
      sx={{ height: 20, ...(type === 'ESTIMATED' && { borderStyle: 'dashed' }) }}
    />
  );
}

function ExcludedCard({ securities }: { securities: DividendForecastExcludedSecurity[] }) {
  return (
    <Card>
      <CardHeader
        title="추정에서 뺀 종목"
        subheader="이 종목은 앞으로의 배당을 추정하지 않았어요. 이미 발표된 배당은 위에 들어 있어요."
        slotProps={{ title: { variant: 'h6' } }}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={1.5}>
          {securities.map((s) => (
            <Box key={s.securityId}>
              <Stack direction="row" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {s.name}
                </Typography>
                <SymbolChip symbol={s.symbol} />
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {EXCLUDED_REASON_LABEL[s.reason]}
              </Typography>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
