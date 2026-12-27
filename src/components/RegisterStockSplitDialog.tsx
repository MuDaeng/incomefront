import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { Dayjs } from 'dayjs';
import { useState } from 'react';
import { useRegisterStockSplit } from '../api/queries';
import { formatDate, isPositiveDecimal } from '../lib/format';
import { splitRatioLabel, validateStockSplit } from '../lib/stockSplit';
import { useNotify } from './Notifier';
import { SecuritySearch, type SecurityOption } from './SecuritySearch';

/** 주식 분할·병합 직접 등록 (POST /admin/stock-splits). 같은 종목·적용일이 이미 있으면 덮어쓴다 */
export function RegisterStockSplitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notify = useNotify();
  const register = useRegisterStockSplit();
  const [security, setSecurity] = useState<SecurityOption | null>(null);
  const [date, setDate] = useState<Dayjs | null>(null);
  const [ratioFrom, setRatioFrom] = useState('');
  const [ratioTo, setRatioTo] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const effectiveDate = date?.isValid() ? date.format('YYYY-MM-DD') : null;
  const error = validateStockSplit({ securityId: security?.id ?? null, effectiveDate, ratioFrom, ratioTo });

  const reset = () => {
    setSecurity(null);
    setDate(null);
    setRatioFrom('');
    setRatioTo('');
    setSubmitted(false);
    register.reset();
  };

  const close = () => {
    if (register.isPending) return;
    reset();
    onClose();
  };

  const submit = () => {
    setSubmitted(true);
    if (error || !security || !effectiveDate) return;
    register.mutate(
      { securityId: security.id, effectiveDate, ratioFrom, ratioTo },
      {
        onSuccess: () => {
          notify(`${security.name} ${formatDate(effectiveDate)} 분할을 등록했습니다.`);
          reset();
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>주식 분할 등록</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <DialogContentText>
            ETF 분할과 무상증자는 자동으로 수집되지 않아 직접 등록해야 해요. 같은 종목·적용일이 있으면 덮어씁니다.
          </DialogContentText>
          <Alert severity="warning">이미 분할된 수량으로 입력한 매수분은 두 번 환산되니 확인하세요.</Alert>
          <SecuritySearch value={security} onChange={setSecurity} disabled={register.isPending} autoFocus />
          <DatePicker
            label="적용일"
            value={date}
            onChange={setDate}
            format="YYYY.MM.DD"
            disabled={register.isPending}
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                helperText: '분할 후 가격으로 거래를 시작한 날 (미국은 현지 날짜)',
              },
            }}
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField
              label="분할 전 주식 수"
              placeholder="예: 1"
              value={ratioFrom}
              onChange={(e) => setRatioFrom(e.target.value.trim())}
              disabled={register.isPending}
              required
              fullWidth
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />
            <TextField
              label="분할 후 주식 수"
              placeholder="예: 10"
              value={ratioTo}
              onChange={(e) => setRatioTo(e.target.value.trim())}
              disabled={register.isPending}
              required
              fullWidth
              helperText={
                isPositiveDecimal(ratioFrom) && isPositiveDecimal(ratioTo)
                  ? splitRatioLabel({ ratioFrom, ratioTo })
                  : ' '
              }
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />
          </Stack>
          {submitted && error && <Alert severity="warning">{error}</Alert>}
          {register.error && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
              {register.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} color="inherit" disabled={register.isPending}>
          취소
        </Button>
        <Button variant="contained" onClick={submit} loading={register.isPending}>
          등록
        </Button>
      </DialogActions>
    </Dialog>
  );
}
