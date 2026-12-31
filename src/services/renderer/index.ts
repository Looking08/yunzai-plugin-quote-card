import { Picture, type JobOptions } from 'jsxp';
import type { ReactElement } from 'react';
import { accessSync, constants } from 'node:fs';
import { requestSignal } from '../../app/requests';
import { RenderFiles } from './files';

let picture: Picture | undefined;
let generation = new AbortController();
let closing: Promise<void> | undefined;
export const rendererSignal = () => generation.signal;

function client() {
  return (picture ??= new Picture({ timeout: 15000 }, undefined, {
    concurrency: 2,
    maxWaiting: 20,
    queueTimeoutMs: 15000,
    pixelBudget: 24_000_000,
    maxWaitingBytes: 64 * 1024 * 1024,
    drainTimeoutMs: 3000
  }));
}

export function warmupRenderer() {
  if (generation.signal.aborted) generation = new AbortController();
  for (const key of ['PUPPETEER_EXECUTABLE_PATH', 'JSXP_EXECUTABLE_PATH']) {
    const file = process.env[key];
    if (!file) continue;
    try {
      accessSync(file, constants.X_OK);
    } catch {
      console.warn('[名言卡片] ' + key + ' 指定的浏览器不存在或不可执行，请检查配置');
    }
  }
}

export function disposeRenderer() {
  if (!generation.signal.aborted) generation.abort(new Error('名言卡片渲染器已卸载'));
  if (!picture) return closing ?? Promise.resolve();
  const old = picture;
  picture = undefined;
  const done = Promise.all([closing, old.close({ cancelPending: true })])
    .then(() => {})
    .finally(() => {
      if (closing === done) closing = undefined;
    });
  closing = done;
  return done;
}

export async function renderPrepared(
  prepare: (files: RenderFiles) => Promise<ReactElement>,
  quality = 92,
  estimate: Pick<JobOptions, 'pixels' | 'waitingBytes'> = {}
) {
  const request = requestSignal();
  const lifetime = rendererSignal();
  lifetime.throwIfAborted();
  const previous = closing;
  request.throwIfAborted();
  const deadline = new AbortController();
  const signal = AbortSignal.any([request, deadline.signal]);
  let files: RenderFiles | undefined;
  let timer: NodeJS.Timeout | undefined;
  let preparing = false;
  try {
    const image = await client().screenshotPrepared(
      async active => {
        // 先占 JSXP 名额再等上一轮关闭，重载期间也受队列与内存限制。
        if (previous) {
          await previous;
          lifetime.throwIfAborted();
          active.throwIfAborted();
        }
        files = new RenderFiles(active);
        preparing = true;
        timer = setTimeout(() => deadline.abort(new Error('素材准备超时')), 10000);
        try {
          const component = await prepare(files);
          active.throwIfAborted();
          preparing = false;
          return { component };
        } finally {
          clearTimeout(timer);
        }
      },
      {
        ...estimate,
        signal,
        timeoutMs: 30000,
        selector: 'body',
        screenshot: { quality },
        goto: { waitUntil: 'load', timeout: 15000 }
      }
    );
    signal.throwIfAborted();
    if (!image?.length) throw new Error('jsxp 未返回图片');
    return image;
  } catch (error) {
    signal.throwIfAborted();
    lifetime.throwIfAborted();
    if (preparing) throw error;
    const message = error instanceof Error ? error.message : '';
    if (message.includes('queue full') || message.includes('waiting byte limit'))
      throw new Error('出图队列已满，请稍后重试');
    if (message.includes('queue timed out')) throw new Error('出图排队超时，请稍后重试');
    if (message.includes('cooling down')) throw new Error('jsxp 暂不可用，请稍后重试');
    throw new Error('jsxp 生图失败，请稍后重试', { cause: error });
  } finally {
    clearTimeout(timer);
    await files?.dispose();
  }
}

export const renderPage = (component: ReactElement, quality = 92) => renderPrepared(async () => component, quality);
