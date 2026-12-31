import { requestSignal } from '../../app/requests';
import { randomUUID } from 'node:crypto';
import type { CardEvent } from './types';

type Retry = (event: CardEvent) => Promise<void>;
type Pending = { confirmed?: boolean; timer: NodeJS.Timeout; expires: number; token?: string; retry?: Retry };
const pending = new Map<string, Pending>();

function key(event: CardEvent, kind: string) {
  if (requestSignal().aborted) return;
  const room = event.IsPrivate ? 'private' : event.ChannelId || event.GuildId;
  if (!room || !event.UserId || !event.BotId) return;
  return JSON.stringify([kind, event.Platform, event.BotId, event.IsPrivate, event.GuildId, room, event.UserId]);
}

function remove(id: string) {
  const entry = pending.get(id);
  if (entry) clearTimeout(entry.timer);
  pending.delete(id);
  return entry && entry.expires > Date.now() ? entry : undefined;
}

function remember(id: string, value: Omit<Pending, 'timer' | 'expires'>, grace = 0) {
  remove(id);
  if (pending.size >= 256) remove(pending.keys().next().value!);
  const timer = setTimeout(() => remove(id), 60000 + grace);
  timer.unref?.();
  pending.set(id, { ...value, timer, expires: Date.now() + 60000 });
}

// 提示确认前不消费图片。旧回执不能激活或清除后来的请求。
export function beginUpload(event: CardEvent) {
  const id = key(event, 'add');
  if (!id || event.IsMaster !== true) return;
  const token = randomUUID();
  remember(id, { token, confirmed: false });
  const finish = (ok: boolean) => {
    const current = pending.get(id);
    if (current?.token !== token || current.confirmed) return;
    if (!ok || event.IsMaster !== true || Date.now() >= current.expires) {
      remove(id);
      return;
    }
    remember(id, { token, confirmed: true }, 15000);
  };
  return Object.assign(finish, { current: () => pending.get(id)?.token === token });
}

// 超过 60 秒绝不保存。短暂保留失效标记，仅给当前会话一次迟到提示。
export function consumeUpload(event: CardEvent) {
  const id = key(event, 'add');
  if (!id) return 'none';
  const entry = pending.get(id);
  if (!entry) return 'none';
  if (!entry.confirmed && event.IsMaster === true) return 'none';
  remove(id);
  if (event.IsMaster !== true) return 'none';
  const delay = Date.now() - entry.expires;
  return delay < 0 ? 'ready' : delay < 15000 ? 'expired' : 'none';
}

export function endUpload(event: CardEvent) {
  const id = key(event, 'add');
  return Boolean(id && remove(id));
}

export function offerRetry(event: CardEvent, retry: Retry) {
  const id = key(event, 'quote');
  if (!id) return;
  const token = randomUUID().replaceAll('-', '');
  remember(id, { token, retry });
  return '/名言重试' + token;
}

export function takeRetry(event: CardEvent, token: string) {
  const id = key(event, 'quote');
  if (id && pending.get(id)?.token === token) return remove(id)?.retry;
}

export function clearSessions() {
  for (const id of pending.keys()) remove(id);
}
