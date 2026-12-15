import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fetchArticleContent, fetchLinkMetadata } from './server/metadataEngine.mjs';
import { searchMediaCatalog } from './server/mediaEngine.mjs';

function potionMetadataPlugin(): Plugin {
  return {
    name: 'potion-metadata-middleware',
    configureServer(server) {
      server.middlewares.use('/api/metadata', async (req, res) => {
        const parsed = new URL(req.url || '/', 'http://localhost');
        const target = parsed.searchParams.get('url');
        res.setHeader('Content-Type', 'application/json');
        if (!target) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Missing url parameter' }));
          return;
        }
        try {
          const meta = await fetchLinkMetadata(target);
          res.statusCode = 200;
          res.end(JSON.stringify(meta));
        } catch (err) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Metadata fetch failed',
            })
          );
        }
      });

      server.middlewares.use('/api/article', async (req, res) => {
        const parsed = new URL(req.url || '/', 'http://localhost');
        const target = parsed.searchParams.get('url');
        res.setHeader('Content-Type', 'application/json');
        if (!target) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Missing url parameter' }));
          return;
        }
        try {
          const article = await fetchArticleContent(target);
          res.statusCode = 200;
          res.end(JSON.stringify(article));
        } catch (err) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Article extraction failed',
            })
          );
        }
      });

      server.middlewares.use('/api/media-search', async (req, res) => {
        const parsed = new URL(req.url || '/', 'http://localhost');
        const category = parsed.searchParams.get('category') || 'anime';
        const query = parsed.searchParams.get('q') || '';
        const tmdbKey = req.headers['x-tmdb-key'] ? String(req.headers['x-tmdb-key']) : '';
        const rawgKey = req.headers['x-rawg-key'] ? String(req.headers['x-rawg-key']) : '';
        const googleBooksKey = req.headers['x-gbooks-key'] ? String(req.headers['x-gbooks-key']) : '';

        res.setHeader('Content-Type', 'application/json');
        try {
          const items = await searchMediaCatalog({
            category,
            query,
            apiKeys: { tmdbKey, rawgKey, googleBooksKey },
          });
          res.statusCode = 200;
          res.end(JSON.stringify({ items }));
        } catch (err) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Media search failed',
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), potionMetadataPlugin()],
  base: './',
  server: {
    port: 5179,
    strictPort: true,
    watch: {
      ignored: ['**/release/**', '**/dist/**'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'chrome130',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
