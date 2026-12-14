// PWA の manifest とアイコンの検証(ホーム画面に追加したときの表示に関わる)。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root));

type Icon = { src: string; sizes: string; type: string; purpose?: string };
const manifest = JSON.parse(read('public/manifest.webmanifest').toString('utf8')) as {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: Icon[];
};

/** PNG の IHDR から幅と高さを読む。 */
function pngSize(buf: Buffer): { w: number; h: number } {
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

describe('manifest.webmanifest', () => {
  it('アプリ名と表示形式', () => {
    expect(manifest.name).toBe('Oboé');
    expect(manifest.short_name).toBe('Oboé');
    expect(manifest.display).toBe('standalone');
  });

  it('URL は相対(GitHub Pages の /tango-srs/ 配下で動く)', () => {
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    for (const icon of manifest.icons) expect(icon.src.startsWith('/')).toBe(false);
  });

  it('192px と 512px のアイコン、マスカブルのアイコンがある', () => {
    const any = manifest.icons.filter((i) => (i.purpose ?? 'any').split(' ').includes('any')).map((i) => i.sizes);
    expect(any).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('アイコンのファイルが存在し、sizes と実際の大きさが一致する', () => {
    for (const icon of manifest.icons) {
      const path = `public/${icon.src}`;
      expect(existsSync(new URL(path, root))).toBe(true);
      expect(icon.type).toBe('image/png');
      const { w, h } = pngSize(read(path));
      expect(`${w}x${h}`).toBe(icon.sizes);
    }
  });
});

describe('index.html', () => {
  const html = read('index.html').toString('utf8');
  it('manifest とアイコンを読み込む', () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('name="apple-mobile-web-app-title" content="Oboé"');
  });

  it('apple-touch-icon は 180px', () => {
    expect(pngSize(read('public/apple-touch-icon.png'))).toEqual({ w: 180, h: 180 });
  });
});
