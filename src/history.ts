import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function readHistory<T>(dataDir: string | undefined, filename: string): Promise<T[]> {
  if (!dataDir) return [];
  try {
    const raw = await readFile(path.join(dataDir, filename), 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function writeHistory<T>(dataDir: string | undefined, filename: string, items: T[], limit = 24): Promise<void> {
  if (!dataDir) return;
  await mkdir(dataDir, { recursive: true });
  await writeFile(path.join(dataDir, filename), `${JSON.stringify(items.slice(-limit), null, 2)}\n`, 'utf8');
}
