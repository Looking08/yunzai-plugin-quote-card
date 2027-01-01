import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import sharp from 'sharp';

test('缺少 libvips 时仍完整校验背景图片并保留像素预算', async () => {
  const samples = await Promise.all(['jpeg', 'png', 'gif', 'webp'].map(format =>
    sharp({ create: { width: 32, height: 16, channels: 3, background: 'red' } })[format]().toBuffer()
  ));
  let attempts = 0;
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'sharp') {
        attempts++;
        throw new Error('ERR_DLOPEN_FAILED: libvips-cpp.so.8.17.3');
      }
      return next(specifier, context);
    }
  });
  try {
    const { validImage } = await import('../lib/shared/validation.js');
    const pixels = [];
    const files = { reserve: n => pixels.push(n) };
    assert.deepEqual(await Promise.all(samples.map(buf => validImage(buf, files))), [true, true, true, true]);
    assert.deepEqual(pixels, [512, 512, 512, 512]);
    assert.equal(await validImage(samples[1].subarray(0, 40)), false);
    const oversized = Buffer.from(samples[1]);
    oversized.writeUInt32BE(5000000, 16);
    assert.equal(await validImage(oversized, files), false);
    assert.equal(pixels.length, 4);
    assert.equal(await validImage(samples[0]), true);
    assert.equal(attempts, 1);
  } finally {
    hook.deregister();
  }
});
