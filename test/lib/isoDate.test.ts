import { addIsoDays } from '../../src/lib/isoDate';

describe('addIsoDays', () => {
  it('날짜를 더하고 빼며 달·해 경계와 윤년을 넘는다', () => {
    expect(addIsoDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addIsoDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addIsoDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addIsoDays('2026-11-23', 0)).toBe('2026-11-23');
  });
});
