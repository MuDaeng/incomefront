import { Button, Stack, Typography } from '@mui/material';

/**
 * 전년도 값을 계산해 둔 칸 아래의 "불러오기" 버튼과 안내.
 * value가 있으면 버튼이 켜지고 availableText(value)를 안내로 보이며, 누르면 onFill(value)를 부른다(저장은 하지 않는다).
 * null이면 버튼을 끄고 unavailableText를 보인다.
 */
export function PreviousYearFill({
  label,
  value,
  availableText,
  unavailableText,
  onFill,
  disabled,
}: {
  label: string;
  value: string | null;
  availableText: (value: string) => string;
  unavailableText: string;
  onFill: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <Stack direction="row" sx={{ mt: 1, alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
      <Button size="small" variant="outlined" disabled={disabled || value === null} onClick={() => value !== null && onFill(value)}>
        {label}
      </Button>
      <Typography variant="caption" color="text.secondary">
        {value === null ? unavailableText : availableText(value)}
      </Typography>
    </Stack>
  );
}
