import { requestSignal } from '../../app/requests';
import path from 'node:path';
import fs from 'node:fs/promises';
export const MAX_SLOT = 100;

/** 背景槽位持久化目录（bind mount 到宿主机 ./data，容器重建不丢失） */
export const BG_DIR = path.join(process.cwd(), 'data', 'quote-card', 'backgrounds');

export const THUMB_DIR = path.join(BG_DIR, '.thumbs');
export const ensureBgDir = async () => {
  await fs.mkdir(BG_DIR, { recursive: true });
};

export const findBgFile = async (n: number): Promise<string | null> => {
  try {
    const files = await fs.readdir(BG_DIR);
    const hit = files.find(f => f.startsWith(`custom-${n}.`));
    return hit ? path.join(BG_DIR, hit) : null;
  } catch {
    return null;
  }
};

// 同一槽位的替换必须串行，防止两次跨格式保存互相删掉刚写入的文件。
const pending = new Map<number, Promise<void>>();
export async function withSlot<T>(n: number, work: () => Promise<T>) {
  const task = (pending.get(n) ?? Promise.resolve()).then(work);

  const done = task.then(
    () => undefined,
    () => undefined
  );
  pending.set(n, done);
  try {
    return await task;
  } finally {
    if (pending.get(n) === done) pending.delete(n);
  }
}

export async function invalidateThumb(n: number) {
  const names = await fs.readdir(THUMB_DIR).catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT') return [];
    throw err;
  });
  for (const name of names) if (name.startsWith('custom-' + n + '.')) await fs.rm(path.join(THUMB_DIR, name), { force: true });
}

export const clearBgFile = (n: number) =>
  withSlot(n, async () => {
    await ensureBgDir();
    for (const f of await fs.readdir(BG_DIR)) {
      requestSignal().throwIfAborted();
      if (f.startsWith(`custom-${n}.`)) await fs.unlink(path.join(BG_DIR, f));
    }
    await invalidateThumb(n);
  });

export const listBgSlots = async (): Promise<number[]> => {
  try {
    const files = await fs.readdir(BG_DIR);
    const set = new Set<number>();
    for (const f of files) {
      const m = f.match(/^custom-(\d+)\./);
      if (m && Number(m[1]) >= 1 && Number(m[1]) <= MAX_SLOT) set.add(Number(m[1]));
    }
    return [...set].sort((a, b) => a - b);
  } catch {
    return [];
  }
};
