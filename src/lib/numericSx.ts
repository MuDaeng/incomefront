/** 숫자·날짜가 든 표 칸의 `sx`: 줄바꿈 없이 한 줄로 두고, 자릿수가 고정 폭이라 세로로 정렬된다. `<TableCell sx={numericSx}>`처럼 쓰고, 더 붙일 스타일은 펼쳐 쓴다. */
export const numericSx = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const;
