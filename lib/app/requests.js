import { AsyncLocalStorage } from "node:async_hooks";

// src/app/requests.ts
const requests = new AsyncLocalStorage();
let lifecycle = new AbortController();
const requestSignal = () => requests.getStore() ?? lifecycle.signal;
const stopRequests = () => lifecycle.abort(/* @__PURE__ */ new Error("名言卡片已卸载"));
const startRequests = () => {
	if (lifecycle.signal.aborted) lifecycle = new AbortController();
};
function scoped(handler) {
	return (...args) => {
		const signal = requestSignal();
		signal.throwIfAborted();
		return requests.run(signal, handler, ...args);
	};
}

export { requestSignal, scoped, startRequests, stopRequests };