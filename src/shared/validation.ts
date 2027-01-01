import type { RenderFiles } from '../services/renderer/files';
import { downloadImage } from '../infrastructure/network/images';
import { readFile } from 'node:fs/promises';
import { imageSize } from 'image-size';
import { decodeFallback } from './fallback';
import { fileURLToPath } from 'node:url';

const limitInputPixels = 64_000_000;
const loadSharp = () => import('sharp').then(module => module.default).catch(() => {
  console.warn('[quote-card] sharp 加载失败，已切换到 WebAssembly 图片校验');
  return null;
});
let native: ReturnType<typeof loadSharp> | undefined;

export async function validImage(input: Buffer | string, files?: RenderFiles) {
  try {
    const sharp = await (native ??= loadSharp());
    if (!sharp) {
      const bytes = typeof input === 'string' ? await readFile(input) : input;
      const { type, width, height } = imageSize(bytes);
      if (!type || !['jpg', 'png', 'gif', 'webp'].includes(type)) return false;
      if (!width || !height || width * height > limitInputPixels) return false;
      if (files) await files.reserve(width * height);
      return await decodeFallback(bytes, width, height);
    }
    const image = sharp(input, { limitInputPixels, failOn: 'warning' });
    const { format, width, height } = await image.metadata();
    if (!['jpeg', 'png', 'gif', 'webp'].includes(format)) return false;
    if (files) await files.reserve(width * height);
    await image.resize(1, 1).raw().toBuffer();
    return true;
  } catch {
    return false;
  }
}

export async function checkedSource(source: string, files: RenderFiles) {
  if (!source) return '';
  try {
    let input: string | Buffer;
    if (source.startsWith('file:')) input = fileURLToPath(source);
    else if (source.startsWith('data:')) {
      const data = /^data:image\/(?:jpe?g|png|webp|gif);base64,/i.exec(source);
      if (!data || source.length > 28_000_000) return '';
      input = Buffer.from(source.slice(data[0].length), 'base64');
    } else if (/^https?:\/\//i.test(source)) input = await downloadImage(source, 5000, files.signal);
    else return '';
    const file = await files.snapshot(input);
    return (await validImage(file, files)) ? encodeURIComponent(file) : '';
  } catch {
    return '';
  }
}
