import type { RenderFiles } from '../services/renderer/files';
import { downloadImage } from '../infrastructure/network/images';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

export const decoder = (input: Buffer | string) => sharp(input, { limitInputPixels: 64_000_000, failOn: 'warning' });

export async function validImage(input: Buffer | string, files?: RenderFiles) {
  try {
    const image = decoder(input);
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
