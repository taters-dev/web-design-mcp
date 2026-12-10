import path from 'node:path';

export interface Config {
  host: string;
  port: number;
  dataDir: string;
  /** Unset means /mcp is open. Set for solo private use. */
  bearerToken?: string;
  /** Hostnames allowed by DNS-rebinding protection. Empty uses the loopback defaults when bound to localhost. */
  allowedHosts: string[];
  publicBaseUrl: string;
  version: string;
}

const VERSION = '1.1.0';

function cleanToken(value: string | undefined): string | undefined {
  const token = value?.trim();
  return token ? token : undefined;
}

/**
 * Runtime configuration from the environment.
 * PUBLIC_BASE_URL is what preview and media links use, so set it to the
 * hostname a browser can open when the bind address is 0.0.0.0.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const host = env.HOST?.trim() || '127.0.0.1';
  const port = Number(env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be an integer from 0 to 65535, received ${env.PORT}`);
  }
  const dataDir = path.resolve(env.DATA_DIR?.trim() || path.join(process.cwd(), 'data'));
  const publicHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  const publicBaseUrl = (env.PUBLIC_BASE_URL?.trim() || `http://${publicHost}:${port}`).replace(/\/$/, '');
  const allowedHosts = (env.ALLOWED_HOSTS ?? '')
    .split(',')
    .map((hostName) => hostName.trim())
    .filter(Boolean);
  return {
    host,
    port,
    dataDir,
    bearerToken: cleanToken(env.BEARER_TOKEN),
    allowedHosts,
    publicBaseUrl,
    version: VERSION,
  };
}

export function isLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}
