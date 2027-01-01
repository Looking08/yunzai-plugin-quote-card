import type { RenderFiles } from '../services/renderer/files';
import { downloadImage } from '../infrastructure/network/images';
import { readFile } from 'node:fs/promises';
import { imageSize } from 'image-size';
import { decodeImage } from './decode';
import { fileURLToPath } from 'node:url';

const limitInputPixels = 64_000_000;

export async function validImage(input: Buffer | string, files?: RenderFiles) {
  try {
    const bytes = typeof input === 'string' ? await readFile(input) : input;
    const { type, width, height } = imageSize(bytes);
    if (!type || !['jpg', 'png', 'gif', 'webp'].includes(type)) return false;
    if (!width || !height || width * height > limitInputPixels) return false;
    if (files) await files.reserve(width * height);
    return await decodeImage(bytes, width, height);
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
