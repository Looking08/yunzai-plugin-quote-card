import { Worker } from 'node:worker_threads';

// 共用一个解码线程，避免多个大图同时占用 WASM 内存。空闲后释放其内部线程池。
let worker: Worker | undefined;
let idle: NodeJS.Timeout | undefined;
let queue = Promise.resolve(false);

export function decodeFallback(bytes: Buffer, width: number, height: number) {
  queue = queue.then(() => new Promise<boolean>(resolve => {
    clearTimeout(idle);
    if (!worker) {
      worker = new Worker(new URL('./decode-worker.mjs', import.meta.url), { execArgv: [] });
      worker.on('error', error => console.warn('[quote-card] 图片解码线程异常', String(error)));
    }
    const current = worker;
    const stop = () => {
      if (worker === current) worker = undefined;
      void current.terminate();
    };
    const fail = () => {
      stop();
      finish(false);
    };
    const finish = (valid: boolean) => {
      clearTimeout(timeout);
      current.off('message', finish);
      current.off('exit', fail);
      if (worker === current) idle = setTimeout(stop, 5000).unref();
      current.unref();
      resolve(valid);
    };
    const timeout = setTimeout(fail, 10000);
    current.ref();
    current.once('exit', fail);
    current.once('message', finish);
    current.postMessage({ bytes, width, height });
  })).catch(() => false);
  return queue;
}
