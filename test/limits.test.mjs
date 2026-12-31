import test from 'node:test';
import assert from 'node:assert/strict';
import { Picture, BrowserManager, Playwright, Puppeteer, Shotium } from 'jsxp';
import { renderPage, renderPrepared, disposeRenderer, warmupRenderer } from '../lib/services/renderer/index.js';
const maxWaiting = 20,
  maxWaitMs = 15000;
async function enqueue(task) {
  let result;
  await renderPrepared(async () => {
    result = await task();
    return null;
  });
  return result;
}
function mockDraw(t) {
  return t.mock.method(BrowserManager.prototype, 'render', async () => ok);
}
function failingEngines(t, draw) {
  for (const Engine of [Shotium, Playwright, Puppeteer]) {
    t.mock.method(Engine.prototype, 'start', async () => true);
    t.mock.method(Engine.prototype, 'close', async () => {});
    t.mock.method(Engine.prototype, 'render', draw);
  }
}
import { scoped, stopRequests, startRequests } from '../lib/app/requests.js';
import { downloadImage } from '../lib/infrastructure/network/images.js';
import { offerRetry, takeRetry, clearSessions } from '../lib/services/message/session.js';
import { access } from 'node:fs/promises';

const ok = Buffer.from('image');
const tick = () => new Promise(resolve => setImmediate(resolve));
function faster(t, delay) {
  const schedule = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => schedule(fn, ms === delay ? 25 : ms, ...args));
}
test.afterEach(async () => {
  startRequests();
  clearSessions();
  await disposeRenderer();
  warmupRenderer();
});

test('两个执行名额和二十个排队名额，溢出请求不准备素材', async t => {
  mockDraw(t);
  const gate = Promise.withResolvers();
  const current = Array.from({ length: 2 }, () => enqueue(() => gate.promise));
  const queued = Array.from({ length: maxWaiting }, (_, i) => enqueue(async () => i));
  await assert.rejects(
    renderPrepared(async () => assert.fail()),
    /队列已满/
  );
  gate.resolve();
  await Promise.all(current);
  assert.deepEqual(
    await Promise.all(queued),
    Array.from({ length: 20 }, (_, i) => i)
  );
});

test('排队超时释放名额且迟到任务不会启动', async t => {
  mockDraw(t);
  faster(t, maxWaitMs);
  const gate = Promise.withResolvers();
  const active = [enqueue(() => gate.promise), enqueue(() => gate.promise)];
  await assert.rejects(
    enqueue(async () => assert.fail()),
    /排队超时/
  );
  gate.resolve();
  await Promise.all(active);
  assert.equal(await enqueue(async () => 42), 42);
});

test('卸载取消待执行请求，限制排空时间，迟到的旧结果不污染新队列', async t => {
  mockDraw(t);
  faster(t, 3000);
  const gate = Promise.withResolvers();
  const active = [enqueue(() => gate.promise), enqueue(() => gate.promise)];
  const waiting = enqueue(async () => assert.fail());
  const stopped = Promise.all([...active, waiting].map(p => assert.rejects(p, /已卸载/)));
  await disposeRenderer();
  await stopped;
  warmupRenderer();
  assert.equal(await enqueue(async () => 1), 1);
  gate.resolve();
  await tick();
  assert.equal(await enqueue(async () => 2), 2);
});

test('素材准备超时清理临时文件，不出图也不触发冷却', async t => {
  faster(t, 10000);
  const shots = mockDraw(t);
  let file;
  await assert.rejects(
    renderPrepared(async files => {
      file = await files.snapshot(Buffer.from('snapshot'));
      return new Promise(() => {});
    }),
    /素材准备超时/
  );
  await assert.rejects(access(file), { code: 'ENOENT' });
  assert.equal(shots.mock.callCount(), 0);
  assert.equal(await renderPage(null), ok);
});

test('累加背景与画布像素，大图串行且失败释放额度', async t => {
  mockDraw(t);
  let active = 0,
    peak = 0;
  const draw = fail =>
    renderPrepared(async files => {
      await files.reserve(7_000_000);
      await files.reserve(6_000_000);
      peak = Math.max(peak, ++active);
      await tick();
      active--;
      if (fail) throw Error('bad asset');
      return null;
    });
  await Promise.all([assert.rejects(draw(true), /bad asset/), draw(false), draw(false)]);
  assert.equal(peak, 1);
});

test('SDK 隔离断连引擎，素材跨越冷却边界也不能穿透，恢复后重新出图', async t => {
  let now = 100;
  t.mock.method(Date, 'now', () => now);
  const gate = Promise.withResolvers();
  let calls = 0;
  failingEngines(t, async () => {
    if (++calls <= 6) throw Error('Target closed');
    return ok;
  });
  const delayed = renderPrepared(() => gate.promise);
  for (let i = 0; i < 2; i++) await assert.rejects(renderPage(null), /生图失败/);
  gate.resolve(null);
  await assert.rejects(delayed, /暂不可用|生图失败/);
  assert.equal(calls, 6);
  now += 5001;
  assert.equal(await renderPage(null), ok);
  assert.equal(calls, 7);
});

test('慢请求成功不再按耗时丢弃健康实例', async t => {
  let time = 0;
  t.mock.method(performance, 'now', () => time);
  const seen = new Set();
  t.mock.method(BrowserManager.prototype, 'render', async function () {
    seen.add(this);
    time += 21100;
    return ok;
  });
  await Promise.all([renderPage(null), renderPage(null)]);
  assert.equal(await renderPage(null), ok);
  assert.equal(seen.size, 1);
});

test('旧请求跨重载不能继续截图或创建重试会话', async t => {
  const shots = mockDraw(t);
  const gate = Promise.withResolvers();
  const event = { IsPrivate: true, UserId: '1', BotId: '2', Platform: 'qq-bot' };
  const old = scoped(async () => {
    await gate.promise;
    assert.equal(
      offerRetry(event, async () => {}),
      undefined
    );
    await assert.rejects(renderPage(null), /已卸载/);
  })();
  stopRequests();
  await disposeRenderer();
  startRequests();
  warmupRenderer();
  gate.resolve();
  await old;
  assert.equal(shots.mock.callCount(), 0);
  const cmd = offerRetry(event, async () => {});
  assert.ok(takeRetry(event, cmd.slice(-32)));
});

test('卸载中断下载，旧任务不得恢复下载', async t => {
  const started = Promise.withResolvers();
  t.mock.method(
    globalThis,
    'fetch',
    (_, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
        started.resolve();
      })
  );
  const task = scoped(() => downloadImage('https://example.invalid/img'))();
  await started.promise;
  stopRequests();
  await assert.rejects(task, /已卸载/);
});

test('卸载与重载交错，等待上一轮关闭的过期请求不能进入新 SDK', async t => {
  const gate = Promise.withResolvers();
  const close = t.mock.method(Picture.prototype, 'close', () => gate.promise);
  mockDraw(t);
  await renderPage(null);
  const first = disposeRenderer();
  warmupRenderer();
  const skipped = assert.rejects(
    enqueue(async () => assert.fail()),
    /已卸载/
  );
  const second = disposeRenderer();
  warmupRenderer();
  const next = enqueue(async () => 3);
  gate.resolve();
  await Promise.all([first, skipped, second]);
  assert.equal(await next, 3);
  assert.equal(close.mock.callCount(), 2);
});

test('失败探测继续冷却，恢复后正常双并发', async t => {
  let now = 10000,
    attempts = 0;
  t.mock.method(Date, 'now', () => now);
  failingEngines(t, async () => {
    if (++attempts <= 9) throw Error('Protocol error');
    return ok;
  });
  for (let i = 0; i < 2; i++) await assert.rejects(renderPage(null), /生图失败/);
  now += 5001;
  await assert.rejects(renderPage(null), /生图失败/);
  await assert.rejects(renderPage(null), /暂不可用/);
  now += 5001;
  assert.equal(await renderPage(null), ok);
  assert.deepEqual(await Promise.all([renderPage(null), renderPage(null)]), [ok, ok]);
});

test('旧名言在读取配置时卸载，不能跨重载入队', async t => {
  const { renderQuoteCard } = await import('../lib/features/quote/service.js');
  const shots = mockDraw(t);
  const rejected = assert.rejects(renderQuoteCard({ text: '旧请求', senderName: '作者' }), /已卸载/);
  await disposeRenderer();
  warmupRenderer();
  await rejected;
  assert.equal(shots.mock.callCount(), 0);
});

test('SDK 队列按等待素材字节限制拒绝请求，旧任务只释放自己的资源', async t => {
  mockDraw(t);
  const gate = Promise.withResolvers();
  const first = [enqueue(() => gate.promise), enqueue(() => gate.promise)];
  const waiting = renderPrepared(async () => null, 92, { waitingBytes: 64 * 1024 * 1024 });
  await assert.rejects(
    renderPrepared(async () => assert.fail(), 92, { waitingBytes: 1 }),
    /队列已满/
  );
  gate.resolve();
  await Promise.all([...first, waiting]);
  assert.equal(await renderPage(null), ok);
});

test('重载等待期间也只有 2 个执行名额和 20 个排队名额', async t => {
  const gate = Promise.withResolvers();
  const close = t.mock.method(Picture.prototype, 'close', () => gate.promise);
  mockDraw(t);
  await renderPage(null);
  const done = disposeRenderer();
  warmupRenderer();
  let started = 0;
  const jobs = Array.from({ length: 22 }, () => enqueue(async () => ++started));
  try {
    await assert.rejects(
      enqueue(async () => assert.fail()),
      /队列已满/
    );
    assert.equal(started, 0);
  } finally {
    gate.resolve();
    close.mock.restore();
    await done;
    await Promise.all(jobs);
  }
  assert.equal(started, 22);
});

test('名言素材估算与截图参数直接传给独立 JSXP 实例', async t => {
  const { renderQuoteCard } = await import('../lib/features/quote/service.js');
  const draw = t.mock.method(Picture.prototype, 'screenshotPrepared', async function (_, config) {
    assert.equal(this.scheduler.concurrency, 2);
    assert.equal(this.scheduler.maxWaiting, 20);
    assert.equal(this.scheduler.queueTimeoutMs, 15000);
    assert.equal(config.selector, 'body');
    assert.equal(config.timeoutMs, 30000);
    assert.equal(config.waitingBytes, Buffer.byteLength('汉字作者file:///demo.png'));
    assert.ok(Number.isSafeInteger(config.pixels) && config.pixels > 0);
    assert.equal(config.screenshot.type, undefined);
    return ok;
  });
  assert.equal(await renderQuoteCard({ text: '汉字', senderName: '作者', bgImage: 'file:///demo.png' }), ok);
  assert.equal(draw.mock.callCount(), 1);
});
