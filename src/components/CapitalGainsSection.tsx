import {
  Card,
  CardHeader,
  Grid,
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
import dayjs from 'dayjs';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCapitalGains } from '../api/queries';
import type { CapitalGainsResponse } from '../api/types';
import { securityDetailPath } from '../lib/account';
import { formatKrw, formatSignedKrw } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { SECURITY_NAME_WIDTH, securityColumnSx, securityTableContainerSx, stickyCellSx } from '../lib/stickyColumn';
import { EmptyState, ErrorAlert, KeyValue, ProfitText, StatCard } from './common';
import { SaleCountNotice } from './SaleCountNotice';
import { SecurityLabel } from './SecurityLabel';
import { CardSkeleton, RowsSkeleton, SkeletonArea, StatCardSkeleton } from './skeletons';

/** 고를 수 있는 연도 수 (올해부터 거꾸로) */
const YEAR_COUNT = 10;

/** 요약 카드 폭: 실제 카드와 스켈레톤이 같이 쓴다 */
const CARD_SIZE = { xs: 12, sm: 6, md: 3 };

/** 해외주식 양도소득세 추정 (GET /balance/capital-gains). 계산은 모두 서버가 하고, 계좌 필터·기간과 무관하다 */
export function CapitalGainsSection() {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  const { data, isLoading, error, refetch } = useCapitalGains(year);

  return (
    <>
      <TextField
        select
        size="small"
        label="연도"
        value={year}
        onChange={(e) => setYear(Number(e.target.value))}
        sx={{ width: 120, mb: 1.5 }}
      >
        {Array.from({ length: YEAR_COUNT }, (_, i) => currentYear - i).map((y) => (
          <MenuItem key={y} value={y}>
            {y}년
          </MenuItem>
        ))}
      </TextField>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2, wordBreak: 'keep-all' }}>
        수수료를 빼지 않은 추정치이며 실제 신고액은 증권사 자료로 확인하세요. 일반 계좌의 해외주식만, 결제일 기준으로
        연도를 나누고 선입선출로 계산해요.
      </Typography>

      {isLoading ? (
        <SkeletonArea label="해외주식 양도세">
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {[2, 0, 0, 0].map((footerLines, i) => (
              <Grid key={i} size={CARD_SIZE}>
                <StatCardSkeleton sub={i > 0} footerLines={footerLines} />
              </Grid>
            ))}
          </Grid>
          <CardSkeleton>
            <RowsSkeleton rows={4} />
          </CardSkeleton>
        </SkeletonArea>
      ) : error ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : !data || data.items.length === 0 ? (
        <Card>
          <EmptyState title={`${year}년에 판 해외주식이 없어요`} />
        </Card>
      ) : (
        <CapitalGainsContent data={data} />
      )}
    </>
  );
}

function CapitalGainsContent({ data }: { data: CapitalGainsResponse }) {
  const navigate = useNavigate();
  const { total } = data;
  const note = (text: string) => (
    <Typography variant="body2" color="text.secondary">
      {text}
    </Typography>
  );

  return (
    <>
      <SaleCountNotice estimated={total.estimatedSaleCount} missing={total.missingSaleCount} target="금액" />
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={CARD_SIZE}>
          <StatCard
            label="양도차익"
            value={<ProfitText value={total.gain} variant="h5">{formatSignedKrw(total.gain)}</ProfitText>}
            footer={
              <>
                <KeyValue label="양도가액" value={formatKrw(total.saleAmount)} />
                <KeyValue label="취득가액" value={formatKrw(total.acquisitionAmount)} />
              </>
            }
          />
        </Grid>
        <Grid size={CARD_SIZE}>
          <StatCard label="기본공제" value={formatKrw(total.deduction)} sub={note('연 250만 원까지')} />
        </Grid>
        <Grid size={CARD_SIZE}>
          <StatCard label="과세표준" value={formatKrw(total.taxBase)} sub={note('양도차익 − 기본공제')} />
        </Grid>
        <Grid size={CARD_SIZE}>
          <StatCard
            highlight
            label="추정 세액"
            value={formatKrw(total.estimatedTax)}
            sub={note('과세표준의 22% (지방소득세 포함)')}
          />
        </Grid>
      </Grid>

      <Card>
        <CardHeader title="종목별 양도차익" slotProps={{ title: { variant: 'h6' } }} />
        <TableContainer sx={securityTableContainerSx}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ ...stickyCellSx({ header: true }), ...securityColumnSx }}>종목</TableCell>
                <TableCell align="right">양도가액</TableCell>
                <TableCell align="right">취득가액</TableCell>
                <TableCell align="right">양도차익</TableCell>
                <TableCell align="right">매도</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((item) => (
                <TableRow
                  key={item.securityId}
                  hover
                  onClick={() => navigate(securityDetailPath(item.securityId))}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={stickyCellSx()}>
                    <SecurityLabel
                      name={item.name}
                      currency="USD"
                      symbol={item.symbol}
                      desktopMaxWidth={SECURITY_NAME_WIDTH}
                    />
                  </TableCell>
                  <TableCell align="right" sx={numericSx}>
                    {formatKrw(item.saleAmount)}
                  </TableCell>
                  <TableCell align="right" sx={numericSx}>
                    {formatKrw(item.acquisitionAmount)}
                  </TableCell>
                  <TableCell align="right" sx={numericSx}>
                    <ProfitText value={item.gain}>{formatSignedKrw(item.gain)}</ProfitText>
                  </TableCell>
                  <TableCell align="right" sx={numericSx}>
                    {item.saleCount}건
                    {(item.estimatedSaleCount > 0 || item.missingSaleCount > 0) && (
                      <Typography variant="caption" color="text.secondary" component="div">
                        {[
                          item.estimatedSaleCount > 0 && `추정 ${item.estimatedSaleCount}`,
                          item.missingSaleCount > 0 && `제외 ${item.missingSaleCount}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </>
  );
}
