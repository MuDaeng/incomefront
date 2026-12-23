import { Box, Card, CardContent, CardHeader, Skeleton, Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { KeyValue, StatCard } from './common';

/** 스켈레톤을 감싸 화면 읽기 프로그램에 무엇을 불러오는 중인지 알린다 */
export function SkeletonArea({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box role="status" aria-label={`${label} 불러오는 중`}>
      {children}
    </Box>
  );
}

/** StatCard의 sub 한 줄 자리 */
export function SubSkeleton() {
  return (
    <Typography variant="body2">
      <Skeleton width="50%" sx={{ maxWidth: 160 }} />
    </Typography>
  );
}

/** 요약 카드(StatCard) 자리. sub는 값 아래 한 줄이 있는 카드, footerLines는 footer(KeyValue) 줄 수 */
export function StatCardSkeleton({
  highlight,
  sub,
  footerLines = 0,
}: {
  highlight?: boolean;
  sub?: boolean;
  footerLines?: number;
}) {
  return (
    <StatCard
      highlight={highlight}
      label={<Skeleton width="40%" sx={{ maxWidth: 96 }} />}
      value={<Skeleton width="70%" sx={{ maxWidth: 220 }} />}
      sub={sub && <SubSkeleton />}
      footer={
        footerLines > 0 &&
        Array.from({ length: footerLines }, (_, i) => (
          <KeyValue key={i} label={<Skeleton width={64} />} value={<Skeleton width={72} />} />
        ))
      }
    />
  );
}

/** 제목 있는 카드 자리 (CardHeader h6 + 내용) */
export function CardSkeleton({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Card sx={sx}>
      <CardHeader title={<Skeleton width={96} />} slotProps={{ title: { variant: 'h6' } }} />
      <CardContent sx={{ pt: 0 }}>{children}</CardContent>
    </Card>
  );
}

/** 표의 행 자리 */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Stack spacing={1.5}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={44} />
      ))}
    </Stack>
  );
}

/** 표 하나만 든 카드 자리 (계좌 관리·관리자 표) */
export function TableCardSkeleton({ label }: { label: string }) {
  return (
    <SkeletonArea label={label}>
      <Card>
        <CardContent>
          <RowsSkeleton />
        </CardContent>
      </Card>
    </SkeletonArea>
  );
}

/** 막대 높이(%): 실제 값이 아니라 막대 차트처럼 보이게 하는 모양 */
const BAR_HEIGHTS = [45, 70, 55, 85, 40, 65, 90, 50, 75, 60, 80, 55];

/** 세로 막대 차트 자리. height는 실제 차트와 같은 값을 준다 */
export function BarChartSkeleton({ height }: { height: number }) {
  return (
    <Stack direction="row" spacing={{ xs: 1, sm: 2 }} sx={{ height, alignItems: 'flex-end' }}>
      {BAR_HEIGHTS.map((percent, i) => (
        <Skeleton key={i} variant="rounded" height={`${percent}%`} sx={{ flex: 1 }} />
      ))}
    </Stack>
  );
}
