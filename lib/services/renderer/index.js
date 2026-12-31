import { RenderFiles } from "./files.js";
import { closeQueue, concurrency, enqueue, openQueue } from "./queue.js";
import { requestSignal } from "../../app/requests.js";
import { accessSync, constants } from "node:fs";
import { Picture } from "jsxp";

// src/services/renderer/index.ts
let picture;
let failures = 0;
let retryAfter = 0;
let probing = false;
const retiring = /* @__PURE__ */ new Set();
const unavailable = () => /* @__PURE__ */ new Error("jsxp 暂不可用，请稍后重试");
function retire(current) {
	if (picture !== current) return;
	picture = void 0;
	const job = Promise.resolve().then(() => current.client.browser.close()).catch(() => console.warn("[名言卡片] jsxp 关闭失败")).finally(() => retiring.delete(job));
	retiring.add(job);
}
async function close() {
	if (picture) retire(picture);
	failures = retryAfter = 0;
	probing = false;
	let timer;
	try {
		await Promise.race([Promise.all(retiring), new Promise((resolve) => {
			timer = setTimeout(() => {
				console.warn("[名言卡片] jsxp 关闭超时");
				resolve();
			}, 2e3);
		})]);
	} finally {
		clearTimeout(timer);
	}
}
function warmupRenderer() {
	openQueue();
	for (const key of ["PUPPETEER_EXECUTABLE_PATH", "JSXP_EXECUTABLE_PATH"]) {
		const file = process.env[key];
		if (!file) continue;
		try {
			accessSync(file, constants.X_OK);
		} catch {
			console.warn("[名言卡片] " + key + " 指定的浏览器不存在或不可执行，请检查配置");
		}
	}
}
const disposeRenderer = () => closeQueue(close);
function checkHealth() {
	if (picture?.quarantined || probing || Date.now() < retryAfter || retiring.size >= 2) throw unavailable();
}
async function capture(component, quality, signal) {
	checkHealth();
	const probe = retryAfter > 0;
	const current = picture ??= {
		client: new Picture({ timeout: 15e3 }, "playwright"),
		users: 0,
		quarantined: false
	};
	current.users++;
	if (probe) probing = true;
	const started = performance.now();
	try {
		const image = await current.client.screenshot({ component }, {
			timeoutMs: 3e4,
			selector: "body",
			screenshot: {
				type: "jpeg",
				quality,
				scrollIntoView: false
			},
			goto: {
				waitUntil: "load",
				timeout: 15e3
			},
			playwright: {
				waitForStableFrames: 1,
				maxContextPoolSize: 2
			}
		});
		if (!image?.length) throw new Error("jsxp 未返回图片");
		if (current === picture && !signal.aborted && (probe || !retryAfter)) failures = retryAfter = 0;
		return image;
	} catch (error) {
		if (current === picture && !signal.aborted && (probe || !retryAfter) && (++failures >= 2 || probe)) {
			retryAfter = Date.now() + 5e3;
			console.warn("[名言卡片] jsxp 连续失败，暂停 5 秒", String(error).slice(0, 160));
		}
		throw new Error("jsxp 生图失败，请稍后重试");
	} finally {
		current.users--;
		if (current === picture) {
			if (probe) probing = false;
			if (performance.now() - started >= 2e4) {
				retryAfter = Date.now() + 5e3;
				current.quarantined = true;
			}
			if (!current.users && current.quarantined) retire(current);
		} else if (signal.aborted) current.client.browser.close().catch(() => {});
	}
}
async function renderPrepared(prepare, quality = 92) {
	const request = requestSignal();
	request.throwIfAborted();
	checkHealth();
	return enqueue(async (generation) => {
		checkHealth();
		const timer = new AbortController();
		const deadline = setTimeout(() => timer.abort(/* @__PURE__ */ new Error("素材准备超时")), 1e4);
		const signal = AbortSignal.any([
			request,
			generation,
			timer.signal
		]);
		const files = new RenderFiles(signal);
		let cancel;
		const aborted = new Promise((_, reject) => {
			cancel = () => reject(signal.reason);
			signal.addEventListener("abort", cancel, { once: true });
		});
		try {
			signal.throwIfAborted();
			const element = await Promise.race([prepare(files), aborted]);
			clearTimeout(deadline);
			signal.throwIfAborted();
			return await Promise.race([capture(element, quality, signal), aborted]);
		} finally {
			clearTimeout(deadline);
			signal.removeEventListener("abort", cancel);
			await files.dispose();
		}
	});
}
const renderPage = (component, quality = 92) => renderPrepared(async () => component, quality);

export { disposeRenderer, renderPage, renderPrepared, warmupRenderer };