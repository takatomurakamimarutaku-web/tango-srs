/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { serviceWorkerPlugin } from './scripts/sw-plugin.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

function commitHash(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'unknown';
  }
}

const buildTime = new Date().toISOString();
const commit = commitHash();
const buildId = `${pkg.version}-${commit}-${buildTime}`;

export default defineConfig({
  // GitHub Pages ではリポジトリ名のパスで公開される
  base: '/tango-srs/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(buildTime),
    __COMMIT__: JSON.stringify(commit),
  },
  plugins: [serviceWorkerPlugin(buildId)],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
});
