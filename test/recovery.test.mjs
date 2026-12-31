import test from 'node:test';
import assert from 'node:assert/strict';
import { Picture, BrowserManager, Component, Playwright, Puppeteer, Shotium } from 'jsxp';
import { renderPage, renderPrepared, disposeRenderer, warmupRenderer } from '../lib/services/renderer/index.js';

const ok = Buffer.from('image');
test.afterEach(async () => {
  await disposeRenderer();
  warmupRenderer();
});

test('单个异常不重建共享实例，不重发，不干扰并发任务', async t => {
  const seen = [];
  const shots = t.mock.method(BrowserManager.prototype, 'render', async function (_, options) {
    seen.push(this);
    assert.equal(this.getPreferredEngine(), 'shotium');
    assert.ok(options.timeoutMs > 0 && options.timeoutMs <= 30000);
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.playwright, undefined);
    if (seen.length === 1) throw new Error('all renderers failed');
    return ok;
  });
  await Promise.all([
    assert.rejects(renderPage(null), /生图失败/),
    renderPage(null).then(image => assert.equal(image, ok))
  ]);
  assert.equal(await renderPage(null), ok);
  assert.equal(new Set(seen).size, 1);
  assert.equal(shots.mock.callCount(), 3);
});

test('JSXP 编译超时后仍有可用名额，卡住的引擎关闭不阻塞重载', async t => {
  const schedule = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => schedule(fn, ms >= 2000 ? 50 : ms, ...args));
  const compile = t.mock.method(Component.prototype, 'compile', () => new Promise(() => {}));
  await assert.rejects(renderPage(null), /生图失败/);
  assert.equal(compile.mock.callCount(), 1);
  compile.mock.restore();
  t.mock.method(Shotium.prototype, 'start', async () => true);
  t.mock.method(Shotium.prototype, 'render', async () => ok);
  const stuck = Promise.withResolvers();
  const close = t.mock.method(Shotium.prototype, 'close', () => stuck.promise);
  assert.equal(await renderPage(null), ok);
  await disposeRenderer();
  assert.equal(close.mock.callCount(), 1);
  stuck.resolve();
  warmupRenderer();
  assert.equal(await renderPage(null), ok);
});

test('卸载等待两个运行中的任务，重载不能提前占用空位', async t => {
  const gates = [Promise.withResolvers(), Promise.withResolvers()];
  const started = Promise.withResolvers();
  const order = [];
  t.mock.method(BrowserManager.prototype, 'render', async function () {
    const i = order.length;
    order.push(i);
    if (i === 1) started.resolve();
    if (i < 2) await gates[i].promise;
    return ok;
  });
  const tasks = [renderPage(null), renderPage(null)];
  await started.promise;
  const done = disposeRenderer();
  warmupRenderer();
  const next = renderPage(null);
  gates[1].resolve();
  await tasks[1];
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(order, [0, 1]);
  gates[0].resolve();
  await Promise.all([...tasks, done, next]);
  assert.deepEqual(order, [0, 1, 2]);
});

test('两个独立请求连续失败，冷却时跳过素材准备，恢复后可以出图', async t => {
  let now = 10000;
  t.mock.method(Date, 'now', () => now);
  let calls = 0;
  for (const Engine of [Shotium, Playwright, Puppeteer]) {
    t.mock.method(Engine.prototype, 'start', async () => true);
    t.mock.method(Engine.prototype, 'close', async () => {});
    t.mock.method(Engine.prototype, 'render', async () => {
      if (++calls <= 6) throw Error('Target closed');
      return ok;
    });
  }
  await assert.rejects(renderPage(null), /生图失败/);
  assert.equal(calls, 3);
  await assert.rejects(renderPage(null), /生图失败/);
  await assert.rejects(
    renderPrepared(async () => assert.fail()),
    /暂不可用/
  );
  assert.equal(calls, 6);
  now += 5001;
  assert.equal(await renderPage(null), ok);
});

test('并发任务在队列内准备素材，单次素材错误不会触发浏览器冷却', async t => {
  let active = 0,
    peak = 0;
  t.mock.method(BrowserManager.prototype, 'render', async () => ok);
  await assert.rejects(
    renderPrepared(async () => {
      throw Error('bad input');
    }),
    /bad input/
  );
  await Promise.all(
    Array.from({ length: 12 }, () =>
      renderPrepared(async () => {
        peak = Math.max(peak, ++active);
        await new Promise(resolve => setImmediate(resolve));
        active--;
        return null;
      })
    )
  );
  assert.equal(peak, 2);
});

test('三个渲染引擎均无法启动时每种仅尝试一次，插件不追加重试', async t => {
  const shotium = t.mock.method(Shotium.prototype, 'start', async () => false);
  const primary = t.mock.method(Playwright.prototype, 'start', async () => false);
  const backup = t.mock.method(Puppeteer.prototype, 'start', async () => false);
  const { createElement } = await import('react');
  await assert.rejects(renderPage(createElement('div', null, '测试')), /生图失败/);
  assert.equal(shotium.mock.callCount(), 1);
  assert.equal(primary.mock.callCount(), 1);
  assert.equal(backup.mock.callCount(), 1);
});

test('配置的浏览器不可执行时预热给出诊断', t => {
  const old = process.env.JSXP_EXECUTABLE_PATH;
  const warn = t.mock.method(console, 'warn', () => {});
  try {
    process.env.JSXP_EXECUTABLE_PATH = '/missing/quote-card-browser';
    warmupRenderer();
    assert.ok(warn.mock.calls.some(call => call.arguments[0].includes('JSXP_EXECUTABLE_PATH')));
  } finally {
    if (old === undefined) delete process.env.JSXP_EXECUTABLE_PATH;
    else process.env.JSXP_EXECUTABLE_PATH = old;
  }
});

test('批量预览最多取前 12 张，只截一次，结束后释放快照', async t => {
  const { UploadPreview } = await import('../lib/features/background/preview.js');
  const { readFile, access } = await import('node:fs/promises');
  const sharp = (await import('sharp')).default;
  const sample = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } })
    .png()
    .toBuffer();
  const preview = new UploadPreview();
  let paths;
  const shots = t.mock.method(Picture.prototype, 'screenshotPrepared', async (prepare, options) => {
    const { component } = await prepare(options.signal);
    paths = component.props.children.props.children.map(el => decodeURIComponent(el.props.src));
    assert.equal(paths.length, 12);
    assert.deepEqual(await readFile(paths[0]), sample);
    return ok;
  });
  try {
    for (let i = 0; i < 14; i++) await preview.add(sample);
    assert.equal(preview.count, 12);
    assert.equal(await preview.render(), ok);
    assert.equal(shots.mock.callCount(), 1);
  } finally {
    await preview.dispose();
  }
  for (const file of paths) await assert.rejects(access(file), { code: 'ENOENT' });
});
