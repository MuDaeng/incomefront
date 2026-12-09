import { PRIMARY_DARK, PRIMARY_LIGHT, THEME_COLOR, buildWebManifest } from '../../src/lib/brandColors';

describe('brandColors', () => {
  it('primary 색은 #RRGGBB 형식', () => {
    for (const color of [PRIMARY_LIGHT, PRIMARY_DARK, THEME_COLOR]) {
      expect(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('theme-color는 라이트 primary', () => {
    expect(THEME_COLOR).toBe(PRIMARY_LIGHT);
  });

  it('manifest theme_color는 THEME_COLOR', () => {
    const manifest = buildWebManifest();
    expect(manifest.theme_color).toBe(THEME_COLOR);
    expect(manifest.icons.length).toBeGreaterThan(0);
  });
});
