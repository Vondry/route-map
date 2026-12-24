import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { defineConfig, type Plugin } from 'vite';

// MapLibre 6 is an ES module that finds its worker beside itself (maplibre-gl-worker.mjs): served from node_modules as
// it is. MapLibre 5 is a UMD file with its worker inlined: Vite pre-bundles it, which gives it its ES exports (served as
// it is, it exports nothing). CI runs the e2e tests on both (the `compat` job).
const require = createRequire(import.meta.url);
const mapLibreMajor = Number(JSON.parse(readFileSync(require.resolve('maplibre-gl/package.json'), 'utf8')).version.split('.')[0]);

/** Fills the pages of the server and on-demand examples in, as any server would: the route's pictures and its data. */
const serverExample: Plugin = {
  name: 'server-example',
  async transformIndexHtml(html, { path, server }) {
    if (!server || !/^\/(server|on-demand)\//.test(path)) return html;
    const { profileSvg, routeSvg } = await server.ssrLoadModule(`${import.meta.dirname}/../src/index.ts`) as typeof import('../src/index');
    const data = JSON.parse(readFileSync(`${import.meta.dirname}/../test/fixtures/routes/route-50.json`, 'utf8'));
    return html
      .replace('<!--route-->', () => routeSvg(data, { label: 'The route on a map' }))
      .replace('<!--profile-->', () => profileSvg(data))
      .replace('<!--data-->', () => JSON.stringify(data).replace(/</g, '\\u003c')); // a </script> in a title ends nothing
  },
};

/** The examples, served with the test fixtures at the root (/routes/…, /style.json, /fonts/…). */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [tailwindcss(), serverExample],
  publicDir: '../test/fixtures',
  server: { fs: { allow: ['..'] } },
  optimizeDeps: mapLibreMajor >= 6 ? { exclude: ['maplibre-gl'] } : { include: ['maplibre-gl'] },
});
