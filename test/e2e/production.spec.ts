import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { build, type Rolldown } from 'vite';
import { test, expect } from './offline';

/**
 * The docs' own code, built for production by Vite and served with the docs' own Content-Security-Policy: what the
 * development server of the other tests forgives (a worker that is not in the build) shows here.
 */
const doc = (file: string) => readFileSync(resolve('docs', file), 'utf8');
/** The first code block of a language under a heading. */
const code = (text: string, heading: string, language: string) => text.split(`${heading}\n`)[1]!.match(new RegExp(`\`\`\`${language}\\n([^]*?)\`\`\``))![1]!;
const started = doc('getting-started.md');
const policy = code(doc('privacy-and-csp.md'), '## Content-Security-Policy', '').replace(/^Content-Security-Policy:/, '').replace(/\s+/g, ' ').trim();
const mapLibreMajor = Number(JSON.parse(readFileSync(resolve('node_modules/maplibre-gl/package.json'), 'utf8')).version.split('.')[0]);

const pages = {
  'the quick start': () => {
    const [imports, sets] = code(started, '### Building with Vite', 'ts').split('\n\n') as [string, string];
    const first = code(started, '## The first map', 'ts');
    return `${imports}\n${first.replace('const gpx', `${sets}\nconst gpx`)}`;
  },
  'MapLibre on demand': () => code(started, '## A fast page', 'ts')
    .replace('const lib', "import { fromGpx } from '@tomvondracek/route-map';\nconst data = fromGpx(await (await fetch('/my-route.gpx')).text());\nconst lib"),
};

let server: Server | undefined;
test.afterEach(() => { server?.close(); });

for (const [name, source] of Object.entries(pages)) {
  test(`${name}, as the docs have it, works in a production build under the docs' CSP`, async ({ page, isMobile }) => {
    test.skip(mapLibreMajor < 6, 'MapLibre 5 has its worker inside: there is no file to name');
    test.skip(isMobile, 'the same build');
    // the map's style from the fixtures: the tests are offline
    const entry = source().replace(/\n {2}data(: \w+)?,/, (line) => `${line}\n  styleUrl: '/style.json',`);
    expect(entry).toContain('styleUrl');
    const main = resolve('production-page.ts'); // not a file: its imports are found as from the repository's root
    const { output } = await build({
      configFile: false, logLevel: 'error', root: resolve('.'), publicDir: false,
      resolve: { alias: { '@tomvondracek/route-map/styles.css': resolve('src/styles.css'), '@tomvondracek/route-map': resolve('src/index.ts') } },
      plugins: [{ name: 'the docs', enforce: 'pre', resolveId: (id) => (id === main ? id : null), load: (id) => (id === main ? entry : null) }],
      build: { write: false, target: 'esnext', chunkSizeWarningLimit: 5000, rollupOptions: { input: main } },
    }) as Rolldown.RolldownOutput;
    const chunk = output.find((file): file is Rolldown.OutputChunk => file.type === 'chunk' && file.isEntry)!;
    const styles = (chunk as unknown as { viteMetadata: { importedCss: Set<string> } }).viteMetadata.importedCss;
    const html = `<!doctype html><html lang="en"><head><title>page</title><link rel="stylesheet" href="/page.css">${[...styles].map((css) => `<link rel="stylesheet" href="/${css}">`).join('')}</head>
      <body><div id="map"><div id="placeholder"></div></div><div id="profile"></div><script type="module" src="/${chunk.fileName}"></script></body></html>`;
    const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', gpx: 'application/xml' };
    const file = (path: string): string | Uint8Array => {
      if (path === '/index.html') return html;
      if (path === '/page.css') return '#map { height: 420px }';
      if (path === '/my-route.gpx') return readFileSync('test/fixtures/gpx/route-50.gpx');
      const built = output.find((f) => `/${f.fileName}` === path);
      if (built) return built.type === 'chunk' ? built.code : built.source;
      return readFileSync(resolve('test/fixtures', `.${path}`));
    };
    server = createServer((request, response) => {
      const path = decodeURIComponent(request.url!).replace(/^\/$/, '/index.html');
      try {
        const body = file(path);
        response.writeHead(200, { 'content-type': types[path.split('.').pop()!] ?? 'application/octet-stream', 'content-security-policy': policy }).end(body);
      } catch { response.writeHead(404).end(); }
    });
    const port = await new Promise<number>((done) => { server!.listen(0, '127.0.0.1', () => done((server!.address() as { port: number }).port)); });

    const errors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error' && !/favicon/.test(message.location().url)) errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page.locator('#map')).toHaveAttribute('data-rm-state', /live|error/, { timeout: 20_000 });
    expect(errors).toEqual([]);
    await expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'live');
    await expect(page.locator('#profile [data-part="profile-line"]')).toHaveCount(1);
  });
}
