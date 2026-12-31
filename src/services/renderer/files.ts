import { constants } from 'node:fs';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { detectType } from '../../shared/images';

// 大图从校验解码到截图结束只允许一个任务持有额度。普通卡片仍可并行。
let heavy = Promise.resolve();

export class RenderFiles {
  private dir?: Promise<string>;
  private index = 0;
  private pixels = 0;
  private turn?: Promise<void>;
  private release?: () => void;
  constructor(readonly signal: AbortSignal = new AbortController().signal) {}
  async reserve(pixels: number) {
    this.signal.throwIfAborted();
    this.pixels += pixels;
    if (this.pixels > 12_000_000 && !this.turn) {
      this.turn = heavy;
      const done = new Promise<void>(resolve => {
        this.release = resolve;
      });
      heavy = this.turn.then(() => done);
    }
    await this.turn;
    this.signal.throwIfAborted();
  }
  async snapshot(input: string | Buffer) {
    this.signal.throwIfAborted();
    const dir = await (this.dir ??= mkdtemp(join(tmpdir(), 'quote-render-')));
    this.signal.throwIfAborted();
    const ext = typeof input === 'string' ? extname(input) : '.' + detectType(input).ext;
    const file = join(dir, String(this.index++) + ext);
    if (typeof input === 'string') await copyFile(input, file, constants.COPYFILE_FICLONE);
    else await writeFile(file, input, { flag: 'wx' });
    return file;
  }
  async dispose() {
    this.release?.();
    if (this.dir)
      await this.dir
        .then(dir => rm(dir, { recursive: true, force: true }))
        .catch(() => console.warn('[名言卡片] 截图临时目录清理失败'));
  }
}
