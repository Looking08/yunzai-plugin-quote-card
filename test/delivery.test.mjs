import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const cwd = process.cwd();
const dir = await mkdtemp(join(tmpdir(), 'quote-delivery-'));
process.chdir(dir);
const { createTestApp } = await import('alemonjs/testing');
const { createResult, ResultCode, getConfig } = await import('alemonjs');
const { handleFrameworkAction } = await import(
  new URL('./framework-actions.js', import.meta.resolve('@alemonjs/qq-bot'))
);
const { default: plugin } = await import('../lib/index.js');
const { sendCard } = await import('../lib/services/message/cardReply.js');
const { writeSettings } = await import('../lib/app/config.js');
const { galleryPage } = await import('../lib/features/background/actions.js');
const { parseSlot, parseExplicitSlot } = await import('../lib/infrastructure/platform/quoted.js');
const { buttonLayout } = await import('../lib/services/message/buttonLayout.js');
const { disposeRenderer } = await import('../lib/services/renderer/index.js');
const app = createTestApp();
test.after(async () => {
  await app.dispose();
  await disposeRenderer();
  getConfig().dispose();
  process.chdir(cwd);
  await rm(dir, { recursive: true, force: true });
});

const uploads = [],
  requests = [];
let failure;
const upload = async (_, body) => {
  uploads.push(Buffer.from(body.file_data, 'base64').toString('ascii', 8, 12));
  return { file_info: 'local-image' };
};
const post = target => async (_, body) => {
  requests.push({ target, body });
  return { id: 'local-message' };
};
const client = {
  postRichMediaByGroup: upload,
  postRichMediaByUser: upload,
  groupOpenMessages: post('group'),
  usersOpenMessages: post('private')
};
app.actions.on('media.resource.capabilities', () => [
  createResult(ResultCode.Ok, 'test', {
    usages: { message: { available: true, upload: true, scope: 'conversation' } }
  })
]);
app.actions.on('message.send', request => {
  const { event, params } = request.payload;
  if (event.Platform !== 'qq-bot') return [createResult(ResultCode.Ok, 'test', { id: 'local' })];
  if (event.name.includes('interaction')) {
    assert.equal(params.eventId, event.EventId || event.MessageId);
    assert.equal(params.replyId, undefined);
  } else assert.equal(params.replyId, event.MessageId);
  if (failure) {
    const result = failure;
    failure = null;
    return Array.isArray(result) ? result : [result];
  }
  return handleFrameworkAction(client, request, 'test-bot');
});
const messages = run =>
  run.actions.filter(a => a.name === 'message.send').map(a => a.request.payload.params.format.map(n => n.type));
const commands = body => body.keyboard.content.rows.flatMap(row => row.buttons.map(b => b.action.data));
const dispatch = async (factory, text, overrides = {}, platform = 'qq-bot') => {
  await app.clock.advance(1200);
  const event = app.events[factory]({ text, platform }, overrides);
  const run = await app.dispatch(event);
  assert.deepEqual(
    run.errors.map(e => String(e)),
    []
  );
  return messages(run);
};

test.before(async () => {
  await app.mount(plugin, {}, 'alemonjs-quote-card');
  const asset = await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url));
  await mkdir('data/quote-card/backgrounds', { recursive: true });
  await writeFile('data/quote-card/backgrounds/custom-1.jpg', asset);
});
test.beforeEach(async () => {
  failure = undefined;
  requests.length = uploads.length = 0;
  await writeSettings({ listPublic: true });
});

test('按钮布局、跨页槽位和附件标签', () => {
  const buttons = [
    ['名言帮助', '/名言帮助'],
    ['背景列表', '/名言照片列表'],
    ['帮助', '/名言帮助'],
    ['使用说明', '/名言用法']
  ];
  assert.deepEqual(
    buttonLayout([buttons]).map(r => r.length),
    [2, 1]
  );
  const page = galleryPage(
    Array.from({ length: 100 }, (_, i) => i + 1),
    9,
    false
  );
  assert.deepEqual(page.slots, [97, 98, 99, 100]);
  assert.deepEqual(
    page.actions.flat().map(b => b[1]),
    ['/名言照片列表8', '/名言帮助']
  );
  assert.equal(parseSlot('/名言删除照片12<attachmentIndex=0>'), 12);
  assert.equal(parseSlot('/名言删除照片0'), 0);
  assert.equal(parseExplicitSlot('/名言添加照片12<attachmentIndex=0>'), 12);
});

test('QQ 群和私聊各自只投递一条图片键盘消息', async () => {
  const quote = {
    MessageContent: { replyReferenceId: '1', elements: [{ referenceId: '1', text: '测试名言', userName: '作者' }] }
  };
  for (const mode of ['group', 'private']) {
    for (const [text, expected] of [
      ['/名言', ['/名言帮助', '/名言照片列表']],
      ['/名言帮助', ['/名言用法', '/名言照片列表']],
      ['/名言照片列表', ['/名言帮助']]
    ]) {
      assert.deepEqual(await dispatch(mode + 'Message', text, quote), [
        text === '/名言照片列表' ? ['Image', 'Text', 'BT.group'] : ['Image', 'BT.group']
      ]);
      assert.deepEqual(uploads.splice(0), ['WEBP']);
      assert.equal(requests.length, 1);
      const { target, body } = requests.pop();
      assert.equal(target, mode);
      assert.equal(body.msg_type, 7);
      assert.equal(body.media.file_info, 'local-image');
      assert.ok(body.msg_id);
      if (text === '/名言照片列表') assert.match(body.content, /共 1 张背景 · 第 1\/1 页/);
      else assert.ok(!body.content?.trim());
      assert.deepEqual(commands(body), expected);
    }
  }
});

test('点击导航、非公开权限与 OneBot 纯图', async () => {
  await writeSettings({ listPublic: false });
  assert.deepEqual(await dispatch('interaction', '/名言照片列表'), []);
  assert.deepEqual(await dispatch('interaction', '/名言用法'), [['Text', 'BT.group']]);
  assert.deepEqual(commands(requests.pop().body), ['/名言帮助']);
  assert.deepEqual(await dispatch('groupMessage', '/名言帮助', {}, 'onebot'), [['Image']]);
  assert.deepEqual(await dispatch('privateMessage', '/名言照片列表', { IsMaster: true }), [
    ['Image', 'Text', 'BT.group']
  ]);
  assert.deepEqual(commands(requests.pop().body), ['/名言帮助', '/名言继续添加']);
});

test('出图失败保留按钮，明确拒绝时降级，未知回执不重发', async () => {
  const run = async image => {
    await app.clock.advance(1200);
    const result = await app.runHandler(
      e => sendCard(e, image, [[['帮助', '/名言帮助']]], '备用'),
      app.events.groupMessage({ platform: 'qq-bot' })
    );
    assert.deepEqual(result.errors.map(String), []);
    return messages(result);
  };
  await run(Promise.resolve(false));
  assert.deepEqual(commands(requests.pop().body), ['/名言帮助']);
  failure = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } };
  await run(Buffer.from([255, 216]));
  const body = requests.pop().body;
  assert.equal(body.media.file_info, 'local-image');
  assert.equal(body.keyboard, undefined);
  assert.equal(body.content.trim(), '/名言帮助');
  failure = { code: ResultCode.Fail, message: 'timeout' };
  assert.deepEqual(await run(Buffer.from([255, 216])), [['Image', 'BT.group']]);
  assert.equal(requests.length, 0);
});

test('私聊交互可翻页，执行管理指令会重新检查身份', async () => {
  await writeSettings({ listPublic: false });
  const file = 'data/quote-card/backgrounds/custom-';
  // 只读取第二页，前 12 个占位槽无需重复保存图片。
  for (let n = 2; n <= 12; n++) await writeFile(file + n + '.jpg', '');
  await writeFile(file + '25.jpg', await readFile(file + '1.jpg'));
  await app.clock.advance(1200);
  const event = app.events.interaction(
    { private: true, platform: 'qq-bot', text: '/名言照片列表2' },
    { IsMaster: true }
  );
  const result = await app.dispatch(event);
  assert.deepEqual(result.errors.map(String), []);
  const { target, body } = requests.pop();
  assert.equal(target, 'private');
  assert.equal(body.event_id, event.MessageId);
  assert.equal(body.msg_id, undefined);
  assert.equal(body.msg_type, 7);
  assert.deepEqual(commands(body), ['/名言照片列表1', '/名言帮助', '/名言继续添加']);
  assert.deepEqual(await dispatch('interaction', '/名言添加说明'), []);
  assert.deepEqual(await dispatch('groupMessage', '/名言删除照片25'), [['Text', 'BT.group']]);
  assert.match(requests.pop().body.content, /只有主人/);
  assert.deepEqual(await dispatch('groupMessage', '/名言删除照片25', { IsMaster: true }), [['Text', 'BT.group']]);
  assert.deepEqual(commands(requests.pop().body), ['/名言照片列表', '/名言继续添加']);
  await assert.rejects(readFile(file + '25.jpg'), { code: 'ENOENT' });
});

test('主人添加背景和继续添加指引，普通用户不能写入', async () => {
  const asset = await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url));
  const media = [{ Type: 'image', Url: 'data:image/jpeg;base64,' + asset.toString('base64') }];
  await dispatch('groupMessage', '/名言添加照片89', { MessageMedia: media });
  assert.match(requests.pop().body.content, /只有主人/);
  await assert.rejects(readFile('data/quote-card/backgrounds/custom-89.jpg'), { code: 'ENOENT' });
  await dispatch('groupMessage', '/名言添加照片89<attachmentIndex=0>', { MessageMedia: media, IsMaster: true });
  const added = requests.pop().body;
  assert.deepEqual(commands(added), ['/名言继续添加', '/名言照片列表']);
  assert.match(added.content, /已保存编号 89/);
  assert.equal(added.media.file_info, 'local-image');
  assert.ok((await readFile('data/quote-card/backgrounds/custom-89.jpg')).equals(asset));
  await dispatch('interaction', '/名言添加说明', { IsMaster: true });
  assert.match(requests.pop().body.content, /名言添加照片/);
});

test('配置损坏时保护聊天与 Expose，修复后并发更新不丢失', async () => {
  const { readSettings } = await import('../lib/app/config.js');
  const [config] = plugin.callback.register().expose.getConfigs();
  const file = 'data/quote-card/settings.json';
  for (const data of ['{', 'null', '{}', '{"listPublic":"false"}']) {
    await writeFile(file, data);
    assert.equal((await readSettings()).listPublic, false);
    assert.equal((await readSettings()).privateOnly, true);
    assert.deepEqual(await dispatch('groupMessage', '/名言照片列表'), []);
    for (const name of ['render_gallery', 'list_backgrounds']) {
      await assert.rejects(config.actions[name].handler({}, { IsMaster: true }), { code: 'FORBIDDEN' });
    }
  }
  await Promise.all([writeSettings({ width: 800 }), writeSettings({ quality: 81 })]);
  assert.deepEqual(await readSettings(), {
    width: 800,
    height: 640,
    quality: 81,
    backgroundFit: 'cover',
    backgroundX: 50,
    backgroundY: 50,
    privateOnly: true,
    listPublic: false
  });
  await writeSettings({ width: 1280, quality: 92, listPublic: true });
  for (const name of ['list_backgrounds', 'render_gallery']) {
    const result = await config.actions[name].handler({ page: 2 }, {});
    assert.equal(result.status, 'success');
    const { page, pages, shown, total } = JSON.parse(result.data);
    assert.equal(page, 2);
    assert.equal(pages, 2);
    assert.equal(shown, total - 12);
  }
  const long = await config.actions.render_card.handler({ text: '春'.repeat(500) }, {});
  assert.equal(long.status, 'success');
  assert.ok(JSON.parse(long.data).height > 640);
  await assert.rejects(config.actions.render_card.handler({ text: '测试', avatarUrl: 'file:///tmp/test.png' }, {}), {
    code: 'INVALID_INPUT'
  });
});

test('包含投递凭据时不重复发送，拒绝与超时分开处理', async () => {
  for (const field of ['id', 'message_id', 'messageId', 'MessageId']) {
    failure = {
      code: ResultCode.Fail,
      data: { [field]: 'sent' },
      media: { stage: 'send', rejectedBeforeDelivery: true, reason: 'MESSAGE_COMBINATION_UNSUPPORTED' }
    };
    assert.deepEqual(await dispatch('groupMessage', '/名言用法'), [['Text', 'BT.group']]);
  }
  assert.equal(requests.length, 0);
  failure = {
    code: ResultCode.Fail,
    media: { stage: 'send', reason: 'MESSAGE_COMBINATION_UNSUPPORTED', failure: { code: 40001, message: 'timeout' } }
  };
  assert.deepEqual(await dispatch('groupMessage', '/名言用法'), [['Text', 'BT.group']]);
  assert.equal(requests.length, 0);
});

test('等待图片只消费同用户同群的一条图片，支持取消与撤权', async () => {
  const asset = await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url));
  const image = {
    IsMaster: true,
    MessageMedia: [{ Type: 'image', Url: 'data:image/jpeg;base64,' + asset.toString('base64') }]
  };
  const begin = async () => {
    await dispatch('interaction', '/名言继续添加', { IsMaster: true, EventId: 'click-id' });
    const { body } = requests.pop();
    assert.equal(body.event_id, 'click-id');
    assert.equal(body.msg_id, undefined);
    assert.deepEqual(commands(body), ['/名言取消添加']);
  };
  await begin();
  assert.deepEqual(await dispatch('groupMessage', '', { ...image, UserId: 'different' }), []);
  assert.deepEqual(await dispatch('groupMessage', '', { ...image, ChannelId: 'elsewhere' }), []);
  assert.deepEqual(await dispatch('groupMessage', '其他插件命令', image), []);
  assert.deepEqual(await dispatch('groupMessage', '<attachmentIndex=0>', image), [['Image', 'Text', 'BT.group']]);
  assert.equal(requests.pop().body.msg_type, 7);
  assert.deepEqual(await dispatch('groupMessage', '', image), []);
  await begin();
  await dispatch('groupMessage', '/名言取消添加', { IsMaster: true });
  assert.deepEqual(await dispatch('groupMessage', '', image), []);
  await begin();
  assert.deepEqual(await dispatch('groupMessage', '<attachmentIndex=0>', { ...image, IsMaster: false }), []);
  assert.deepEqual(await dispatch('groupMessage', '<attachmentIndex=0>', image), []);
  await begin();
  assert.deepEqual(await dispatch('groupMessage', '', image), [['Image', 'Text', 'BT.group']]);
});

test('名言出图失败可以原地重试，跨人点击和重复点击均无效', async () => {
  const { warmupRenderer } = await import('../lib/services/renderer/index.js');
  await disposeRenderer();
  try {
    await dispatch('groupMessage', '/名言', {
      MessageContent: { replyReferenceId: 'x', elements: [{ referenceId: 'x', userName: '作者', text: '可重试测试' }] }
    });
  } finally {
    await warmupRenderer();
  }
  const retry = commands(requests.pop().body)[0];
  assert.match(retry, /^\/名言重试[a-f0-9]{32}$/);
  await dispatch('interaction', retry, { UserId: 'different' });
  assert.match(requests.pop().body.content, /失效/);
  await dispatch('interaction', retry);
  assert.equal(requests.pop().body.msg_type, 7);
  await dispatch('interaction', retry);
  assert.match(requests.pop().body.content, /失效/);
});

test('空回执或混合回执不会触发二次发送', async () => {
  const denied = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } };
  for (const results of [[], [denied, { code: ResultCode.Ok, data: { id: 'sent' } }]]) {
    failure = results;
    assert.deepEqual(await dispatch('groupMessage', '/名言用法'), [['Text', 'BT.group']]);
    assert.equal(requests.length, 0);
  }
});

test('缺少删除编号不会删除一号，管理按钮只给主人', async () => {
  const path = 'data/quote-card/backgrounds/custom-1.jpg';
  const before = await readFile(path);
  await dispatch('groupMessage', '/名言删除照片', { IsMaster: true });
  assert.deepEqual(commands(requests.pop().body), ['/名言照片列表']);
  assert.ok(before.equals(await readFile(path)));
  for (const cmd of ['/名言添加说明', '/名言继续添加', '/名言取消添加'])
    assert.deepEqual(await dispatch('interaction', cmd), []);
  await dispatch('groupMessage', '/名言帮助', { IsMaster: true });
  assert.deepEqual(commands(requests.pop().body), ['/名言用法', '/名言照片列表', '/名言添加说明', '/名言继续添加']);
  await dispatch('groupMessage', '/名言');
  assert.deepEqual(commands(requests.pop().body), ['/名言用法', '/名言帮助']);
});

test('私聊批量添加只预览保存成功的图片，覆盖与失败分别反馈', async t => {
  const { Picture } = await import('jsxp');
  const shots = t.mock.method(Picture.prototype, 'screenshotPrepared');
  const sharp = (await import('sharp')).default;
  const media = async background => ({
    Type: 'image',
    Url:
      'data:image/png;base64,' +
      (
        await sharp({ create: { width: 24, height: 20, channels: 3, background } })
          .png()
          .toBuffer()
      ).toString('base64')
  });
  const red = await media('red'),
    blue = await media('blue'),
    bad = { Type: 'image', Url: 'data:image/jpeg;base64,YmFk' };
  const send = (...MessageMedia) => dispatch('privateMessage', '/名言添加照片94', { IsMaster: true, MessageMedia });
  const original = client.postRichMediaByUser;
  let preview;
  client.postRichMediaByUser = async (_, body) => {
    preview = Buffer.from(body.file_data, 'base64');
    return original(_, body);
  };
  try {
    assert.deepEqual(await send(red, bad, blue), [['Image', 'Text', 'BT.group']]);
    assert.equal(shots.mock.callCount(), 1);
    assert.equal(requests.length, 1);
    const { body } = requests.pop();
    assert.match(body.content, /94、96/);
    assert.match(body.content, /第 2 张保存失败/);
    assert.ok(body.media && body.keyboard);
    const pixels = await sharp(preview).resize(2, 1, { fit: 'fill' }).raw().toBuffer();
    assert.ok(pixels[0] > pixels[2] && pixels[5] > pixels[3]);
    await send(blue);
    assert.match(requests.pop().body.content, /替换编号 94/);
    assert.deepEqual(await send(bad), [['Text', 'BT.group']]);
    assert.match(requests.pop().body.content, /保存失败/);
    assert.equal(uploads.length, 2);
    await assert.rejects(readFile('data/quote-card/backgrounds/custom-95.jpg'), { code: 'ENOENT' });
  } finally {
    client.postRichMediaByUser = original;
  }
});

test('相册组合消息明确拒绝时仅补发一份状态和指令，OneBot 不附键盘', async () => {
  assert.deepEqual(await dispatch('groupMessage', '/名言照片列表', {}, 'onebot'), [['Image', 'Text']]);
  failure = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } };
  assert.deepEqual(await dispatch('groupMessage', '/名言照片列表'), [
    ['Image', 'Text', 'BT.group'],
    ['Image', 'Text']
  ]);
  const { body } = requests.pop();
  assert.equal(body.keyboard, undefined);
  assert.equal(body.content.match(/张背景/g)?.length, 1);
  assert.match(body.content, /\/名言帮助/);
  assert.doesNotMatch(body.content, /空闲槽位|继续添加|背景编号/);
  failure = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'UPLOAD_FAILED' } };
  await dispatch('privateMessage', '/名言照片列表');
  assert.match(requests.pop().body.content, /背景编号/);
});

test('空相册直接发文本，主人和普通用户操作不同', async () => {
  const { rename } = await import('node:fs/promises');
  const dir = 'data/quote-card/backgrounds';
  await rename(dir, dir + '.test');
  try {
    for (const IsMaster of [false, true]) {
      assert.deepEqual(await dispatch('groupMessage', '/名言照片列表', { IsMaster }), [['Text', 'BT.group']]);
      const { body } = requests.pop();
      assert.match(body.content, /默认插画/);
      assert.deepEqual(commands(body), IsMaster ? ['/名言继续添加', '/名言添加说明'] : ['/名言帮助']);
    }
    assert.equal(uploads.length, 0);
  } finally {
    await rename(dir + '.test', dir);
  }
});

test('相册渲染失败返回页码、编号和重试按钮', async () => {
  const { warmupRenderer } = await import('../lib/services/renderer/index.js');
  await disposeRenderer();
  try {
    assert.deepEqual(await dispatch('privateMessage', '/名言照片列表2', { IsMaster: true }), [['Text', 'BT.group']]);
    const { body } = requests.pop();
    assert.match(body.content, /第 2\/2 页/);
    assert.match(body.content, /剩余 \d+ 个空闲槽位/);
    assert.match(body.content, /背景编号/);
    assert.equal(commands(body)[0], '/名言照片列表2');
  } finally {
    await warmupRenderer();
  }
});

test('权限在渲染或重试期间变化时，停止发送相册和编号', async () => {
  for (const allowed of [0, 1]) {
    let checks = 0;
    failure = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } };
    const run = await app.runHandler(
      e =>
        sendCard(e, Buffer.from([255, 216]), [[['帮助', '/名言帮助']]], '保密编号', {
          caption: '相册',
          canSend: async () => ++checks <= allowed
        }),
      app.events.groupMessage({ platform: 'qq-bot' })
    );
    assert.deepEqual(run.errors.map(String), []);
    assert.equal(messages(run).length, allowed);
    assert.equal(requests.length, 0);
  }
});

const owner = { IsMaster: true };
const mediaFor = async () => ({
  Type: 'image',
  Url:
    'data:image/jpeg;base64,' +
    (await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url))).toString('base64')
});
for (const [label, result] of [
  [
    '明确拒绝',
    { code: ResultCode.Fail, media: { stage: 'send', rejectedBeforeDelivery: true, reason: 'PERMISSION_DENIED' } }
  ],
  ['超时', { code: ResultCode.Fail, message: 'timeout' }],
  ['空回执', []],
  ['混合回执', [{ code: ResultCode.Ok }, { code: ResultCode.Fail }]]
]) {
  test('等待提示' + label + '不接收下一条普通图片', async () => {
    failure = result;
    await dispatch('interaction', '/名言继续添加', owner);
    assert.deepEqual(await dispatch('groupMessage', '', { ...owner, MessageMedia: [await mediaFor()] }), []);
  });
}
test('撤权时取消后，恢复主人身份不再接收图片', async () => {
  await dispatch('interaction', '/名言继续添加', owner);
  await dispatch('interaction', '/名言取消添加', { IsMaster: false });
  assert.deepEqual(await dispatch('groupMessage', '', { ...owner, MessageMedia: [await mediaFor()] }), []);
});
test('非公开 Expose 帮助不返回编号、数量和列表入口', async () => {
  await writeSettings({ listPublic: false });
  const [config] = plugin.callback.register().expose.getConfigs();
  const result = await config.actions.get_help.handler({}, {});
  assert.equal(result.status, 'success');
  assert.equal(JSON.parse(result.data).slots, undefined);
  assert.doesNotMatch(result.text, /背景 \d+ 张|名言照片列表/);
});
test('非公开 Expose 显式选图先检查权限，不区分是否存在', async () => {
  await writeSettings({ listPublic: false });
  const [config] = plugin.callback.register().expose.getConfigs();
  for (const background of [1, 100])
    await assert.rejects(config.actions.render_card.handler({ text: '测试', background }, {}), { code: 'FORBIDDEN' });
});
test('仅主人私聊模式阻止群聊预览及写入，允许主人私聊', async () => {
  await writeSettings({ privateOnly: true });
  assert.deepEqual(await dispatch('groupMessage', '/名言照片列表', owner), []);
  assert.deepEqual(await dispatch('privateMessage', '/名言照片列表'), []);
  await dispatch('groupMessage', '/名言添加照片97', { ...owner, MessageMedia: [await mediaFor()] });
  assert.match(requests.pop().body.content, /私聊/);
  await assert.rejects(readFile('data/quote-card/backgrounds/custom-97.jpg'), { code: 'ENOENT' });
  await dispatch('groupMessage', '/名言帮助', owner);
  assert.deepEqual(commands(requests.pop().body), ['/名言用法']);
  assert.deepEqual(await dispatch('privateMessage', '/名言照片列表', owner), [['Image', 'Text', 'BT.group']]);
});
test('原生媒体键盘明确拒绝，仅降级一次且不重复帮助图已有指令', async () => {
  failure = { code: ResultCode.Fail, message: { code: 40001, message: 'keyboard is not supported for msg_type 7' } };
  const parts = await dispatch('groupMessage', '/名言帮助');
  assert.equal(parts.length, 2);
  assert.equal(requests.length, 1);
  const { body } = requests.pop();
  assert.ok(body.media);
  assert.equal(body.content.trim(), '/名言用法');
});
test('含投递凭据的媒体拒绝不再发', async () => {
  failure = {
    code: ResultCode.Fail,
    data: { message_id: 'sent' },
    message: { code: 40001, message: 'msg_type 7 does not support keyboard' }
  };
  assert.equal((await dispatch('groupMessage', '/名言帮助')).length, 1);
});
test('说明中的指令与降级文字去重，不吞掉不同页码', async () => {
  failure = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } };
  await app.runHandler(
    e =>
      sendCard(
        e,
        false,
        [
          [
            ['列表', '/名言照片列表'],
            ['下页', '/名言照片列表2']
          ]
        ],
        '请发送 /名言照片列表 查看。'
      ),
    app.events.groupMessage({ platform: 'qq-bot' })
  );
  assert.equal(requests.pop().body.content.trim(), '请发送 /名言照片列表 查看。\n/名言照片列表2');
});
test('重复附件和失败项按原始序号反馈', async () => {
  const a = await mediaFor();
  await dispatch('groupMessage', '/名言添加照片98', {
    ...owner,
    MessageMedia: [a, a, { Type: 'image', Url: 'data:image/jpeg;base64,YmFk' }]
  });
  const { content } = requests.pop().body;
  assert.match(content, /第 2 张重复/);
  assert.match(content, /第 3 张保存失败/);
});
test('全部失败保留继续添加与添加说明', async () => {
  await dispatch('groupMessage', '/名言添加照片', {
    ...owner,
    MessageMedia: [{ Type: 'image', Url: 'data:image/jpeg;base64,YmFk' }]
  });
  assert.deepEqual(commands(requests.pop().body), ['/名言继续添加', '/名言添加说明']);
});
test('过期重试只提供使用说明', async () => {
  await dispatch('interaction', '/名言重试' + '0'.repeat(32));
  assert.deepEqual(commands(requests.pop().body), ['/名言用法']);
});
async function isolatedGallery(fn) {
  const { rename } = await import('node:fs/promises');
  const folder = 'data/quote-card/backgrounds';
  await rename(folder, folder + '.backup');
  try {
    await mkdir(folder);
    await fn(folder + '/custom-');
  } finally {
    await rm(folder, { recursive: true, force: true });
    await rename(folder + '.backup', folder);
  }
}
test('整页缩略图失败保留编号和重试，恢复后部分损坏仍有图和重试', t =>
  isolatedGallery(async file => {
    const { Picture } = await import('jsxp');
    const { warmupRenderer } = await import('../lib/services/renderer/index.js');
    const image = await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url));
    await writeFile(file + '1.jpg', image);
    const shots = t.mock.method(Picture.prototype, 'screenshotPrepared', async () => null);
    try {
      assert.deepEqual(await dispatch('privateMessage', '/名言照片列表', owner), [['Text', 'BT.group']]);
      const { body } = requests.pop();
      assert.match(body.content, /背景编号 1/);
      assert.equal(commands(body)[0], '/名言照片列表1');
      assert.equal(shots.mock.callCount(), 1);
    } finally {
      shots.mock.restore();
      warmupRenderer();
    }
    await writeFile(file + '2.jpg', 'invalid');
    assert.deepEqual(await dispatch('privateMessage', '/名言照片列表', owner), [['Image', 'Text', 'BT.group']]);
    assert.equal(commands(requests.pop().body)[0], '/名言照片列表1');
  }));
test('批量预览失败仍确认保存，保留操作按钮', t =>
  isolatedGallery(async file => {
    const { Picture } = await import('jsxp');
    const { warmupRenderer } = await import('../lib/services/renderer/index.js');
    t.mock.method(Picture.prototype, 'screenshotPrepared', async () => null);
    try {
      const a = await mediaFor();
      const sharp = (await import('sharp')).default;
      const b = {
        Type: 'image',
        Url:
          'data:image/png;base64,' +
          (
            await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } })
              .png()
              .toBuffer()
          ).toString('base64')
      };
      assert.deepEqual(await dispatch('privateMessage', '/名言添加照片', { ...owner, MessageMedia: [a, b] }), [
        ['Text', 'BT.group']
      ]);
      const { body } = requests.pop();
      assert.match(body.content, /已保存 2 张背景/);
      assert.doesNotMatch(body.content, /仅预览/);
      assert.ok(commands(body).includes('/名言继续添加'));
      for (const name of ['1.jpg', '2.png']) assert.ok((await readFile(file + name)).length > 0);
    } finally {
      warmupRenderer();
    }
  }));
test('队列满时名言可重试，背景保存后仍反馈编号与快捷按钮', () =>
  isolatedGallery(async file => {
    const { renderPrepared } = await import('../lib/services/renderer/index.js');
    const gate = Promise.withResolvers();
    const full = Array.from({ length: 22 }, () =>
      renderPrepared(async () => {
        await gate.promise;
        throw Error('释放占位');
      }).catch(error => assert.match(error.message, /释放占位/))
    );
    try {
      const ref = {
        MessageContent: { replyReferenceId: 'x', elements: [{ referenceId: 'x', userName: '作者', text: '测试排队' }] }
      };
      assert.deepEqual(await dispatch('groupMessage', '/名言', ref), [['Text', 'BT.group']]);
      assert.match(commands(requests.pop().body)[0], /^\/名言重试/);
      assert.deepEqual(
        await dispatch('privateMessage', '/名言添加照片', { ...owner, MessageMedia: [await mediaFor()] }),
        [['Text', 'BT.group']]
      );
      const { body } = requests.pop();
      assert.match(body.content, /已保存编号 1/);
      assert.ok(commands(body).includes('/名言继续添加'));
      assert.ok((await readFile(file + '1.jpg')).length);
      assert.equal(uploads.length, 0);
    } finally {
      gate.resolve();
      await Promise.all(full);
    }
  }));

test('卸载后未送达的旧气泡和快捷按钮不补发，新请求可正常发送', async t => {
  const { lifecycle } = await import('../lib/app/lifecycle.js');
  const { Picture } = await import('jsxp');
  const started = Promise.withResolvers(),
    late = Promise.withResolvers();
  const draw = t.mock.method(Picture.prototype, 'screenshotPrepared', async () => {
    started.resolve();
    return late.promise;
  });
  const old = dispatch('groupMessage', '/名言帮助');
  assert.equal(await Promise.race([started.promise.then(() => true), old.then(() => false)]), true);
  const done = lifecycle.onDispose();
  lifecycle.onCreated();
  late.resolve(Buffer.from('expired'));
  await done;
  assert.deepEqual(await old, []);
  assert.equal(requests.length, 0);
  draw.mock.restore();
  assert.deepEqual(await dispatch('groupMessage', '/名言帮助'), [['Image', 'BT.group']]);
});

test('第100号占用仍可自动补位，已有文件不变', () =>
  isolatedGallery(async file => {
    for (const n of [1, 99, 100]) await writeFile(file + n + '.jpg', 'old');
    await dispatch('groupMessage', '/名言添加照片', { ...owner, MessageMedia: [await mediaFor()] });
    assert.match(requests.pop().body.content, /已保存编号 2 的背景/);
    assert.equal(await readFile(file + '1.jpg', 'utf8'), 'old');
  }));
test('显式从100号开始不跨回第一号', () =>
  isolatedGallery(async file => {
    await dispatch('groupMessage', '/名言添加照片100', {
      ...owner,
      MessageMedia: [await mediaFor(), { Type: 'image', Url: 'data:image/jpeg;base64,YmFk' }]
    });
    assert.match(requests.pop().body.content, /第 2 张超出容量/);
    await assert.rejects(readFile(file + '1.jpg'), { code: 'ENOENT' });
  }));
test('满相册隐藏继续添加，仍可明确替换', () =>
  isolatedGallery(async file => {
    for (let i = 1; i <= 100; i++) await writeFile(file + i + '.jpg', 'old');
    for (const cmd of ['/名言帮助', '/名言照片列表', '/名言继续添加', '/名言添加说明', '/名言添加照片1']) {
      await dispatch('groupMessage', cmd, { ...owner, MessageMedia: cmd.endsWith('1') ? [await mediaFor()] : [] });
      assert.ok(!commands(requests.pop().body).includes('/名言继续添加'), cmd);
    }
    assert.ok((await readFile(file + '1.jpg')).length > 100);
  }));
test('删除最后一张提供继续添加和帮助', () =>
  isolatedGallery(async file => {
    await writeFile(file + '1.jpg', 'old');
    await dispatch('groupMessage', '/名言删除照片1', owner);
    assert.deepEqual(commands(requests.pop().body), ['/名言继续添加', '/名言帮助']);
  }));
test('并发自动追加分配不同编号', () =>
  isolatedGallery(async file => {
    const { appendBg } = await import('../lib/features/background/service.js');
    const asset = await readFile(new URL('../lib/assets/help-bg.jpg', import.meta.url));
    await writeFile(file + '100.jpg', 'old');
    const results = await Promise.all([appendBg(asset), appendBg(asset), appendBg(asset)]);
    assert.deepEqual(
      results.map(r => r.slot),
      [1, 2, 3]
    );
    assert.equal(await readFile(file + '100.jpg', 'utf8'), 'old');
  }));

function markdownOnly() {
  app.actions.on('media.resource.capabilities', () => [
    createResult(ResultCode.Ok, 'test', {
      combinations: { image: { buttonGroup: false }, text: { buttonGroup: false }, markdown: { buttonGroup: true } },
      usages: {
        message: { available: true, upload: true },
        markdown: { available: true, upload: true, scope: 'bot', compatibleWith: ['message'] }
      }
    })
  ]);
  app.actions.on('media.resource.resolve', ({ payload }) => [
    createResult(ResultCode.Ok, 'test', {
      kind: 'media-resource',
      type: 'image',
      id: 'test',
      usage: 'markdown',
      reference: 'https://example.invalid/help.jpg',
      owner: { platform: 'qq-bot', botId: payload.target.BotId ?? payload.BotId ?? 'test-bot' }
    })
  ]);
}

test('仅支持 Markdown 键盘的 QQ 目标仍只发一条消息', async () => {
  await writeSettings({ listPublic: false });
  markdownOnly();
  await dispatch('privateMessage', '/名言帮助');
  assert.equal(requests.length, 1);
  const { body } = requests.pop();
  assert.equal(body.msg_type, 2);
  assert.match(body.markdown.content, /help\.jpg/);
  assert.deepEqual(commands(body), ['/名言用法']);
});

test('QQ 适配器明确拒绝 Markdown 键盘后只补发一次原图和文字指令', async () => {
  markdownOnly();
  const { createAxiosInstance } = await import(new URL('./sdk/instance.js', import.meta.resolve('@alemonjs/qq-bot')));
  const normal = client.usersOpenMessages;
  client.usersOpenMessages = async (id, body) => {
    if (!body.keyboard) return normal(id, body);
    requests.push({ target: 'private', body });
    return createAxiosInstance(
      async () => {
        throw { response: { status: 400, data: { code: 40001, message: 'keyboard is not supported for msg_type 2' } } };
      },
      { method: 'post', url: '/v2/users/test/messages', data: body }
    );
  };
  try {
    await dispatch('privateMessage', '/名言帮助');
    assert.deepEqual(
      requests.map(({ body }) => body.msg_type),
      [2, 7]
    );
    assert.equal(requests[1].body.keyboard, undefined);
    assert.match(requests[1].body.content, /名言用法/);
  } finally {
    client.usersOpenMessages = normal;
  }
});

test('仅支持 Markdown 键盘时，图片和相册状态各出现一次', async () => {
  markdownOnly();
  await dispatch('privateMessage', '/名言照片列表');
  assert.equal(requests.length, 1);
  const { body } = requests[0];
  assert.equal(body.msg_type, 2);
  assert.equal(body.markdown.content.match(/help\.jpg/g)?.length, 1);
  assert.equal(body.markdown.content.match(/张背景/g)?.length, 1);
  assert.ok(body.keyboard);
});
