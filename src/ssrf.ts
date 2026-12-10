import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { assertHttpUrl } from './page.js';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.google.com',
  'metadata',
  'instance-data',
]);

/**
 * Public http(s) only. Private, loopback, link-local, and metadata addresses
 * are rejected. A local preview is not a URL: callers pass previewId instead.
 */
export async function assertPublicHttpUrl(value: string): Promise<URL> {
  const url = assertHttpUrl(value);
  if (url.username || url.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }
  const host = hostnameOf(url);
  if (isBlockedHostname(host)) {
    throw new Error(`Blocked host "${host}". Pass previewId to read a page this server already saved.`);
  }
  const addresses = await addressesFor(host);
  for (const address of addresses) {
    if (isBlockedAddress(address)) {
      throw new Error(`Blocked address for "${host}". Pass previewId to read a local preview.`);
    }
  }
  return url;
}

export function isBlockedHostname(host: string): boolean {
  const name = host.trim().toLowerCase().replace(/\.$/, '');
  if (!name) return true;
  if (BLOCKED_HOSTS.has(name)) return true;
  if (name.endsWith('.localhost') || name.endsWith('.local') || name.endsWith('.internal')) return true;
  if (name.endsWith('.localdomain')) return true;
  return false;
}

export function isBlockedAddress(address: string): boolean {
  const ip = unwrapMapped(address.trim().toLowerCase());
  if (!ip) return true;
  if (ip.includes(':')) return isBlockedIpv6(ip);
  return isBlockedIpv4(ip);
}

function hostnameOf(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

async function addressesFor(host: string): Promise<string[]> {
  const literal = literalAddress(host);
  if (literal) return [literal];
  try {
    const records = await lookup(host, { all: true, verbatim: true });
    if (records.length === 0) throw new Error('no addresses');
    return records.map((record) => record.address);
  } catch {
    throw new Error(`Could not resolve "${host}".`);
  }
}

function literalAddress(host: string): string | null {
  if (isIP(host)) return host;
  if (/^\d+$/.test(host)) {
    const value = Number(host);
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) return null;
    return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.');
  }
  return null;
}

function unwrapMapped(address: string): string | null {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  return address;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  if (ip === '::' || ip === '::1') return true;
  const headHex = ip.split('::')[0]?.split(':')[0] ?? '';
  const head = Number.parseInt(headHex || '0', 16);
  if (Number.isNaN(head)) return true;
  if (head >= 0xfe80 && head <= 0xfebf) return true;
  if (head >= 0xfc00 && head <= 0xfdff) return true;
  return false;
}
