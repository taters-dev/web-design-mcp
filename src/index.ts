import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { closeBrowser } from './browser.js';
import { loadConfig } from './config.js';
import { createApp, listen } from './http.js';
import { createMcpServer } from './server.js';
import { LocalDiskStorage } from './storage.js';
import type { Server } from 'node:http';

function wantsStdio(argv: string[]): boolean {
  return argv.includes('--stdio') || argv.includes('stdio');
}

async function main(): Promise<void> {
  const config = loadConfig();
  const storage = new LocalDiskStorage(config.dataDir);
  const deps = {
    storage,
    publicBaseUrl: config.publicBaseUrl,
    version: config.version,
    dataDir: config.dataDir,
  };

  if (wantsStdio(process.argv.slice(2))) {
    const server = createMcpServer(deps);
    await server.connect(new StdioServerTransport());
    return;
  }

  const app = createApp({ config, storage });
  const httpServer = await listen(app, config.host, config.port);
  const address = httpServer.address();
  const port = typeof address === 'object' && address ? address.port : config.port;
  console.error(`web-design-mcp ${config.version} listening on http://${config.host}:${port}`);
  console.error(`  mcp      ${config.publicBaseUrl}/mcp`);
  console.error(`  previews ${config.publicBaseUrl}/preview/:id`);
  console.error(`  media    ${config.publicBaseUrl}/media/:filename`);
  if (config.bearerToken) console.error('  auth     bearer token required on /mcp');

  const shutdown = async () => {
    await closeQuietly(httpServer);
    await closeBrowser();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

function closeQuietly(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
