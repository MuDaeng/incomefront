import { Box, Link, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import type { Currency } from '../api/types';
import { securityNameSx } from '../lib/stickyColumn';
import { CurrencyChip, SymbolChip } from './SecuritySearch';

/**
 * 종목 표의 종목 칸 내용. 위에서 아래로 종목명 → 통화 칩(국내/미국) → 심볼 칩 순이다.
 * 종목명이 칸 폭을 다 쓰고 (모바일은 40vw까지 줄바꿈, 데스크톱은 말줄임), 칩은 그 아래 줄에 놓이며 좁으면 칩끼리 줄바꿈한다.
 * `extra`(예: 비과세 칩)는 칩 줄 끝에 이어 붙는다. `to`를 주면 종목명이 링크가 된다.
 * `fixedWidth`면 종목명이 짧아도 칸이 최대 폭(모바일 40vw, 데스크톱 `desktopMaxWidth`)을 그대로 차지해,
 * 열이 많은 표에서도 종목 칸이 좁아지지 않고 열이 적은 표와 같은 폭이 된다.
 */
export function SecurityLabel({
  name,
  currency,
  symbol,
  extra,
  to,
  desktopMaxWidth = 220,
  fixedWidth = false,
}: {
  name: string;
  currency?: Currency;
  symbol?: string | null;
  extra?: ReactNode;
  to?: string;
  desktopMaxWidth?: number;
  fixedWidth?: boolean;
}) {
  const hasChips = Boolean(currency || symbol || extra);
  return (
    <Box
      sx={{
        minWidth: 0,
        maxWidth: { xs: '40vw', sm: 'none' },
        ...(fixedWidth && { width: { xs: '40vw', sm: desktopMaxWidth } }),
      }}
    >
      {to ? (
        <Link
          component={RouterLink}
          to={to}
          underline="hover"
          variant="body2"
          sx={{ display: 'block', ...securityNameSx(desktopMaxWidth) }}
        >
          {name}
        </Link>
      ) : (
        <Typography variant="body2" sx={{ fontWeight: 600, ...securityNameSx(desktopMaxWidth) }}>
          {name}
        </Typography>
      )}
      {hasChips && (
        <Stack direction="row" useFlexGap spacing={0.5} sx={{ mt: 0.25, flexWrap: 'wrap', alignItems: 'center' }}>
          {currency && <CurrencyChip currency={currency} />}
          {symbol && <SymbolChip symbol={symbol} />}
          {extra}
        </Stack>
      )}
    </Box>
  );
}
