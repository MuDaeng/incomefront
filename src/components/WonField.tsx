import { InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import { formatKrw } from '../lib/format';
import { sanitizeWon } from '../lib/numberInput';

type Props = Omit<TextFieldProps, 'value' | 'onChange' | 'type' | 'select'> & {
  value: string;
  onValueChange: (value: string) => void;
  /** true면 입력값을 천 단위 구분한 금액으로 helperText에 보여 준다 (helperText를 따로 주면 그쪽이 우선) */
  showFormatted?: boolean;
};

/** 원 단위 0 이상 정수 입력란. 콤마·소수점 등 숫자가 아닌 글자는 입력하는 대로 지운다 */
export function WonField({ value, onValueChange, showFormatted = false, helperText, slotProps, ...rest }: Props) {
  return (
    <TextField
      size="small"
      fullWidth
      {...rest}
      value={value}
      onChange={(e) => onValueChange(sanitizeWon(e.target.value))}
      helperText={helperText ?? (showFormatted && value !== '' ? formatKrw(value) : undefined)}
      slotProps={{
        ...slotProps,
        htmlInput: { inputMode: 'numeric', ...(slotProps as { htmlInput?: object } | undefined)?.htmlInput },
        input: { endAdornment: <InputAdornment position="end">원</InputAdornment> },
      }}
    />
  );
}
