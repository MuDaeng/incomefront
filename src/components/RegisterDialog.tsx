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
import type { ReactNode } from 'react';

/**
 * 관리자 등록 대화상자의 공통 틀: 제목·안내·입력(children)·입력 안내·서버 오류·취소/등록.
 * 저장하는 동안에는 닫히지 않고, 닫을 때는 onReset으로 입력을 비운다
 */
export function RegisterDialog({
  open,
  title,
  description,
  mutation,
  warning,
  submitDisabled,
  onSubmit,
  onReset,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  mutation: { isPending: boolean; error: Error | null };
  /** 화면 검사에서 걸린 안내 */
  warning: string | null;
  submitDisabled?: boolean;
  onSubmit: () => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const close = () => {
    if (mutation.isPending) return;
    onReset();
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <DialogContentText>{description}</DialogContentText>
          {children}
          {warning && <Alert severity="warning">{warning}</Alert>}
          {mutation.error && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
              {mutation.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} color="inherit" disabled={mutation.isPending}>
          취소
        </Button>
        <Button variant="contained" onClick={onSubmit} loading={mutation.isPending} disabled={submitDisabled}>
          등록
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** 등록 대화상자의 메모 칸: 글자 수 한도와 현재 글자 수 */
export function MemoField({
  value,
  onChange,
  max,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  max: number;
  placeholder: string;
  disabled: boolean;
}) {
  return (
    <TextField
      label="메모"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      helperText={`${value.trim().length}/${max}`}
      slotProps={{ htmlInput: { maxLength: max } }}
    />
  );
}
