import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeUpload, beginUpload, endUpload, offerRetry, takeRetry, clearSessions } from '../lib/services/message/session.js';

function waitForImage(event) {
  const confirm = beginUpload(event);
  confirm?.(true);
  return !!confirm;
}
test('等待和重试会话分别在超时、卸载时失效', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  t.after(clearSessions);
  const event = { BotId: 'b', UserId: 'u', ChannelId: 'g', IsMaster: true, Platform: 'qq-bot' };
  for (const close of [() => t.mock.timers.tick(60001), clearSessions]) {
    assert.ok(waitForImage(event));
    const token = offerRetry(event, async () => {}).slice(-32);
    assert.equal(endUpload({ ...event, BotId: 'other' }), false);
    assert.equal(takeRetry({ ...event, ChannelId: 'other' }, token), undefined);
    close();
    assert.equal(endUpload(event), false);
    assert.equal(takeRetry(event, token), undefined);
  }
});

test('迟到的图片只提示一次，撤权和跨会话不触发', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  t.after(clearSessions);
  const event = { BotId: 'b', UserId: 'u', ChannelId: 'g', IsMaster: true, Platform: 'qq-bot' };
  waitForImage(event);
  t.mock.timers.tick(60001);
  assert.equal(consumeUpload({ ...event, ChannelId: 'other' }), 'none');
  assert.equal(consumeUpload(event), 'expired');
  assert.equal(consumeUpload(event), 'none');
  waitForImage(event);
  assert.equal(consumeUpload({ ...event, IsMaster: false }), 'none');
  assert.equal(consumeUpload(event), 'none');
  waitForImage(event);
  t.mock.timers.tick(75001);
  assert.equal(consumeUpload(event), 'none');
});

for (const [name, finish] of [
  ['未确认', undefined],
  ['明确失败', false],
  ['已确认', true]
]) {
  test('等待提示' + name, () => {
    const event = { BotId: 'b', UserId: 'u', ChannelId: 'g', IsMaster: true, Platform: 'qq-bot' };
    const confirm = beginUpload(event);
    if (finish !== undefined) confirm(finish);
    assert.equal(consumeUpload(event), finish ? 'ready' : 'none');
    confirm(false);
  });
}
test('旧确认、失败回执不能影响新请求，取消后不能复活', () => {
  const event = { BotId: 'b', UserId: 'u', ChannelId: 'g', IsMaster: true, Platform: 'qq-bot' };
  const old = beginUpload(event),
    current = beginUpload(event);
  old(true);
  assert.equal(consumeUpload(event), 'none');
  current(true);
  old(false);
  assert.equal(consumeUpload(event), 'ready');
  const last = beginUpload(event);
  endUpload({ ...event, IsMaster: false });
  last(true);
  assert.equal(consumeUpload(event), 'none');
});
test('读取设置期间取消或重入，旧提示失去发送资格', () => {
  const e = { BotId: 'b', UserId: 'u', ChannelId: 'g', Platform: 'qq-bot', IsMaster: true };
  const first = beginUpload(e);
  assert.equal(first.current(), true);
  endUpload(e);
  assert.equal(first.current(), false);
  const second = beginUpload(e);
  first(true);
  assert.equal(second.current(), true);
  second(false);
  assert.equal(consumeUpload(e), 'none');
});
