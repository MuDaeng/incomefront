import {
  Box,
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
import { useNavigate } from 'react-router-dom';
import { securityDetailPath } from '../lib/account';
import type { DividendRankItem } from '../lib/dividendRanking';
import { formatKrw, formatMoney } from '../lib/format';
import { securityNameSx, stickyCellSx } from '../lib/stickyColumn';
import { CurrencyChip } from './SecuritySearch';

/** 순위 칸 폭(px). 뒤따르는 종목 칸의 sticky `left`와 같아야 한다 */
const RANK_COLUMN_WIDTH = 56;

/** 기간 안에 지급받은 배당금의 종목별 순위 표 (원화 환산 합 순) */
export function DividendRankingTable({ items, accountId }: { items: DividendRankItem[]; accountId?: number }) {
  const navigate = useNavigate();
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell
              align="center"
              sx={stickyCellSx({ header: true, edge: false, width: RANK_COLUMN_WIDTH })}
            >
              순위
            </TableCell>
            <TableCell sx={stickyCellSx({ header: true, left: RANK_COLUMN_WIDTH })}>종목</TableCell>
            <TableCell align="right">지급 횟수</TableCell>
            <TableCell align="right">배당금</TableCell>
            <TableCell align="right">원화 환산</TableCell>
            <TableCell sx={{ width: 180 }}>비중</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item, idx) => (
            <TableRow
              key={item.securityId}
              hover
              onClick={() => navigate(securityDetailPath(item.securityId, accountId))}
              sx={{ cursor: 'pointer' }}
            >
              <TableCell
                align="center"
                sx={stickyCellSx({ edge: false, width: RANK_COLUMN_WIDTH })}
              >
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {idx + 1}
                </Typography>
              </TableCell>
              <TableCell sx={stickyCellSx({ left: RANK_COLUMN_WIDTH })}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <CurrencyChip currency={item.currency} />
                  <Typography variant="body2" sx={{ fontWeight: 600, ...securityNameSx() }}>
                    {item.name}
                  </Typography>
                </Stack>
              </TableCell>
              <TableCell align="right">{item.count}회</TableCell>
              <TableCell align="right">{formatMoney(item.amount, item.currency)}</TableCell>
              <TableCell align="right">{formatKrw(item.krwAmount)}</TableCell>
              <TableCell>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Box sx={{ flex: 1 }}>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(100, item.share)}
                      sx={{ height: 8, borderRadius: 1 }}
                    />
                  </Box>
                  <Typography variant="caption" sx={{ minWidth: 48, textAlign: 'right' }}>
                    {item.share.toFixed(2)}%
                  </Typography>
                </Stack>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
