import { Worker } from "node:worker_threads";

// src/shared/fallback.ts
let worker;
let idle;
let queue = Promise.resolve(false);
function decodeFallback(bytes, width, height) {
	queue = queue.then(() => new Promise((resolve) => {
		clearTimeout(idle);
		if (!worker) {
			worker = new Worker(new URL("./decode-worker.mjs", import.meta.url), { execArgv: [] });
			worker.on("error", (error) => console.warn("[quote-card] 图片解码线程异常", String(error)));
		}
		const current = worker;
		const stop = () => {
			if (worker === current) worker = void 0;
			current.terminate();
		};
		const fail = () => {
			stop();
			finish(false);
		};
		const finish = (valid) => {
			clearTimeout(timeout);
			current.off("message", finish);
			current.off("exit", fail);
			if (worker === current) idle = setTimeout(stop, 5e3).unref();
			current.unref();
			resolve(valid);
		};
		const timeout = setTimeout(fail, 1e4);
		current.ref();
		current.once("exit", fail);
		current.once("message", finish);
		current.postMessage({
			bytes,
			width,
			height
		});
	})).catch(() => false);
	return queue;
}

export { decodeFallback };