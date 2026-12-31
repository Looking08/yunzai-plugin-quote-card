import { requestSignal } from "../../app/requests.js";
import { randomUUID } from "node:crypto";

// src/services/message/session.ts
const pending = /* @__PURE__ */ new Map();
function key(event, kind) {
	if (requestSignal().aborted) return;
	const room = event.IsPrivate ? "private" : event.ChannelId || event.GuildId;
	if (!room || !event.UserId || !event.BotId) return;
	return JSON.stringify([
		kind,
		event.Platform,
		event.BotId,
		event.IsPrivate,
		event.GuildId,
		room,
		event.UserId
	]);
}
function remove(id) {
	const entry = pending.get(id);
	if (entry) clearTimeout(entry.timer);
	pending.delete(id);
	return entry && entry.expires > Date.now() ? entry : void 0;
}
function remember(id, value, grace = 0) {
	remove(id);
	if (pending.size >= 256) remove(pending.keys().next().value);
	const timer = setTimeout(() => remove(id), 6e4 + grace);
	timer.unref?.();
	pending.set(id, {
		...value,
		timer,
		expires: Date.now() + 6e4
	});
}
function beginUpload(event) {
	const id = key(event, "add");
	if (!id || event.IsMaster !== true) return;
	const token = randomUUID();
	remember(id, {
		token,
		confirmed: false
	});
	const finish = (ok) => {
		const current = pending.get(id);
		if (current?.token !== token || current.confirmed) return;
		if (!ok || event.IsMaster !== true || Date.now() >= current.expires) {
			remove(id);
			return;
		}
		remember(id, {
			token,
			confirmed: true
		}, 15e3);
	};
	return Object.assign(finish, { current: () => pending.get(id)?.token === token });
}
function consumeUpload(event) {
	const id = key(event, "add");
	if (!id) return "none";
	const entry = pending.get(id);
	if (!entry) return "none";
	if (!entry.confirmed && event.IsMaster === true) return "none";
	remove(id);
	if (event.IsMaster !== true) return "none";
	const delay = Date.now() - entry.expires;
	return delay < 0 ? "ready" : delay < 15e3 ? "expired" : "none";
}
function endUpload(event) {
	const id = key(event, "add");
	return Boolean(id && remove(id));
}
function offerRetry(event, retry) {
	const id = key(event, "quote");
	if (!id) return;
	const token = randomUUID().replaceAll("-", "");
	remember(id, {
		token,
		retry
	});
	return "/名言重试" + token;
}
function takeRetry(event, token) {
	const id = key(event, "quote");
	if (id && pending.get(id)?.token === token) return remove(id)?.retry;
}
function clearSessions() {
	for (const id of pending.keys()) remove(id);
}

export { beginUpload, clearSessions, consumeUpload, endUpload, offerRetry, takeRetry };