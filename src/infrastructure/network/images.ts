import { requestSignal } from '../../app/requests';
const UA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

/** 下载远程图片（5 秒超时：头像是可选项，不能因为 qlogo 慢就把整张卡片拖住） */
export const downloadImage = async (url: string, timeoutMs = 5000, owner = requestSignal()): Promise<Buffer> => {
  const init: RequestInit = { headers: { 'User-Agent': UA }, redirect: 'follow' };
  init.signal = AbortSignal.any([owner, AbortSignal.timeout(timeoutMs)]);
  init.signal.throwIfAborted();
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const limit = 20 * 1024 * 1024;
  if (!res.body || Number(res.headers.get('content-length')) > limit) {
    await res.body?.cancel();
    throw new Error('图片为空或超过 20 MB');
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error('图片超过 20 MB');
    }
    chunks.push(value);
  }
  const buf = Buffer.concat(chunks, size);
  if (!buf.length) throw new Error('图片为空');
  return buf;
};
