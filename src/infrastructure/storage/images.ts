import path from 'node:path';
import fs from 'node:fs/promises';
import { EXT_MIME } from '../../shared/images';
/** 本地文件转 data URL（渲染时内嵌，避免 file:// 被拦） */
export const fileToDataUrl = async (file: string): Promise<string> => {
  try {
    const buf = await fs.readFile(file);
    const ext = path.extname(file).slice(1).toLowerCase();
    const mime = EXT_MIME[ext] ?? 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
};
