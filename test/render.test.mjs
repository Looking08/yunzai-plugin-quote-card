import sharp from 'sharp';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const webp = (buf, width, height) => {
  assert.ok(Buffer.isBuffer(buf) && buf.length > 1024);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.readUInt32LE(4) + 8, buf.length);
  assert.equal(buf.toString('ascii', 8, 16), 'WEBPVP8 ');
  assert.equal(buf.readUInt16LE(26) & 0x3fff, width);
  const h = buf.readUInt16LE(28) & 0x3fff;
  if (height) assert.equal(h, height);
  else assert.ok(h > 200);
  return h;
};

test('真实引擎渲染卡片、帮助和背景列表', async t => {
  const cwd = process.cwd();
  const dir = await mkdtemp(join(tmpdir(), 'quote-card-'));
  process.chdir(dir);
  t.after(async () => {
    process.chdir(cwd);
    await rm(dir, { recursive: true, force: true });
  });
  const renderer = await import('../lib/services/renderer/index.js');
  const { renderQuoteCard } = await import('../lib/features/quote/service.js');
  const { renderResult } = await import('../lib/features/background/result.js');
  const { renderHelp } = await import('../lib/features/help/service.js');
  const bg = await import('../lib/features/background/service.js');
  const { writeSettings } = await import('../lib/app/config.js');
  const asset = await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url));
  await t.test('jsxp', async t => {
    try {
      await renderer.warmupRenderer();
      await bg.saveBg(8, asset);
      assert.deepEqual(await bg.listBgSlots(), [8]);
      const items = await bg.collectBgItems([8]);
      assert.match(items[0].src, /\.thumbs/);
      assert.match(items[0].src, /\.webp$/);
      const bgImage = await bg.pickBackground();
      const options = { text: '测试名言', senderName: '测试', bgImage };
      await writeSettings({ width: 1280, height: 640 });
      webp(await renderQuoteCard(options), 1280, 640);

      await writeSettings({ width: 960, height: 480 });
      webp(await renderQuoteCard(options), 960, 480);
      webp((await renderHelp()).image, 1280);
      webp(await bg.renderBackgroundList(items, 1, true, false), 1280);
      webp(await bg.renderBackgroundList(items, 1, true, true, 1, 1, true), 1280);
      webp(await bg.renderBackgroundList([], 0, false, true), 1280);
      webp((await renderHelp(true)).image, 1280);
      for (const status of ['saved', 'deleted', 'failed']) {
        webp(await renderResult({ status, title: '背景测试', detail: '测试回执' }), 960);
      }
      await writeSettings({ width: 640, height: 960 });
      assert.ok(webp(await renderQuoteCard({ text: '长文排版测试。'.repeat(36), senderName: '测试' }), 640) > 960);
      await t.test('正文和署名中的 url()、路径、百分号按字面显示', async t => {
        const { Picture } = await import('jsxp');
        const draw = Picture.prototype.screenshotPrepared;
        let html;
        t.mock.method(Picture.prototype, 'screenshotPrepared', async function (prepare, config) {
          return draw.call(
            this,
            async signal => {
              const options = await prepare(signal);
              html = await this.component.compile(options, 'local');
              return options;
            },
            config
          );
        });
        const text = 'url(50%) url(/tmp) url(abc%xx)';
        const senderName = 'url(100%)';
        webp(await renderQuoteCard({ text, senderName, bgImage }), 640);
        const visible = html.replaceAll('<!-- -->', '');
        assert.ok(visible.includes(text) && visible.includes(senderName));
        assert.doesNotMatch(html, /data:image\/[^;]+;base64,/);
      });
      await t.test('同时读取只生成一张缩略图，覆盖或删除后旧任务不能回写', async t => {
        const { Picture } = await import('jsxp');
        const draw = Picture.prototype.screenshotPrepared;
        const color = background =>
          sharp({ create: { width: 80, height: 80, channels: 3, background } })
            .png()
            .toBuffer();
        const red = await color('red'),
          blue = await color('blue');
        let calls = 0;
        let mutate;
        t.mock.method(Picture.prototype, 'screenshotPrepared', async function (...args) {
          calls++;
          const buf = await draw.apply(this, args);
          if (mutate) await mutate();
          return buf;
        });
        await bg.saveBg(7, red);
        mutate = () => bg.saveBg(7, blue);
        const stale = await bg.collectBgItems([7]);
        assert.equal(stale[0].src, '');
        mutate = null;
        const lists = await Promise.all(Array.from({ length: 6 }, () => bg.collectBgItems([7])));
        assert.equal(calls, 2);
        const url = lists[0][0].src;
        assert.ok(lists.every(items => items[0].src === url));
        const pixel = await sharp(await readFile(new URL(url)))
          .resize(1, 1)
          .raw()
          .toBuffer();
        assert.ok(pixel[2] > 240 && pixel[0] < 10);
        await bg.saveBg(7, red);
        mutate = () => bg.clearBgFile(7);
        assert.equal((await bg.collectBgItems([7]))[0].src, '');
        assert.equal(await bg.findBgFile(7), null);
        await assert.rejects(readFile(new URL(url)), { code: 'ENOENT' });
      });
      await t.test('损坏图片不覆盖原图，头像和背景恢复默认样式', async () => {
        await assert.rejects(bg.saveBg(8, asset.subarray(0, 64)), /损坏/);
        assert.deepEqual(await readFile(await bg.findBgFile(8)), asset);
        const base = { text: '山中何事？', senderName: '测试' };
        const expected = await renderQuoteCard(base);
        const bad = 'data:image/jpeg;base64,' + asset.subarray(0, 64).toString('base64');
        assert.deepEqual(
          await renderQuoteCard({ ...base, bgImage: bad, avatarUrl: 'file:///missing-quote-avatar.png' }),
          expected
        );
      });
      await t.test('小图长文、多行、宽屏、临界比例和长署名', async () => {
        const render = async (width, height, text, senderName = '测试') => {
          await writeSettings({ width, height });
          return webp(await renderQuoteCard({ text, senderName }), width);
        };
        for (const text of ['春'.repeat(500), 'W'.repeat(500), '🌙春风'.repeat(120)])
          assert.ok((await render(480, 240, text)) > 500);
        const lines = Array.from({ length: 50 }, (_, i) => '第' + (i + 1) + '行').join('\n');
        assert.ok((await render(1280, 640, lines)) > 3800);
        assert.ok((await render(1280, 640, lines, '很长的名字'.repeat(40))) > (await render(1280, 640, lines)));
        for (const width of [1549, 1550]) assert.equal(await render(width, 1000, '山中何事？'), 1000);
        assert.ok((await render(3840, 240, '春风')) >= 1600);
        assert.ok((await render(480, 2160, '春风')) < 1000);
        assert.equal(await render(1280, 640, '春'.repeat(65)), await render(1280, 640, '春'.repeat(66)));
      });
      await t.test('尾行与署名分别改变底部对应区域的像素', async () => {
        await writeSettings({ width: 1280, height: 640 });
        const tail = async (last, author, offset) => {
          const buf = await renderQuoteCard({ text: '春风\n'.repeat(49) + last, senderName: author });
          const height = webp(buf, 1280);
          return sharp(buf)
            .extract({ left: 70, top: height - offset, width: 500, height: 75 })
            .raw()
            .toBuffer();
        };
        const last = await tail('第五十行', '甲', 240);
        assert.ok(!last.equals(await tail('最后一行', '甲', 240)));
        const author = await tail('第五十行', '甲', 130);
        assert.ok(!author.equals(await tail('第五十行', '乙', 130)));
      });
      await t.test('背景位置和适配方式均生效', async () => {
        await writeSettings({ width: 720, height: 1280, backgroundFit: 'cover', backgroundY: 0 });
        const top = await renderQuoteCard(options);
        await writeSettings({ backgroundY: 100 });
        const bottom = await renderQuoteCard(options);
        assert.ok(!top.equals(bottom));
        await writeSettings({ backgroundFit: 'contain' });
        assert.ok(!bottom.equals(await renderQuoteCard(options)));
        await writeSettings({ backgroundFit: 'cover', backgroundY: 50 });
      });
      await t.test('同编号覆盖后 jsxp 立即显示新素材', async () => {
        const before = await renderQuoteCard(options);
        const changed = await sharp(asset).negate().jpeg().toBuffer();
        await bg.saveBg(8, changed);
        assert.ok(!before.equals(await renderQuoteCard(options)));
      });
      await t.test('jsxp 并发任务逐张返回，卸载排空，重载可再次出图', async () => {
        const { default: React } = await import('react');
        const draw = width =>
          renderer.renderPage(
            React.createElement(
              'html',
              null,
              React.createElement(
                'body',
                { style: { width, height: 320, margin: 0, background: '#f8ebdc' } },
                '名言卡片'
              )
            )
          );
        const tasks = Array.from({ length: 10 }, (_, i) => draw(512 + i));
        const results = Promise.allSettled(tasks);
        const done = renderer.disposeRenderer();
        await assert.rejects(draw(900), /已卸载/);
        renderer.warmupRenderer();
        const next = draw(700);
        (await results).forEach((result, i) => {
          if (i < 2) webp(result.value, 512 + i, 320);
          else assert.match(result.reason.message, /已卸载/);
        });
        await done;
        webp(await next, 700, 320);
      });
      await bg.clearBgFile(8);
      assert.deepEqual(await bg.listBgSlots(), []);
    } finally {
      await renderer.disposeRenderer();
    }

    await assert.rejects(renderer.renderPage(null), /已卸载/);
  });
});
