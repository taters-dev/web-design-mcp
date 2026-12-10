import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  hostHeaderValidation,
  localhostHostValidation,
} from '@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Server } from 'node:http';
import { authFromToken, type AuthProvider } from './auth.js';
import { isLoopbackHost, type Config } from './config.js';
import { createMcpServer, type ServerDeps } from './server.js';
import { mediaKey, previewKey, type Storage } from './storage.js';

export interface HttpDeps {
  config: Config;
  storage: Storage;
  auth?: AuthProvider;
}

const MCP_HEADERS = 'Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID';

export function createApp(deps: HttpDeps): Express {
  const { config, storage } = deps;
  const auth = deps.auth ?? authFromToken(config.bearerToken);
  const app = express();

  if (config.allowedHosts.length > 0) {
    app.use(hostHeaderValidation(config.allowedHosts));
  } else if (isLoopbackHost(config.host)) {
    app.use(localhostHostValidation());
  } else if (!config.bearerToken) {
    console.error(
      'Warning: listening on a public interface without BEARER_TOKEN or ALLOWED_HOSTS. Set BEARER_TOKEN for solo private use.',
    );
  }

  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, name: 'web-design-mcp', version: config.version });
  });

  app.get('/', (_req, res) => {
    res.type('html').send(homePage(config));
  });

  app.get('/preview/:id', async (req, res) => {
    const id = routeParam(req.params.id);
    if (!/^[a-f0-9]{8,32}$/.test(id)) {
      res.status(404).type('text').send('Preview not found');
      return;
    }
    const stored = await storage.get(previewKey(id));
    if (!stored) {
      res.status(404).type('text').send('Preview not found');
      return;
    }
    res.setHeader('content-type', stored.contentType || 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.send(stored.body);
  });

  app.get('/media/:filename', async (req, res) => {
    const filename = routeParam(req.params.filename);
    if (!/^[a-zA-Z0-9._-]+\.(png|mp4)$/.test(filename)) {
      res.status(404).type('text').send('Media not found');
      return;
    }
    const stored = await storage.get(mediaKey(filename));
    if (!stored) {
      res.status(404).type('text').send('Media not found');
      return;
    }
    res.setHeader('content-type', stored.contentType);
    res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    res.send(stored.body);
  });

  app.use('/mcp', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', MCP_HEADERS);
    res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/mcp', (_req, res) => methodNotAllowed(res));
  app.delete('/mcp', (_req, res) => methodNotAllowed(res));

  app.post('/mcp', async (req, res) => {
    const decision = auth.authenticate(req.header('authorization'));
    if (!decision.ok) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      res.status(decision.status).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: decision.message },
        id: null,
      });
      return;
    }
    await handleMcpPost(req, res, {
      storage,
      publicBaseUrl: config.publicBaseUrl,
      version: config.version,
      dataDir: config.dataDir,
    });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = error instanceof Error ? error.message : 'Internal error';
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message }, id: null });
    }
  });

  return app;
}

async function handleMcpPost(req: Request, res: Response, deps: ServerDeps): Promise<void> {
  let server: McpServer | undefined;
  try {
    server = createMcpServer(deps);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server?.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP request failed', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
}

function methodNotAllowed(res: Response): void {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed. This server accepts stateless JSON-RPC POST requests.' },
    id: null,
  });
}

function routeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function homePage(config: Config): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Web Design MCP</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 48px 24px 80px; background: #f4f0e6; color: #1e1a16; font: 18px/1.5 "Source Sans 3", "Segoe UI", sans-serif; }
  main { max-width: 66ch; }
  h1 { font-family: Fraunces, Georgia, serif; font-size: 3.2rem; line-height: 0.98; letter-spacing: -0.03em; font-weight: 560; margin: 0 0 16px; }
  a { color: #6e2f1c; }
  code { font-family: ui-monospace, monospace; font-size: 0.92em; }
</style>
</head>
<body>
<main>
  <h1>Web Design MCP</h1>
  <p>This process serves design tools for an MCP client, plus the previews and media those tools create.</p>
  <p>MCP endpoint: <code>${escapeHtml(config.publicBaseUrl)}/mcp</code></p>
  <p>Previews live at <code>/preview/:id</code>. Screenshots and walkthroughs live at <code>/media/:filename</code>.</p>
  <p><a href="/health">Health</a></p>
</main>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>]/g, (char) => (char === '&' ? '&amp;' : char === '<' ? '&lt;' : '&gt;'));
}

export function listen(app: Express, host: string, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);
    server.once('listening', () => resolve(server));
    server.once('error', reject);
  });
}
