/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import pkg from './package.json' with { type: 'json' };

const LICENCE_FILE = 'licences.md';

/** Short hash of the checked-out commit, with "-dirty" if there are uncommitted changes. */
function commitHash(): string {
  try {
    const hash = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const dirty = execSync('git status --porcelain', { encoding: 'utf8' }).trim() !== '';
    return dirty ? `${hash}-dirty` : hash;
  } catch {
    return 'unknown';
  }
}

/**
 * Moves the licences of the libraries, which Vite collects in a file of their own
 * (build.license), into a comment at the end of the page: the page is the only file we publish.
 */
function licencesInPage(): Plugin {
  return {
    name: 'licences-in-page',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const licences = bundle[LICENCE_FILE];
        const page = bundle['index.html'];
        if (licences?.type !== 'asset' || page?.type !== 'asset') throw new Error('Licences or page not found');
        const text = String(licences.source).trim();
        if (/--!?>/.test(text)) throw new Error('A licence text would end the HTML comment');
        page.source = `${String(page.source).trimEnd()}\n<!--\n${text}\n-->\n`;
        delete bundle[LICENCE_FILE];
      },
    },
  };
}

export default defineConfig({
  plugins: [viteSingleFile(), licencesInPage()],
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __COMMIT__: JSON.stringify(commitHash()),
  },
  build: { target: 'es2022', license: { fileName: LICENCE_FILE } },
  test: { include: ['src/**/*.test.ts'] },
});
