import { Grid, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTaxReserve } from '../api/queries';
import { ErrorAlert, PageHeader } from '../components/common';
import { CardSkeleton, RowsSkeleton, SkeletonArea } from '../components/skeletons';
import { TaxReserveResultSection } from '../components/TaxReserveResultSection';
import { TaxReserveSettingsForm } from '../components/TaxReserveSettingsForm';
import { taxYearOptions } from '../lib/taxReserve';

/**
 * 세금 적립: 매달 세금으로 얼마를 적립하고 고정 지출을 빼면 얼마가 남는지(투자 가능액) 추정한다.
 * 계산은 모두 백엔드(GET·PUT /tax-reserve)가 하고, 화면은 설정 입력·저장과 결과·계산 근거 표시를 한다.
 * 맨 위 연도 선택이 설정 폼·결과·금융소득을 모두 정한다. 설정·계약·월 지출은 모두 연도별로 저장되고,
 * 연도를 바꾸면 그 연도 응답으로 폼을 다시 채운다 (저장하지 않은 수정은 버려진다)
 */
export function TaxReservePage() {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  // 폼을 채운 응답이 도착한 연도. 연도를 바꾸면 비우고, 그 연도 응답이 새로 도착하면 채운다.
  // 이전 연도 응답(placeholder)이나 저장 뒤 stale한 캐시로 폼을 채우면 계약 목록이 다른 연도 계약이나 낡은 값으로 채워질 수 있다
  const [filledYear, setFilledYear] = useState<number | null>(null);
  const { data, error, refetch, isFetching, isPlaceholderData } = useTaxReserve(year);
  if (data && !isFetching && !isPlaceholderData && filledYear !== year) setFilledYear(year);

  const changeYear = (next: number) => {
    setYear(next);
    setFilledYear(null);
  };

  return (
    <>
      <PageHeader
        title="세금 적립"
        subtitle="월 계약금에서 종합소득세·부가세 적립액과 고정 지출을 빼고 매달 투자에 쓸 수 있는 돈을 추정합니다."
      />
      <Stack spacing={3}>
        <TextField
          select
          size="small"
          label="연도"
          value={year}
          onChange={(e) => changeYear(Number(e.target.value))}
          sx={{ width: 120 }}
        >
          {taxYearOptions(year, currentYear).map((y) => (
            <MenuItem key={y} value={y}>
              {y}년
            </MenuItem>
          ))}
        </TextField>
        {error ? (
          <ErrorAlert error={error} onRetry={() => refetch()} />
        ) : data && filledYear === year ? (
          <>
            <TaxReserveSettingsForm key={year} data={data} year={year} />
            <TaxReserveResultSection data={data} />
            <Typography variant="caption" color="text.secondary">
              추정치이며 세무 신고가 아닙니다. 세율·경비율·공제 한도는 매년 바뀝니다.
            </Typography>
          </>
        ) : (
          <TaxReserveSkeleton />
        )}
      </Stack>
    </>
  );
}

/** 설정 폼(제목 + 입력칸이 든 카드들)과 결과 표 자리 */
function TaxReserveSkeleton() {
  return (
    <SkeletonArea label="세금 적립">
      <Stack spacing={2}>
        <Typography variant="h6" component="div">
          <Skeleton width={120} />
        </Typography>
        {[2, 3, 4].map((fields) => (
          <CardSkeleton key={fields}>
            <Grid container spacing={2}>
              {Array.from({ length: fields }, (_, i) => (
                <Grid key={i} size={{ xs: 12, sm: 6 }}>
                  <Skeleton variant="rounded" height={40} />
                </Grid>
              ))}
            </Grid>
          </CardSkeleton>
        ))}
        <CardSkeleton>
          <RowsSkeleton />
        </CardSkeleton>
      </Stack>
    </SkeletonArea>
  );
}
