import { requestSignal } from './requests';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';

export type CardSettings = {
  /** 卡片输出宽度（像素） */
  width: number;
  /** 卡片输出高度（像素） */
  height: number;
  /** JPEG 质量 60~100 */
  quality: number;
  backgroundFit: 'cover' | 'contain';
  backgroundX: number;
  backgroundY: number;
  /** /名言照片列表 是否允许所有人查看（false 则仅主人） */
  listPublic: boolean;
  privateOnly: boolean;
};

const DEFAULT_SETTINGS: CardSettings = {
  width: 1280,
  height: 640,
  quality: 92,
  backgroundFit: 'cover',
  backgroundX: 50,
  backgroundY: 50,
  privateOnly: false,
  listPublic: true
};

const SETTINGS_FILE = path.join(process.cwd(), 'data', 'quote-card', 'settings.json');

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const toBool = (value: unknown, fallback: boolean) => {
  return value === undefined ? fallback : value === true;
};

/** 归一化，防止写入非法值 */
export const normalizeSettings = (input: Partial<CardSettings> = {}, base: CardSettings = DEFAULT_SETTINGS): CardSettings => ({
  width: clampInt(input.width ?? base.width, 480, 3840, base.width),
  height: clampInt(input.height ?? base.height, 240, 2160, base.height),
  quality: clampInt(input.quality ?? base.quality, 60, 100, base.quality),
  backgroundFit: input.backgroundFit === 'contain' || input.backgroundFit === 'cover' ? input.backgroundFit : base.backgroundFit,
  backgroundX: clampInt(input.backgroundX ?? base.backgroundX, 0, 100, base.backgroundX),
  backgroundY: clampInt(input.backgroundY ?? base.backgroundY, 0, 100, base.backgroundY),
  listPublic: input.privateOnly === true ? false : toBool(input.listPublic, base.listPublic),
  privateOnly: input.privateOnly === true || (input.listPublic !== true && toBool(input.privateOnly, base.privateOnly))
});

// 仅在首次使用、文件尚未创建时使用公开默认值。
let configured = false;
export const readSettings = async (): Promise<CardSettings> => {
  try {
    const raw = await fs.readFile(SETTINGS_FILE, 'utf8');
    configured = true;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      typeof parsed.listPublic !== 'boolean' ||
      (parsed.privateOnly !== undefined && typeof parsed.privateOnly !== 'boolean')
    )
      throw new Error('无效设置');
    return normalizeSettings(parsed, { ...DEFAULT_SETTINGS, listPublic: false });
  } catch (error) {
    if (!configured && (error as NodeJS.ErrnoException).code === 'ENOENT') return { ...DEFAULT_SETTINGS };
    configured = true;
    logger.warn('[名言卡片] 设置不可读，自定义背景仅限主人私聊');
    return { ...DEFAULT_SETTINGS, listPublic: false, privateOnly: true };
  }
};

// 同一进程内串行合并补丁，读取方只会看到完整版本。
let writes = Promise.resolve();
export const writeSettings = (patch: Partial<CardSettings>): Promise<CardSettings> => {
  const task = writes.then(async () => {
    const next = normalizeSettings(patch, await readSettings());
    await fs.mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
    const tmp = SETTINGS_FILE + '.' + randomUUID();
    try {
      await fs.writeFile(tmp, JSON.stringify(next, null, 2), { flag: 'wx', mode: 0o600 });
      requestSignal().throwIfAborted();
      await fs.rename(tmp, SETTINGS_FILE);
      configured = true;
      return next;
    } finally {
      await fs.rm(tmp, { force: true });
    }
  });
  writes = task.then(
    () => undefined,
    () => undefined
  );
  return task;
};

export const DEFAULT_CARD_SETTINGS = DEFAULT_SETTINGS;
