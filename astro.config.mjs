import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, writeFileSync } from 'node:fs';
import { normalizeDemo, analitica } from './src/data/site.js';

// GitHub Pages (propuesta): SITE_URL=https://<owner>.github.io  PAGES_BASE=/<repo>  (los pone .github/workflows/deploy.yml).
// Dominio propio (POR CONFIRMAR Q1): SITE_URL=https://www.refridi.com.ve y sin PAGES_BASE. Sin SITE_URL no hay canonical,
// og:url ni sitemap absolutos: mejor nada que apuntar a un dominio que nadie confirmó.
const site = process.env.SITE_URL || undefined;
const base = process.env.PAGES_BASE || '/';
// staging (PUBLIC_DEMO): noindex y robots Disallow → sin sitemap (ni canonical, Base.astro)
const demo = normalizeDemo(process.env.PUBLIC_DEMO);

// Cloudflare Web Analytics (analitica() de site.js, el beacon en Base.astro): con el token, la CSP de dist/_headers admite el script del
// beacon y su envío. Sin token (o en la vista previa) _headers sale tal cual. Si la CSP cambia y el reemplazo no encuentra dónde, falla.
const cfCsp = {
  name: 'cf-analytics-csp',
  hooks: {
    'astro:build:done': ({ dir }) => {
      if (!analitica(site && new URL(site))) return;
      const f = new URL('_headers', dir);
      const hosts = { 'script-src': 'https://static.cloudflareinsights.com', 'connect-src': 'https://cloudflareinsights.com' };
      let n = 0; // solo en la línea de la cabecera (los comentarios también nombran las directivas)
      const b = readFileSync(f, 'utf8').replace(/^\s*Content-Security-Policy[\w-]*:.*$/m, (l) =>
        l.replace(/(script-src|connect-src) 'self'/g, (m, d) => (n++, `${m} ${hosts[d]}`)));
      if (n !== 2) throw new Error('cf-analytics-csp: no encontré script-src y connect-src en la CSP de _headers');
      writeFileSync(f, b);
    },
  },
};

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  // fuera del sitemap: la 404, las páginas de resultado del formulario sin JS (/contacto/recibido/, /contacto/no-enviado/) y el panel
  integrations: [...(site && !demo ? [sitemap({ filter: (page) => !/\/(404|contacto\/[^/]+)\/?$/.test(page) && !/\/panel\//.test(page) })] : []), cfCsp],
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // un cacheDir por dev server (VITE_CACHE_DIR=.vite-a1 …) para que varios corran a la vez
  vite: {
    cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
    server: { watch: { ignored: ['**/.shots/**', '**/.vite-*/**'] } }, // perfiles de Chrome de QA y cachés extra inundan el watcher
  },
});
