import { parentPort } from 'node:worker_threads';
import Vips from 'wasm-vips';

const vips = await Vips();
vips.concurrency(2);
parentPort.on('message', ({ bytes, width, height }) => {
  let image;
  try {
    image = vips.Image.newFromBuffer(bytes, '', { fail_on: 'warning' });
    if (image.width !== width || image.height !== height) throw new Error('图片尺寸不一致');
    // 强制解码整张图片，截断的文件也可能有合法的头部。
    image.avg();
    parentPort.postMessage(true);
  } catch {
    parentPort.postMessage(false);
  } finally {
    image?.delete();
  }
});
