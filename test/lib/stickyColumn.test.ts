import {
  CHECKBOX_COLUMN_WIDTH,
  ROW_HOVER_OVERLAY,
  securityNameSx,
  STICKY_BODY_Z_INDEX,
  STICKY_HEADER_Z_INDEX,
  stickyCellSx,
  stickyCheckboxCellSx,
} from '../../src/lib/stickyColumn';

describe('stickyCellSx', () => {
  it('왼쪽에 고정하고 불투명 배경과 오른쪽 경계선을 둔다', () => {
    const sx = stickyCellSx();
    expect(sx).toMatchObject({
      position: 'sticky',
      left: 0,
      zIndex: STICKY_BODY_Z_INDEX,
      bgcolor: 'background.paper',
      boxShadow: 'inset -1px 0 0 var(--mui-palette-divider)',
    });
  });

  it('행에 마우스를 올리면 고정 칸에도 hover 색을 덮는다', () => {
    expect(stickyCellSx()['.MuiTableRow-hover:hover > &']).toEqual({ backgroundImage: ROW_HOVER_OVERLAY });
  });

  it('헤더 칸은 본문 고정 칸보다 위에 둔다', () => {
    expect(STICKY_HEADER_Z_INDEX).toBeGreaterThan(STICKY_BODY_Z_INDEX);
    expect(stickyCellSx({ header: true }).zIndex).toBe(STICKY_HEADER_Z_INDEX);
  });

  it('앞 열 폭만큼 left를 띄워 둘째 열을 이어 붙이고, 폭을 지정한 앞 열은 폭이 고정된다', () => {
    const first = stickyCellSx({ edge: false, width: 56 });
    const second = stickyCellSx({ left: 56 });
    expect(first['&&']).toEqual({ boxSizing: 'border-box', width: 56, minWidth: 56, maxWidth: 56 });
    expect(first).not.toHaveProperty('boxShadow');
    expect(second.left).toBe(first['&&']?.width);
    expect(second).toHaveProperty('boxShadow');
  });

  it('체크박스·펼침 아이콘 칸은 폭 48에 여백을 줄여 맞추고, 뒤따르는 칸이 그 폭만큼 띄운다', () => {
    const sx = stickyCheckboxCellSx();
    expect(sx['&&']).toMatchObject({ width: CHECKBOX_COLUMN_WIDTH, padding: '0 0 0 4px' });
    expect(sx).not.toHaveProperty('boxShadow');
    expect(stickyCheckboxCellSx({ header: true }).zIndex).toBe(STICKY_HEADER_Z_INDEX);
  });
});

describe('securityNameSx', () => {
  it('모바일은 화면 폭의 30%까지 쓰고 넘치면 줄바꿈한다', () => {
    const sx = securityNameSx();
    expect(sx.maxWidth.xs).toBe('30vw');
    expect(sx.whiteSpace.xs).toBe('normal');
    expect(sx.wordBreak.xs).toBe('keep-all');
    expect(sx.overflowWrap.xs).toBe('anywhere');
  });

  it('데스크톱은 한 줄로 두고 넘치면 말줄임이다 (최대 폭은 바꿀 수 있다)', () => {
    expect(securityNameSx().maxWidth.sm).toBe(220);
    expect(securityNameSx(240).maxWidth.sm).toBe(240);
    const sx = securityNameSx();
    expect(sx.whiteSpace.sm).toBe('nowrap');
    expect(sx.overflow.sm).toBe('hidden');
    expect(sx.textOverflow.sm).toBe('ellipsis');
  });
});
