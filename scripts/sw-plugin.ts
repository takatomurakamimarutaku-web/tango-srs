// ビルド後に dist/ のファイル一覧からプリキャッシュ付きの sw.js を生成する Vite プラグイン。
// sw.js の中身はビルドごとに変わる(BUILD_ID)ため、ブラウザが新しい版を検知できる。
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

export function serviceWorkerPlugin(buildId: string): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'tango-srs-sw',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    closeBundle() {
      const outDir = join(config.root, config.build.outDir);
      const files = listFiles(outDir)
        .map((f) => relative(outDir, f).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
      const sw = template
        .replace('__BUILD_ID__', JSON.stringify(buildId))
        .replace('__PRECACHE__', JSON.stringify(files, null, 2));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}
