import type { SxProps, Theme } from '@mui/material/styles';

/** 가로 스크롤 때 왼쪽에 고정하는 표 칸(`position: sticky`)의 스타일. 종목 표는 모두 이 helper를 쓴다. */
export interface StickyCellOptions {
  /** 왼쪽에서 떨어진 거리(px). 앞에 고정 열이 있으면 그 열들의 폭 합 */
  left?: number;
  /** 헤더 칸이면 본문 고정 칸보다 위에 둔다 (`stickyHeader` 표의 왼쪽 위 칸이 위·왼쪽 모두에 고정) */
  header?: boolean;
  /** 고정 열 묶음의 마지막 칸이면 오른쪽에 경계선을 그린다 (기본 true) */
  edge?: boolean;
  /** 고정 폭(px). 뒤따르는 고정 열의 `left`와 맞아야 하는 앞 열에 지정한다 */
  width?: number;
  /** 폭을 지정한 칸의 안쪽 여백 (MUI 체크박스 칸처럼 기본 여백이 큰 칸을 폭 안에 맞출 때) */
  padding?: string;
}

/** 본문 고정 칸은 가로 스크롤하는 일반 칸 위, `stickyHeader`의 위쪽 고정 헤더(MUI 2) 아래 */
export const STICKY_BODY_Z_INDEX = 1;
/** 헤더 고정 칸 */
export const STICKY_HEADER_Z_INDEX = 3;

/** 행 hover 색(반투명)을 불투명 배경 위에 덮는 배경 이미지. 합계 행처럼 hover 색 배경이 필요한 칸에도 쓴다 */
export const ROW_HOVER_OVERLAY =
  'linear-gradient(var(--mui-palette-action-hover), var(--mui-palette-action-hover))';

/**
 * 고정 칸 스타일. 칸 뒤로 지나가는 숫자가 비치지 않게 불투명 배경(background.paper)을 쓰고,
 * 행에 마우스를 올리면(`TableRow hover`) 반투명한 hover 색을 같은 배경 위에 덮어 다른 칸과 색을 맞춘다.
 * `TableCell`의 `sx`에 펼쳐 쓴다: `sx={{ ...stickyCellSx({ left: 56 }), py: 1 }}`.
 */
export function stickyCellSx({ left = 0, header = false, edge = true, width, padding }: StickyCellOptions = {}) {
  return {
    position: 'sticky',
    left,
    zIndex: header ? STICKY_HEADER_Z_INDEX : STICKY_BODY_Z_INDEX,
    bgcolor: 'background.paper',
    ...(edge && { boxShadow: 'inset -1px 0 0 var(--mui-palette-divider)' }),
    // `&&`: MUI 기본 칸 스타일(예: small + checkbox 칸의 width 24)보다 먼저 적용되게 한다
    ...(width !== undefined && {
      '&&': { boxSizing: 'border-box', width, minWidth: width, maxWidth: width, ...(padding !== undefined && { padding }) },
    }),
    '.MuiTableRow-hover:hover > &': { backgroundImage: ROW_HOVER_OVERLAY },
  } as const satisfies SxProps<Theme>;
}

/** 체크박스·펼침 아이콘 칸 폭(px). 뒤따르는 고정 칸의 `left`가 이 값이다 */
export const CHECKBOX_COLUMN_WIDTH = 48;

/** 체크박스·펼침 아이콘만 든 맨 앞 고정 칸 (뒤에 종목·년월 칸이 이어 붙는다) */
export const stickyCheckboxCellSx = ({ header = false }: { header?: boolean } = {}) =>
  stickyCellSx({ header, edge: false, width: CHECKBOX_COLUMN_WIDTH, padding: '0 0 0 4px' });

/** 기간 수익률·배당금 페이지 종목 표에서 종목명이 한 줄에 보이는 최대 폭(px, 데스크톱). `SecurityLabel`의 `desktopMaxWidth`로 준다 */
export const SECURITY_NAME_WIDTH = 240;

/**
 * 기간 수익률·배당금 페이지 종목 표의 종목 열 폭. 데스크톱(sm 이상)은 열 개수와 상관없이 표 영역 폭의 40%
 * (열이 3개뿐인 기간 수익률 배당금 탭이 내용에 맞춰 받던 폭), 모바일은 화면 폭의 40%(`40vw`, 종목명 상한과 같은 값)다.
 * 모바일도 정해 두지 않으면 열이 많아 가로 스크롤이 생기는 표에서 종목 열이 가장 긴 단어 폭까지 줄어든다.
 * 열이 많은 표는 `width: 40%`를 표가 무시하고 줄이므로, 표를 감싼 `TableContainer`를 크기 컨테이너
 * (`securityTableContainerSx`)로 두고 그 폭의 40%(`40cqw`)를 최소 폭으로 준다. 남는 열이 좁으면 가로 스크롤이 생긴다.
 * 종목 열의 헤더 칸 `sx`에 `stickyCellSx`와 함께 펼쳐 쓴다: `sx={{ ...stickyCellSx({ header: true }), ...securityColumnSx }}`.
 */
export const securityColumnSx = {
  width: { xs: '40vw', sm: '40cqw' },
  minWidth: { xs: '40vw', sm: '40cqw' },
} as const satisfies SxProps<Theme>;

/** `securityColumnSx`를 쓰는 표의 `TableContainer` `sx`. `cqw`가 이 컨테이너 폭을 기준으로 잡히게 한다 */
export const securityTableContainerSx = { containerType: 'inline-size' } as const satisfies SxProps<Theme>;

/**
 * 종목명 글자 스타일. 모바일(sm 미만)은 화면 폭의 40%까지 쓰고 넘치면 다음 줄로 줄바꿈,
 * 데스크톱(sm 이상)은 한 줄에 `desktopMaxWidth`px까지 보이고 넘치면 말줄임(…)이다.
 * `noWrap` prop 대신 `Typography`의 `sx`에 펼쳐 쓴다.
 */
export function securityNameSx(desktopMaxWidth = 220) {
  return {
    maxWidth: { xs: '40vw', sm: desktopMaxWidth },
    whiteSpace: { xs: 'normal', sm: 'nowrap' },
    overflow: { xs: 'visible', sm: 'hidden' },
    textOverflow: { xs: 'clip', sm: 'ellipsis' },
    wordBreak: { xs: 'keep-all', sm: 'normal' },
    overflowWrap: { xs: 'anywhere', sm: 'normal' },
  } as const satisfies SxProps<Theme>;
}
