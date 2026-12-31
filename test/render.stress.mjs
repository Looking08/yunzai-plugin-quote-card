import './memory.mjs';
import { createHash } from 'node:crypto';
import { Picture, Playwright, Shotium } from 'jsxp';
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import React from 'react';
import sharp from 'sharp';

test('真实 JSXP 混合并发 100 张及 20 轮卸载重载', { timeout: 240000 }, async t => {
  const cwd = process.cwd();
  const dir = await mkdtemp(join(tmpdir(), 'quote-stress-'));
  process.chdir(dir);
  t.after(async () => {
    process.chdir(cwd);
    await rm(dir, { recursive: true, force: true });
  });
  const renderer = await import('../lib/services/renderer/index.js');
  const { renderQuoteCard } = await import('../lib/features/quote/service.js');
  const { writeSettings } = await import('../lib/app/config.js');
  const file = join(dir, 'large.jpg');
  await sharp({ create: { width: 4096, height: 3072, channels: 3, background: '#eeeecc' } })
    .jpeg()
    .toFile(file);
  const bgImage = pathToFileURL(file).href;
  await writeSettings({ width: 1920, height: 960 });
  const draw = width =>
    renderer.renderPage(
      React.createElement(
        'html',
        null,
        React.createElement('body', { style: { width, height: 240, margin: 0 } }, '名言 ' + width)
      )
    );
  try {
    const hashes = new Set();
    for (let offset = 0; offset < 100; offset += 10)
      await Promise.all(
        Array.from({ length: 10 }, async (_, slot) => {
          const i = offset + slot;
          const card = i % 5 === 0;
          const image = card
            ? await renderQuoteCard({ text: '山川与风月 ' + i, senderName: '测试', bgImage })
            : await draw(512 + i);
          const info = await sharp(image).metadata();
          assert.equal(info.format, 'webp');
          assert.equal(info.width, card ? 1920 : 512 + i);
          if (card) hashes.add(createHash('sha256').update(image).digest('hex'));
        })
      );
    assert.equal(hashes.size, 20);
    for (let i = 0; i < 20; i++) {
      await renderer.disposeRenderer();
      renderer.warmupRenderer();
      assert.equal((await sharp(await draw(640 + i)).metadata()).width, 640 + i);
    }
    t.diagnostic('Node peak RSS ' + Math.round(process.resourceUsage().maxRSS / 1024) + ' MiB');
  } finally {
    await renderer.disposeRenderer();
  }
});

test('真实 JSXP 创建页面失败切换备用引擎，后续恢复主引擎并处理断开', { timeout: 90000 }, async t => {
  const original = Playwright.prototype.start;
  let inject = true,
    browser;
  t.mock.method(Playwright.prototype, 'start', async function () {
    const started = await original.call(this);
    if (!started) return false;
    browser = this.browser;
    const newContext = browser.newContext.bind(browser);
    t.mock.method(browser, 'newContext', async (...args) => {
      const context = await newContext(...args);
      if (inject) {
        inject = false;
        t.mock.method(context, 'newPage', async () => {
          throw Error('injected newPage failure');
        });
      }
      return context;
    });
    return true;
  });
  const picture = new Picture({ timeout: 15000 }, 'playwright');
  const draw = async engine => {
    const image = await picture.screenshot(
      { component: React.createElement('body', { style: { width: 600, margin: 0 } }, '名言') },
      { selector: 'body', screenshot: { type: 'jpeg' }, playwright: { maxContextPoolSize: 1 } }
    );
    assert.equal(picture.getEngine(), engine);
    assert.equal((await sharp(image).metadata()).width, 600);
  };
  try {
    await draw('puppeteer');
    await draw('playwright');
    await browser.close();
    await draw('playwright');
  } finally {
    await picture.dispose();
  }
});

test('双并发降级和主引擎的长文、头像、背景、帮助、相册和上传预览布局一致', { timeout: 120000 }, async t => {
  const renderer = await import('../lib/services/renderer/index.js');
  const { default: Quote } = await import('../lib/img/views/QuoteCard.js');
  const { default: Help } = await import('../lib/img/views/HelpCard.js');
  const { default: Gallery } = await import('../lib/img/views/GalleryCard.js');
  const { UploadPreview } = await import('../lib/features/background/preview.js');
  const { fileURLToPath } = await import('node:url');
  const { readFile } = await import('node:fs/promises');
  const file = fileURLToPath(new URL('../lib/assets/help-bg.jpg', import.meta.url));
  const src = encodeURIComponent(file);
  const preview = new UploadPreview();
  for (let i = 0; i < 5; i++) await preview.add(await readFile(file));
  const tasks = [
    ...['山川', '日月'].map(
      senderName => () =>
        renderer.renderPage(
          React.createElement(Quote, {
            width: 1920,
            height: 960,
            text: '测试长文'.repeat(60) + senderName,
            senderName,
            avatar: src,
            bgImage: src
          })
        )
    ),
    () => renderer.renderPage(React.createElement(Help, { master: true, version: '1.1.6', listPublic: true })),
    () =>
      renderer.renderPage(
        React.createElement(Gallery, {
          items: Array.from({ length: 12 }, (_, i) => ({ slot: i + 1, src, size: '100KB' })),
          total: 12
        })
      ),
    () => preview.render(),
    () =>
      renderer.renderPage(
        React.createElement(Quote, {
          width: 480,
          height: 960,
          text: '行尾测试\n'.repeat(48) + '最后一行',
          senderName: '完整署名'
        })
      )
  ];
  async function compare(a, b) {
    const left = await sharp(a).metadata(),
      right = await sharp(b).metadata();
    assert.equal(left.width, right.width);
    assert.ok(left.height === right.height, JSON.stringify([left.height, right.height]));
    const pixels = buf => sharp(buf).resize(120, 240, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    const [x, y] = await Promise.all([pixels(a), pixels(b)]);
    for (let offset = 0; offset < x.length; offset += x.length / 4) {
      const region = x.subarray(offset, offset + x.length / 4);
      const error = region.reduce((sum, v, i) => sum + Math.abs(v - y[offset + i]), 0) / region.length;
      assert.ok(error < 6, '分区像素平均差 ' + error);
    }
  }
  try {
    renderer.warmupRenderer();
    const baseline = await Promise.all(tasks.map(draw => draw()));
    const failed = t.mock.method(Shotium.prototype, 'render', async () => {
      throw Error('Target closed');
    });
    const backup = t.mock.method(Playwright.prototype, 'render');
    const fallback = await Promise.all(tasks.map(draw => draw()));
    assert.equal(failed.mock.callCount(), 2);
    assert.equal(backup.mock.callCount(), tasks.length);
    for (let i = 0; i < tasks.length; i++) await compare(baseline[i], fallback[i]);
    assert.ok(!fallback[0].equals(fallback[1]));
  } finally {
    await renderer.disposeRenderer();
    await preview.dispose();
  }
});

test('连续五轮满队列，真实出图并发峰值为 2，过载请求不执行素材回调', { timeout: 120000 }, async t => {
  const renderer = await import('../lib/services/renderer/index.js');
  renderer.warmupRenderer();
  let peak = 0,
    completed = 0,
    active = 0;
  const draw = Shotium.prototype.render;
  t.mock.method(Shotium.prototype, 'render', async function (...args) {
    peak = Math.max(peak, ++active);
    try {
      return await draw.apply(this, args);
    } finally {
      active--;
    }
  });
  try {
    for (let round = 0; round < 5; round++) {
      const jobs = Array.from({ length: 22 }, (_, i) =>
        renderer.renderPage(
          React.createElement(
            'html',
            null,
            React.createElement('body', { style: { margin: 0, width: 320 + i, height: 160 } }, '名言 ' + round)
          )
        )
      );
      const overflow = renderer.renderPrepared(async () => assert.fail('溢出不应准备素材'));
      await Promise.all([
        assert.rejects(overflow, /队列已满/),
        ...jobs.map(async (job, i) => {
          const info = await sharp(await job).metadata();
          assert.deepEqual([info.format, info.width, info.height], ['webp', 320 + i, 160]);
          completed++;
        })
      ]);
    }
    assert.deepEqual([peak, active, completed], [2, 0, 110]);
  } finally {
    await renderer.disposeRenderer();
  }
});
