import type { RenderFiles } from '../services/renderer/files';
import { downloadImage } from '../infrastructure/network/images';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

export const decoder = (input: Buffer | string) => sharp(input, { limitInputPixels: 64_000_000, failOn: 'warning' });

export async function validImage(input: Buffer | string) {
  try {
    const image = decoder(input);
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'gif', 'webp'].includes(format)) return false;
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
    } else if (/^https?:\/\//i.test(source)) input = await downloadImage(source,5000,files.signal);
    else return '';
    const file = await files.snapshot(input);
    const {width,height}=await decoder(file).metadata();
    await files.reserve(width*height);
    return (await validImage(file)) ? encodeURIComponent(file) : '';
  } catch {
    return '';
  }
}
