import { requestSignal } from "../../app/requests.js";
import { RenderFiles } from "./files.js";
import { accessSync, constants } from "node:fs";
import { Picture } from "jsxp";

// src/services/renderer/index.ts
let picture;
let generation = new AbortController();
let closing;
const rendererSignal = () => generation.signal;
function client() {
	return picture ??= new Picture({ timeout: 15e3 }, void 0, {
		concurrency: 2,
		maxWaiting: 20,
		queueTimeoutMs: 15e3,
		pixelBudget: 24e6,
		maxWaitingBytes: 67108864,
		drainTimeoutMs: 3e3
	});
}
function warmupRenderer() {
	if (generation.signal.aborted) generation = new AbortController();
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
function disposeRenderer() {
	if (!generation.signal.aborted) generation.abort(/* @__PURE__ */ new Error("名言卡片渲染器已卸载"));
	if (!picture) return closing ?? Promise.resolve();
	const old = picture;
	picture = void 0;
	const done = Promise.all([closing, old.close({ cancelPending: true })]).then(() => {}).finally(() => {
		if (closing === done) closing = void 0;
	});
	closing = done;
	return done;
}
async function renderPrepared(prepare, quality = 92, estimate = {}) {
	const request = requestSignal();
	const lifetime = rendererSignal();
	lifetime.throwIfAborted();
	const previous = closing;
	request.throwIfAborted();
	const deadline = new AbortController();
	const signal = AbortSignal.any([request, deadline.signal]);
	let files;
	let timer;
	let preparing = false;
	try {
		const image = await client().screenshotPrepared(async (active) => {
			if (previous) {
				await previous;
				lifetime.throwIfAborted();
				active.throwIfAborted();
			}
			files = new RenderFiles(active);
			preparing = true;
			timer = setTimeout(() => deadline.abort(/* @__PURE__ */ new Error("素材准备超时")), 1e4);
			try {
				const component = await prepare(files);
				active.throwIfAborted();
				preparing = false;
				return { component };
			} finally {
				clearTimeout(timer);
			}
		}, {
			...estimate,
			signal,
			timeoutMs: 3e4,
			selector: "body",
			screenshot: { quality },
			goto: {
				waitUntil: "load",
				timeout: 15e3
			}
		});
		signal.throwIfAborted();
		if (!image?.length) throw new Error("jsxp 未返回图片");
		return image;
	} catch (error) {
		signal.throwIfAborted();
		lifetime.throwIfAborted();
		if (preparing) throw error;
		const message = error instanceof Error ? error.message : "";
		if (message.includes("queue full") || message.includes("waiting byte limit")) throw new Error("出图队列已满，请稍后重试");
		if (message.includes("queue timed out")) throw new Error("出图排队超时，请稍后重试");
		if (message.includes("cooling down")) throw new Error("jsxp 暂不可用，请稍后重试");
		throw new Error("jsxp 生图失败，请稍后重试", { cause: error });
	} finally {
		clearTimeout(timer);
		await files?.dispose();
	}
}
const renderPage = (component, quality = 92) => renderPrepared(async () => component, quality);

export { disposeRenderer, renderPage, renderPrepared, rendererSignal, warmupRenderer };