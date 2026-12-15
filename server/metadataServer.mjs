/**
 * Standalone lightweight Metadata Backend Server for Potion Webapp deployments.
 * Run via: `node server/metadataServer.mjs` (default port 4179).
 */
import http from 'node:http';
import { fetchLinkMetadata } from './metadataEngine.mjs';

const PORT = Number(process.env.POTION_META_PORT || 4179);

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsed = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (parsed.pathname === '/api/metadata' && req.method === 'GET') {
    const target = parsed.searchParams.get('url');
    if (!target) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing url parameter' }));
      return;
    }
    try {
      const meta = await fetchLinkMetadata(target);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(meta));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to fetch metadata' }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Potion metadata server running at http://127.0.0.1:${PORT}/api/metadata`);
});
