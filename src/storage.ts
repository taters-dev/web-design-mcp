import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface StoredObject {
  body: Buffer;
  contentType: string;
}

/**
 * Byte store for previews and generated media.
 *
 * LocalDiskStorage writes under a data directory. A Cloudflare R2 or S3
 * implementation can satisfy the same two methods later: tools talk to
 * Storage, and the HTTP layer turns keys into public URLs.
 */
export interface Storage {
  put(key: string, body: Buffer | string, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
}

export function previewKey(id: string): string {
  return `previews/${id}/index.html`;
}

export function mediaKey(filename: string): string {
  return `media/${filename}`;
}

export class LocalDiskStorage implements Storage {
  constructor(private readonly root: string) {}

  async put(key: string, body: Buffer | string, contentType: string): Promise<void> {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
    await writeFile(`${full}.content-type`, contentType, 'utf8');
  }

  async get(key: string): Promise<StoredObject | null> {
    const full = this.resolve(key);
    try {
      const body = await readFile(full);
      let contentType = 'application/octet-stream';
      try {
        contentType = (await readFile(`${full}.content-type`, 'utf8')).trim() || contentType;
      } catch {
        // Older files may not have a sidecar. The route still serves the bytes.
      }
      return { body, contentType };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  private resolve(key: string): string {
    if (!/^[a-zA-Z0-9_./-]+$/.test(key) || key.split('/').includes('..')) {
      throw new Error(`Unsafe storage key: ${key}`);
    }
    const root = path.resolve(this.root);
    const full = path.resolve(root, key);
    if (full !== root && !full.startsWith(root + path.sep)) {
      throw new Error('Storage key escapes the data directory');
    }
    return full;
  }
}

export interface PublicUrls {
  preview(id: string): string;
  media(filename: string): string;
}

export function createPublicUrls(base: string): PublicUrls {
  const root = base.replace(/\/$/, '');
  return {
    preview(id: string) {
      return `${root}/preview/${id}`;
    },
    media(filename: string) {
      return `${root}/media/${filename}`;
    },
  };
}
