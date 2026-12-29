import {
  Box,
  Card,
  CardContent,
  CardHeader,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { LineChart } from '@mui/x-charts/LineChart';
import { DEPOSIT_COLORS } from '../lib/chart';
import { depositItemLabel, type DepositResult } from '../lib/depositSimulator';
import { formatKrw, formatKrwCompact, formatPercent, formatSignedKrw } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { stickyCellSx } from '../lib/stickyColumn';
import { EmptyState, ProfitText } from './common';

interface Props {
  results: DepositResult[];
  months: number;
  baseId: number;
  onBaseChange: (id: number) => void;
}

/** 예금 시뮬레이터 결과: 기준 항목과 비교한 표와 세후 누적 이자 그래프 */
export function DepositResultSection({ results, months, baseId, onBaseChange }: Props) {
  if (results.length === 0) {
    return (
      <Card>
        <EmptyState title="계산할 항목이 없습니다." description="금액, 기간, 금리, 만기를 확인하세요." />
      </Card>
    );
  }
  // 배당주가 있으면 주가 손익을 이자·배당과 나눠 보이고, 합친 총 손익으로 비교한다
  const hasStock = results.some((r) => r.item.type === 'STOCK');
  const best = results.reduce((a, b) => (b.profit > a.profit ? b : a));
  const hasBase = results.some((r) => r.item.id === baseId);
  const hasAccrued = results.some((r) => r.accrued > 0);

  return (
    <>
      <Card>
        <CardHeader
          title={`${months}개월 뒤 결과`}
          subheader={
            `${hasStock ? '세후 총 손익이 가장 큰' : '세후 이자가 가장 많은'} 항목은 ${depositItemLabel(best.item)}, ${formatKrw(best.profit)}입니다.` +
            (best.diff ? ` 기준 항목보다 ${formatKrw(best.diff)} ${hasStock ? '많습니다' : '더 법니다'}.` : '')
          }
          slotProps={{ title: { variant: 'h6' } }}
        />
        <CardContent sx={{ pt: 0 }}>
          <TextField
            select
            size="small"
            label="기준 항목"
            value={hasBase ? baseId : ''}
            onChange={(e) => onBaseChange(Number(e.target.value))}
            helperText={hasBase ? undefined : '기준 항목의 입력값을 확인하거나 다른 항목을 고르세요.'}
            sx={{ minWidth: 200 }}
          >
            {results.map(({ item }) => (
              <MenuItem key={item.id} value={item.id}>
                {depositItemLabel(item)}
              </MenuItem>
            ))}
          </TextField>
        </CardContent>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={stickyCellSx({ header: true })}>항목</TableCell>
                <TableCell align="right" sx={numericSx}>기준보다</TableCell>
                <TableCell align="right" sx={numericSx}>{hasStock ? '세후 이자·배당' : '세후 이자'}</TableCell>
                {hasStock && (
                  <>
                    <TableCell align="right" sx={numericSx}>주가 손익</TableCell>
                    <TableCell align="right" sx={numericSx}>총 손익</TableCell>
                  </>
                )}
                <TableCell align="right" sx={numericSx}>뗀 세금</TableCell>
                <TableCell align="right" sx={numericSx}>{hasStock ? '원금 + 손익' : '원금 + 이자'}</TableCell>
                <TableCell align="right" sx={numericSx}>세후 연 수익률</TableCell>
                <TableCell align="right" sx={numericSx}>{hasStock ? '받은 횟수' : '이자 받은 횟수'}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {results.map((r) => (
                <TableRow key={r.item.id} hover>
                  <TableCell sx={stickyCellSx()}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, wordBreak: 'keep-all' }}>
                      <Box
                        sx={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0, bgcolor: DEPOSIT_COLORS[r.item.id] }}
                      />
                      {depositItemLabel(r.item)}
                    </Box>
                  </TableCell>
                  <TableCell align="right" sx={numericSx}>
                    {r.item.id === baseId ? '기준' : <ProfitText value={r.diff}>{formatSignedKrw(r.diff)}</ProfitText>}
                  </TableCell>
                  <TableCell align="right" sx={numericSx}>
                    {formatKrw(r.interest)}
                    {r.accrued > 0 && (
                      <Typography variant="caption" color="text.secondary" component="div">
                        만기 전 {formatKrw(r.accrued)} 포함
                      </Typography>
                    )}
                  </TableCell>
                  {hasStock && (
                    <>
                      <TableCell align="right" sx={numericSx}>
                        {r.item.type === 'STOCK' ? (
                          <ProfitText value={r.priceGain}>{formatSignedKrw(r.priceGain)}</ProfitText>
                        ) : (
                          '-'
                        )}
                      </TableCell>
                      <TableCell align="right" sx={numericSx}>
                        <ProfitText value={r.profit}>{formatSignedKrw(r.profit)}</ProfitText>
                      </TableCell>
                    </>
                  )}
                  <TableCell align="right" sx={numericSx}>{formatKrw(r.tax)}</TableCell>
                  <TableCell align="right" sx={numericSx}>{formatKrw(r.total)}</TableCell>
                  <TableCell align="right" sx={numericSx}>{formatPercent(r.annualYield)}</TableCell>
                  <TableCell align="right" sx={numericSx}>{r.cycles}회</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {hasAccrued && (
          <Typography variant="caption" color="text.secondary" component="div" sx={{ px: 2, py: 1.5, wordBreak: 'keep-all' }}>
            만기 전 이자는 마지막으로 이자를 받은 뒤 지난 기간만큼 약정 금리로 계산한 값입니다. 만기 전에 해지하면 실제로는 더 적게 받습니다.
          </Typography>
        )}
      </Card>

      <Card>
        <CardHeader
          title={hasStock ? '세후 누적 손익' : '세후 누적 이자'}
          subheader={`선 위의 표시는 ${hasStock ? '이자나 배당을' : '이자를'} 받는 때이고, 기간이 남았으면 원금과 함께 다시 넣습니다. 한 달 이하마다 받는 항목은 표시하지 않습니다.`}
          slotProps={{ title: { variant: 'h6' } }}
        />
        <CardContent sx={{ pt: 0 }}>
          <LineChart
            height={340}
            grid={{ horizontal: true }}
            margin={{ left: 8, right: 28 }}
            xAxis={[
              {
                scaleType: 'point',
                data: results[0].series.map((_, m) => m),
                valueFormatter: (m: number) => `${m}개월`,
              },
            ]}
            yAxis={[{ width: 64, valueFormatter: (v: number) => formatKrwCompact(v) }]}
            series={results.map((r) => ({
              id: String(r.item.id),
              label: depositItemLabel(r.item),
              data: r.series,
              color: DEPOSIT_COLORS[r.item.id],
              curve: 'linear' as const,
              showMark: ({ index }: { index: number }) => r.reinvestMonths.includes(index),
              valueFormatter: (v: number | null) => formatKrw(v),
            }))}
          />
        </CardContent>
      </Card>
    </>
  );
}
