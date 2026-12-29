import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
} from '@mui/material';
import { useState } from 'react';
import { useTaxReserve } from '../api/queries';
import type { TaxReserveResponse } from '../api/types';

/**
 * 그 연도에 저장한 설정이 없을 때의 안내와 "앞 연도 설정 복사" 버튼.
 * 앞 연도 응답(GET /tax-reserve?year=year−1)에 설정이 있을 때만 버튼이 보이고, 누르면 onCopy로 넘겨 폼만 채운다(저장하지 않음).
 * 이미 입력한 값이 있으면(hasInput) 덮어쓸지 확인한다
 */
export function TaxReserveCopyPrevious({
  year,
  hasInput,
  onCopy,
  disabled,
}: {
  year: number;
  hasInput: boolean;
  onCopy: (previous: TaxReserveResponse) => void;
  disabled?: boolean;
}) {
  const previousYear = year - 1;
  const { data, isFetching, isPlaceholderData } = useTaxReserve(previousYear);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  // 저장 뒤 낡은 캐시를 복사하지 않도록 새 응답이 온 뒤에만 쓴다
  const previous = data && !isFetching && !isPlaceholderData && data.setting ? data : null;

  const copy = () => {
    if (!previous) return;
    onCopy(previous);
    setCopied(true);
    setOpen(false);
  };

  return (
    <>
      <Alert severity="info">
        {year}년에 저장한 설정이 없습니다. 입력하고 저장하면 {year}년 설정으로 저장됩니다.
        {previous && (
          <Box sx={{ mt: 1 }}>
            <Button
              variant="outlined"
              size="small"
              disabled={disabled}
              onClick={() => (hasInput ? setOpen(true) : copy())}
            >
              {previousYear}년 설정 복사
            </Button>
          </Box>
        )}
      </Alert>
      {copied && (
        <Alert severity="warning">
          {previousYear}년 설정을 복사했습니다. 확인하고 저장해야 반영됩니다. 기부금, 실제 경비, 납입액·공제, 그 밖의
          이자·배당처럼 해마다 달라지는 값을 확인하세요.
        </Alert>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>{previousYear}년 설정 복사</DialogTitle>
        <DialogContent>
          <Stack spacing={1}>
            <DialogContentText>지금 입력한 값을 {previousYear}년 설정으로 덮어씁니다.</DialogContentText>
            <DialogContentText>저장은 하지 않으니, 확인한 뒤 저장 버튼을 눌러 주세요.</DialogContentText>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setOpen(false)}>
            취소
          </Button>
          <Button variant="contained" onClick={copy}>
            덮어쓰기
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
