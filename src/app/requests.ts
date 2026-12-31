import { AsyncLocalStorage } from 'node:async_hooks';

// 异步调用链始终沿用入口处的生命周期，包括嵌套命令和回调。
const requests = new AsyncLocalStorage<AbortSignal>();
let lifecycle = new AbortController();
export const requestSignal = () => requests.getStore() ?? lifecycle.signal;
export const stopRequests = () => lifecycle.abort(new Error('名言卡片已卸载'));
export const startRequests = () => {
  if (lifecycle.signal.aborted) lifecycle = new AbortController();
};
export function scoped<A extends unknown[], T>(handler: (...args: A) => T) {
  return (...args: A) => {
    const signal = requestSignal();
    signal.throwIfAborted();
    return requests.run(signal, handler, ...args);
  };
}
