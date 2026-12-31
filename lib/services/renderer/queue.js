import { AsyncResource } from "node:async_hooks";

// src/services/renderer/queue.ts
const concurrency = 2;
const maxWaiting = 20;
const maxWaitMs = 15e3;
const waiting = [];
let active = 0;
let closing;
let controller = new AbortController();
let barrier = Promise.resolve();
let drained;
let paused = false;
const rendererSignal = () => controller.signal;
function pump() {
	while (!paused && waiting.length && active < 2) waiting.shift().start();
}
function enqueue(task) {
	if (closing) return Promise.reject(/* @__PURE__ */ new Error("名言卡片渲染器已卸载"));
	if (waiting.length >= 20) return Promise.reject(/* @__PURE__ */ new Error("出图队列已满，请稍后重试"));
	const { signal } = controller;
	const run = AsyncResource.bind(task);
	return new Promise((resolve, reject) => {
		const item = {
			cancel(reason) {
				clearTimeout(timer);
				reject(reason);
			},
			start() {
				clearTimeout(timer);
				active++;
				let finished = false;
				const finish = () => {
					if (finished) return;
					finished = true;
					signal.removeEventListener("abort", abort);
					if (!--active) drained?.();
					pump();
				};
				const abort = () => {
					reject(signal.reason);
					finish();
				};
				signal.addEventListener("abort", abort, { once: true });
				Promise.resolve().then(() => run(signal)).then(resolve, reject).finally(finish);
			}
		};
		const timer = setTimeout(() => {
			const index = waiting.indexOf(item);
			if (index >= 0) {
				waiting.splice(index, 1);
				item.cancel(/* @__PURE__ */ new Error("出图排队超时，请稍后重试"));
			}
		}, maxWaitMs);
		waiting.push(item);
		pump();
	});
}
function openQueue() {
	if (!closing) return;
	closing = void 0;
	controller = new AbortController();
}
function closeQueue(dispose) {
	if (closing) return closing;
	paused = true;
	const old = controller;
	const reason = /* @__PURE__ */ new Error("名言卡片渲染器已卸载");
	for (const item of waiting.splice(0)) item.cancel(reason);
	const job = barrier.then(async () => {
		if (active) {
			const timer = setTimeout(() => old.abort(reason), 3e3);
			await new Promise((resolve) => {
				drained = resolve;
			});
			clearTimeout(timer);
			drained = void 0;
		}
		old.abort(reason);
		await dispose();
	});
	closing = job;
	const next = barrier = job.catch(() => {}).then(() => {
		if (barrier === next) {
			paused = false;
			pump();
		}
	});
	return job;
}

export { closeQueue, concurrency, enqueue, maxWaitMs, maxWaiting, openQueue, rendererSignal };