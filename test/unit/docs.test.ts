import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as geometry from '../../src/geometry/index.js';
import * as api from '../../src/index.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = /^https:\/\/github\.com\/Vondry\/route-map\/(?:blob|tree)\/main\//;
const files = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** The anchors GitHub gives a file's headings. */
const anchors = (text: string) => [...text.replace(/^```.*?^```/gms, '').matchAll(/^#+ (.+)$/gm)]
  .map(([, heading]) => heading!.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-'));

describe('documentation', () => {
  it('names every function and constant the package exports', () => {
    const docs = files.filter((f) => f.startsWith('docs/')).map(read).join('\n');
    const missing = [...new Set([...Object.keys(api), ...Object.keys(geometry)])].filter((name) => !new RegExp(`\\b${name}\\b`).test(docs));
    expect(missing).toEqual([]);
  });

  it.each(files)('%s: its links to the repository lead somewhere', (file) => {
    const broken = [...read(file).matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link!).filter((link) => {
      const own = REPO.test(link);
      if (!own && /^[a-z]+:/.test(link)) return false; // another site
      const [path, anchor] = link.replace(REPO, '').split('#') as [string, string?];
      const target = path ? resolve(ROOT, own ? '.' : dirname(file), path) : join(ROOT, file);
      return !existsSync(target) || (anchor !== undefined && !anchors(readFileSync(target, 'utf8')).includes(anchor));
    });
    expect(broken).toEqual([]);
  });
});
