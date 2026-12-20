/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import lock from './package-lock.json' with { type: 'json' };
import pkg from './package.json' with { type: 'json' };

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
 * The licences of this app and of every library in the page, as a comment at its end.
 * They require their notices to be part of every copy, but minifying removes them.
 */
function licences(): Plugin {
  const licenceOf = (name: string, dir: string) => {
    const file = fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
    if (!file) throw new Error(`No licence file in ${dir}`);
    return `${name}\n\n${fs.readFileSync(`${dir}/${file}`, 'utf8').trim()}`;
  };
  return {
    name: 'licences',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const libraries = Object.entries(lock.packages as Record<string, { version?: string; dev?: boolean }>)
          .filter(([dir, p]) => dir !== '' && !p.dev)
          .map(([dir, p]) => licenceOf(`${dir.split('node_modules/').at(-1)} ${p.version}`, dir));
        const text = [licenceOf(pkg.name, '.'), ...libraries].join(`\n\n${'='.repeat(70)}\n\n`);
        if (/--!?>/.test(text)) throw new Error('A licence text would end the HTML comment');
        return html.replace(/<\/html>\s*$/, () => `</html>\n<!--\nLicences\n\n${text}\n-->\n`);
      },
    },
  };
}

export default defineConfig({
  plugins: [viteSingleFile(), licences()],
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __COMMIT__: JSON.stringify(commitHash()),
  },
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.ts'] },
});
