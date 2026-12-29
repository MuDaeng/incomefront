import { Link, TableCell } from '@mui/material';
import { useState } from 'react';
import { useDeleteHighDividendCompany, useHighDividendCompanies } from '../api/queries';
import type { HighDividendCompanyItem } from '../api/types';
import { AdminListPage } from '../components/AdminListPage';
import { KeyValue } from '../components/common';
import { ConfirmDeleteDialog } from '../components/ConfirmDeleteDialog';
import { DeleteIconButton } from '../components/DeleteIconButton';
import { RegisterHighDividendDialog } from '../components/RegisterHighDividendDialog';
import { SecurityLabel } from '../components/SecurityLabel';
import { formatDateTime } from '../lib/format';
import { HIGH_DIVIDEND_SOURCE_URL } from '../lib/highDividend';
import { numericSx } from '../lib/numericSx';

/**
 * 관리자: 고배당기업 등록 (GET·POST·DELETE /admin/high-dividend-companies).
 * 고배당기업 여부를 주는 API가 없어 종목 + 배당 지급 연도를 직접 등록한다. 화면에는 종목명·심볼만 보여 준다 (securityId는 키 전용)
 */
export function AdminHighDividendPage() {
  const query = useHighDividendCompanies();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deleting, setDeleting] = useState<HighDividendCompanyItem | null>(null);

  return (
    <AdminListPage
      title="고배당기업"
      subtitle={
        <>
          세금 적립의 분리과세 비교에 쓰는 종목 · 대상 확인:{' '}
          <Link href={HIGH_DIVIDEND_SOURCE_URL} target="_blank" rel="noopener noreferrer">
            KIND 기업 밸류업 정보 → 고배당기업
          </Link>
        </>
      }
      query={query}
      addLabel="종목 등록"
      onAdd={() => setRegisterOpen(true)}
      skeletonLabel="고배당기업"
      empty={{ title: '등록한 고배당기업이 없습니다.', description: '‘종목 등록’으로 추가하세요.' }}
      columns={['지급 연도', '메모', '수정 시각']}
      rowKey={(item) => `${item.securityId}-${item.year}`}
      security={(item) => <SecurityLabel name={item.name ?? '-'} symbol={item.symbol} />}
      cells={(item) => (
        <>
          <TableCell sx={numericSx}>{item.year}년</TableCell>
          <TableCell sx={{ minWidth: 160, maxWidth: 320, overflowWrap: 'anywhere' }}>{item.memo ?? '-'}</TableCell>
          <TableCell sx={numericSx}>{formatDateTime(item.updatedAt)}</TableCell>
        </>
      )}
      action={(item) => (
        <DeleteIconButton label={`${item.name ?? '종목'} ${item.year}년 삭제`} onClick={() => setDeleting(item)} />
      )}
    >
      <RegisterHighDividendDialog open={registerOpen} onClose={() => setRegisterOpen(false)} />
      <DeleteHighDividendDialog item={deleting} onClose={() => setDeleting(null)} />
    </AdminListPage>
  );
}

function DeleteHighDividendDialog({ item, onClose }: { item: HighDividendCompanyItem | null; onClose: () => void }) {
  const remove = useDeleteHighDividendCompany();

  return (
    <ConfirmDeleteDialog
      target={item}
      title="고배당기업 삭제"
      description="삭제하면 이 종목의 그 해 배당을 분리과세 비교에서 뺍니다."
      details={(t) => (
        <>
          <KeyValue label="종목" value={t.name ?? '-'} />
          <KeyValue label="지급 연도" value={`${t.year}년`} />
          {t.memo && <KeyValue label="메모" value={t.memo} />}
        </>
      )}
      mutation={remove}
      run={(t, options) => remove.mutate({ securityId: t.securityId, year: t.year }, options)}
      successMessage={(t) => `${t.name ?? '종목'}의 ${t.year}년 고배당기업 등록을 삭제했습니다.`}
      onClose={onClose}
    />
  );
}
