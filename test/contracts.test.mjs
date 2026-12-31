import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

const cwd = process.cwd();
const dir = await mkdtemp(join(tmpdir(), 'quote-card-contract-'));
process.chdir(dir);
test.after(async () => {
  (await import('alemonjs')).getConfig().dispose();
  process.chdir(cwd);
  await rm(dir, { recursive: true, force: true });
});

const { default: plugin } = await import('../lib/index.js');
const { registerQuoteCard } = await import('../lib/router.js');
const { resolveQuoted } = await import('../lib/infrastructure/platform/quoted.js');
const { enqueue, openQueue, closeQueue } = await import('../lib/services/renderer/queue.js');
const { koaRouter, responseRouter, expose } = plugin.callback.register();

test('插件注册和群聊、私聊路由', async () => {
  assert.ok(responseRouter);
  const routes = [];
  registerQuoteCard({ res: (match, load) => routes.push({ ...match, load }) });
  assert.equal(routes.length, 6);
  const commands = [
    '名言',
    '名言卡片',
    '名言帮助',
    '名言用法',
    '名言照片列表2',
    '名言添加照片12',
    '名言删除照片1',
    '名言添加说明',
    '名言继续添加',
    '名言取消添加',
    '名言重试' + 'a'.repeat(32)
  ];
  for (const command of commands) {
    const primary = routes.filter(r => r.regular.test('/' + command));
    assert.equal(primary.length, 1, command);
    for (const prefix of ['／', '#', '＃', '!', '！', '']) {
      const matches = routes.filter(r => r.regular.test(prefix + command));
      assert.equal(matches.length, 1, prefix + command);
      assert.equal(matches[0], primary[0]);
    }
  }
  for (const cmd of ['＃名言', '名言帮助', '/名言照片列表', '<attachmentType="image/jpeg">#名言添加照片12', '！名言删除照片1']) {
    const matches = routes.filter(r => r.regular.test(cmd));
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0].events.slice(0, 2), ['message.create', 'private.message.create']);
    assert.equal(matches[0].events.includes('interaction.create'), /名言帮助|名言照片列表|＃名言/.test(cmd));
    assert.equal(typeof (await matches[0].load()).default, 'function');
  }
  for (const cmd of [
    '/帮助',
    '/用法',
    '/照片列表',
    '/添加照片1',
    '/删除照片2',
    '/名言卡片帮助',
    '/名言卡片照片列表',
    '/添加名言照片',
    '/删除名言照片1',
    '//名言',
    '/#名言',
    '#其他插件',
    '今天的名言',
    '名言帮助额外'
  ]) {
    assert.ok(routes.every(r => !r.regular.test(cmd)));
  }
});

test('QQ 官方引用、OneBot 引用和空引用', async () => {
  const expected = { text: '正文', imageUrls: ['image.jpg'], userName: '昵称', userId: '42' };
  const content = {
    replyReferenceId: 'x',
    elements: [
      {
        content: {
          elements: [
            {
              referenceId: 'x',
              text: '正文',
              author: { UserId: '42', UserName: '昵称' },
              attachments: [{ Type: 'image', Url: 'image.jpg' }]
            }
          ]
        }
      }
    ]
  };
  assert.deepEqual(await resolveQuoted({ MessageContent: content }), expected);
  assert.deepEqual(
    await resolveQuoted({ ReplyId: 1 }, async id => {
      assert.equal(id, '1');
      return {
        data: {
          sender: { user_id: 42, card: '昵称' },
          message: [
            { type: 'text', data: { text: '正文' } },
            { type: 'image', data: { url: 'image.jpg' } }
          ]
        }
      };
    }),
    expected
  );
  assert.equal(await resolveQuoted({}), null);
});

test('管理页面与配置接口保持兼容', async () => {
  assert.equal(koaRouter.stack.length, 9);
  const invoke = async (path, method, body) => {
    const route = koaRouter.stack.find(r => r.path === '/api/quote-card/' + path && r.methods.includes(method));
    const ctx = { req: Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []) };
    await route.stack[0](ctx);
    assert.equal(ctx.status, 200);
    return path === 'admin' ? ctx.body : JSON.parse(ctx.body).data;
  };
  assert.equal(await invoke('admin', 'GET'), await readFile(new URL('../frontend/index.html', import.meta.url), 'utf8'));
  const settings = {
    width: 1280,
    height: 640,
    quality: 92,
    backgroundFit: 'cover',
    backgroundX: 50,
    backgroundY: 50,
    privateOnly: false,
    listPublic: true
  };
  assert.deepEqual(await invoke('settings', 'GET'), settings);
  await invoke('settings', 'POST', { width: 100, quality: 105, listPublic: false });
  assert.deepEqual(await invoke('settings', 'GET'), { ...settings, width: 480, quality: 100, listPublic: false });
  const changed = await invoke('settings', 'POST', { backgroundFit: 'contain', backgroundX: -1, backgroundY: 200 });
  assert.equal(changed.backgroundFit, 'contain');
  assert.equal(changed.backgroundX, 0);
  assert.equal(changed.backgroundY, 100);
  for (const mode of [
    { listPublic: false, privateOnly: true },
    { listPublic: false, privateOnly: false },
    { listPublic: true, privateOnly: false }
  ]) {
    await invoke('settings', 'POST', mode);
    const current = await invoke('settings', 'GET');
    assert.equal(current.privateOnly, mode.privateOnly);
    assert.equal(current.listPublic, mode.listPublic);
  }
  assert.ok(await readFile('data/quote-card/settings.json'));
});

test('Expose 九个动作和默认写权限', async () => {
  const [config] = expose.getConfigs();
  assert.equal(config.name, 'quote-card');
  assert.deepEqual(Object.keys(config.actions).sort(), [
    'add_background',
    'delete_background',
    'get_help',
    'get_settings',
    'list_backgrounds',
    'render_card',
    'render_gallery',
    'render_help',
    'set_settings'
  ]);
  for (const key of ['add_background', 'delete_background', 'set_settings']) {
    await assert.rejects(async () => config.actions[key].handler({}, {}), { code: 'FORBIDDEN' });
  }
});

test('失败任务不阻塞队列，卸载排空、重复卸载和重新加载', async () => {
  const order = [];
  const fail = enqueue(async () => {
    order.push(1);
    throw new Error('failed');
  });
  const next = enqueue(async () => {
    order.push(2);
  });
  const close = closeQueue(async () => {
    order.push(3);
  });
  const again = closeQueue(async () => {
    order.push(0);
  });
  await assert.rejects(
    enqueue(async () => {}),
    /已卸载/
  );
  openQueue();
  const reload = enqueue(async () => {
    order.push(4);
  });
  await Promise.all([assert.rejects(fail, /failed/), next, close, again, reload]);
  assert.deepEqual(order, [1, 2, 3, 4]);
});

test('超多换行按像素预算降分辨率，超出安全范围明确拒绝', async () => {
  const { cardSize } = await import('../lib/features/quote/service.js');
  const size = cardSize(3840, 2160, '甲\n'.repeat(200), '测试');
  assert.ok(size.width >= 480 && size.width < 3840);
  assert.throws(() => cardSize(480, 240, '甲\n'.repeat(900), '测试'), /分段/);
});

test('聊天相册只画素材和编号，页码和数量留给气泡', async () => {
  const { default: React } = await import('react');
  const { Component } = await import('jsxp');
  const { default: Gallery } = await import('../lib/img/views/GalleryCard.js');
  const component = React.createElement(Gallery, {
    chat: true,
    canEdit: true,
    total: 37,
    page: 2,
    pages: 4,
    items: [{ slot: 16, src: '', size: '12KB' }]
  });
  const html = await new Component().compile({ component }, 'local');
  assert.match(html, /#16/);
  assert.doesNotMatch(html, /37 张|第 2|管理指令|翻页指令|空闲槽位/);
});
test('自动分配先追加到上限，再从小到大补空位', async () => {
  const { freeSlots } = await import('../lib/features/background/service.js');
  assert.deepEqual(freeSlots([1, 3, 98]).slice(0, 4), [99, 100, 2, 4]);
  assert.deepEqual(freeSlots(Array.from({ length: 100 }, (_, i) => i + 1)), []);
});
