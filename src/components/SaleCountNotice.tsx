import { Alert } from '@mui/material';

/** 매매손익·양도차익에 추정한 매도나 뺀 매도가 있으면 건수를 알린다. 둘 다 없으면 아무것도 안 보인다 */
export function SaleCountNotice({
  estimated = 0,
  missing = 0,
  target,
}: {
  estimated?: number;
  missing?: number;
  /** 뺀 매도가 빠진 곳 (예: 매매손익) */
  target: string;
}) {
  if (!estimated && !missing) return null;
  return (
    <Alert severity="info" sx={{ mb: 2 }}>
      {estimated > 0 && (
        <div>매도 {estimated}건은 매도가를 매도일 종가로 추정했어요. 종목 상세에서 고칠 수 있어요.</div>
      )}
      {missing > 0 && (
        <div>
          매도 {missing}건은 가격이나 환율을 몰라 {target}에서 뺐어요.
        </div>
      )}
    </Alert>
  );
}
