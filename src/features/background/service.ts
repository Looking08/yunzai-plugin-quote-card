import { requestSignal } from '../../app/requests';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  withSlot,
  invalidateThumb,
  MAX_SLOT,
  BG_DIR,
  THUMB_DIR,
  ensureBgDir,
  findBgFile,
  listBgSlots
} from '../../infrastructure/storage/backgrounds';
import { detectType } from '../../shared/images';
import { validImage } from '../../shared/validation';
import { createHash, randomUUID } from 'node:crypto';
import { previewTile } from './preview';
import React from 'react';
import ListPage from '../../img/views/GalleryCard';
import { renderPrepared } from '../../services/renderer';

export const MAX_PREVIEW = 12;
export { MAX_SLOT, clearBgFile, findBgFile, listBgSlots } from '../../infrastructure/storage/backgrounds';
export function freeSlots(slots: number[]) {
  const used = new Set(slots);
  const max = Math.max(0, ...slots);
  return Array.from({ length: MAX_SLOT }, (_, i) => ((max + i) % MAX_SLOT) + 1).filter(n => !used.has(n));
}

// 自动分配与保存串行执行，显式写入仍由槽位锁保护。
let allocation = Promise.resolve();
export function appendBg(buf: Buffer) {
  const task = allocation.then(async () => {
    const candidates = freeSlots(await listBgSlots());
    for (const slot of candidates) {
      try {
        const type = await saveBg(slot, buf, false);
        return { slot, type };
      } catch (error) {
        if (!(error instanceof OccupiedSlot)) throw error;
      }
    }
    throw new Error('背景槽位已满');
  });
  allocation = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}
class OccupiedSlot extends Error {}
export const saveBg = async (n: number, buf: Buffer, overwrite = true) => {
  if (!(await validImage(buf))) throw new Error('背景图片损坏或格式不受支持');
  return withSlot(n, async () => {
    if (!overwrite && (await findBgFile(n))) throw new OccupiedSlot('槽位已被占用');
    return replaceBackground(n, buf);
  });
};
const replaceBackground = async (n: number, buf: Buffer) => {
  const type = detectType(buf);
  await ensureBgDir();

  const target = path.join(BG_DIR, `custom-${n}.${type.ext}`);
  const tmp = path.join(BG_DIR, randomUUID());
  try {
    await fs.writeFile(tmp, buf, { flag: 'wx' });
    requestSignal().throwIfAborted();
    await fs.rename(tmp, target);
    for (const name of await fs.readdir(BG_DIR)) {
      if (name.startsWith('custom-' + n + '.') && name !== path.basename(target))
        await fs.rm(path.join(BG_DIR, name), { force: true });
    }
    await invalidateThumb(n).catch(() => console.warn('[名言卡片] 清理旧缩略图失败'));
  } finally {
    await fs.rm(tmp, { force: true });
  }
  return type;
};

// 只传递源文件地址，渲染前读取最新内容，避免复用旧版背景。
export const pickBackground = async (): Promise<string> => {
  try {
    const slots = await listBgSlots();
    if (!slots.length) return '';
    const pick = slots[Math.floor(Math.random() * slots.length)];
    const file = await findBgFile(pick);
    if (!file) return '';
    return pathToFileURL(file).href;
  } catch (err) {
    logger.error(`[名言卡片] 加载背景失败: ${(err as Error).message}`);
    return '';
  }
};

/** 缩略图最长边：列表页每格只有 275px 高，喂原图纯属浪费 */
const THUMB_WIDTH = 480;

async function version(file: string) {
  const { dev, ino, size, mtimeNs, ctimeNs } = await fs.stat(file, { bigint: true });
  return createHash('sha256').update([file, dev, ino, size, mtimeNs, ctimeNs].join(':')).digest('hex');
}

const building = new Map<string, Promise<string | null>>();
async function ensureThumb(slot: number, file: string) {
  const id = await version(file);
  const out = path.join(THUMB_DIR, `custom-${slot}.${id}.webp`);
  const existing = building.get(out);
  if (existing) return existing;
  const task = (async () => {
    if (await validImage(out)) return out;
    const buf = await previewTile(file, THUMB_WIDTH);
    return withSlot(slot, async () => {
      if ((await findBgFile(slot)) !== file || (await version(file)) !== id) return null;
      await fs.mkdir(THUMB_DIR, { recursive: true });
      const tmp = path.join(THUMB_DIR, randomUUID());
      try {
        await fs.writeFile(tmp, buf, { flag: 'wx' });
        requestSignal().throwIfAborted();
        await invalidateThumb(slot);
        requestSignal().throwIfAborted();
        await fs.rename(tmp, out);
        return out;
      } finally {
        await fs.rm(tmp, { force: true });
      }
    });
  })();
  building.set(out, task);
  try {
    return await task;
  } finally {
    building.delete(out);
  }
}

/** 列表页条目：槽位 + 图片地址 + 体积文案 */
export type BgListItem = {
  slot: number;
  src: string;
  size: string;
};

/** 按槽位顺序读取背景图，供列表页渲染 */
export const collectBgItems = async (slots: number[]): Promise<BgListItem[]> => {
  const items: BgListItem[] = [];
  for (const slot of slots) {
    requestSignal().throwIfAborted();
    const file = await findBgFile(slot);
    if (!file) continue;
    // 优先用缩略图：原图动辄十几 MB、几千像素，5 张就能把渲染拖到 30s 以上
    const thumb = await ensureThumb(slot, file).catch(() => null);
    const src = thumb ? pathToFileURL(thumb).href : '';
    let size = '';
    try {
      const stat = await fs.stat(file);
      size = stat.size >= 1024 * 1024 ? `${(stat.size / 1024 / 1024).toFixed(1)}MB` : `${Math.round(stat.size / 1024)}KB`;
    } catch {
      size = '';
    }
    items.push({ slot, src, size });
  }
  return items;
};

export const renderBackgroundList = async (
  items: BgListItem[],
  total: number,
  listPublic: boolean,
  canEdit: boolean,
  page = 1,
  pages = 1,
  chat = false
) => {
  return renderPrepared(async files => {
    const snapshots = await Promise.all(
      items.map(async item => {
        if (!item.src.startsWith('file:')) return item;
        const src = await files
          .snapshot(fileURLToPath(item.src))
          .then(encodeURIComponent)
          .catch(() => '');
        return { ...item, src };
      })
    );
    if (items.length && !snapshots.some(item => item.src)) throw new Error('背景预览暂不可用，请重试');
    return React.createElement(ListPage, { items: snapshots, total, listPublic, canEdit, page, pages, chat });
  }, 90);
};
