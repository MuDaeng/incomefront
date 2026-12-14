import { Stack } from '@mui/material';
import { ExpenseHistorySection } from '../components/ExpenseHistorySection';
import { ExpenseImportSection } from '../components/ExpenseImportSection';
import { PageHeader } from '../components/common';

/**
 * 지출 내역: 뱅크샐러드 "데이터 내보내기" 엑셀을 올려 지출 거래를 저장하고, 월별 고정비·생활비를 본다.
 * 파일은 브라우저에서만 읽는다. 저장한 거래의 연 월평균은 세금 적립의 "거래내역으로 채우기"가 쓴다
 */
export function ExpensesPage() {
  return (
    <>
      <PageHeader
        title="지출 내역"
        subtitle="뱅크샐러드 가계부 엑셀로 지출 거래를 저장하고 월별 고정비·생활비를 봅니다. 세금 적립의 월 지출 항목은 이 내역의 월평균으로 채울 수 있습니다."
      />
      <Stack spacing={3}>
        <ExpenseImportSection />
        <ExpenseHistorySection />
      </Stack>
    </>
  );
}
