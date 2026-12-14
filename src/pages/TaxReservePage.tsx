import { Stack, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTaxReserve } from '../api/queries';
import { ErrorAlert, Loading, PageHeader } from '../components/common';
import { TaxReserveResultSection } from '../components/TaxReserveResultSection';
import { TaxReserveSettingsForm } from '../components/TaxReserveSettingsForm';

/**
 * 세금 적립: 매달 세금으로 얼마를 적립하고 고정 지출을 빼면 얼마가 남는지(투자 가능액) 추정한다.
 * 계산은 모두 백엔드(GET·PUT /tax-reserve)가 하고, 화면은 설정 입력·저장과 결과·계산 근거 표시를 한다.
 * 설정 폼은 항상 올해 응답을 쓰고, 결과는 고른 연도 응답을 쓴다 (연도를 바꿔도 입력 중인 폼이 사라지지 않게)
 */
export function TaxReservePage() {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  const { data, isLoading, error, refetch } = useTaxReserve(currentYear);

  return (
    <>
      <PageHeader
        title="세금 적립"
        subtitle="월 계약금에서 종합소득세·부가세 적립액과 고정 지출을 빼고 매달 투자에 쓸 수 있는 돈을 추정합니다."
      />
      {isLoading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : (
        <Stack spacing={3}>
          <TaxReserveSettingsForm data={data} year={currentYear} />
          <TaxReserveResultSection year={year} currentYear={currentYear} onYearChange={setYear} />
          <Typography variant="caption" color="text.secondary">
            추정치이며 세무 신고가 아닙니다. 세율·경비율·공제 한도는 매년 바뀝니다.
          </Typography>
        </Stack>
      )}
    </>
  );
}
