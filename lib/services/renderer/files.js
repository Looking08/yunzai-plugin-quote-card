import { detectType } from "../../shared/images.js";
import { extname, join } from "node:path";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";

// src/services/renderer/files.ts
let heavy = Promise.resolve();
var RenderFiles = class {
	signal;
	dir;
	index = 0;
	pixels = 0;
	turn;
	release;
	constructor(signal = new AbortController().signal) {
		this.signal = signal;
	}
	async reserve(pixels) {
		this.signal.throwIfAborted();
		this.pixels += pixels;
		if (this.pixels > 12e6 && !this.turn) {
			this.turn = heavy;
			const done = new Promise((resolve) => {
				this.release = resolve;
			});
			heavy = this.turn.then(() => done);
		}
		await this.turn;
		this.signal.throwIfAborted();
	}
	async snapshot(input) {
		this.signal.throwIfAborted();
		const dir = await (this.dir ??= mkdtemp(join(tmpdir(), "quote-render-")));
		this.signal.throwIfAborted();
		const ext = typeof input === "string" ? extname(input) : "." + detectType(input).ext;
		const file = join(dir, String(this.index++) + ext);
		if (typeof input === "string") await copyFile(input, file, constants.COPYFILE_FICLONE);
		else await writeFile(file, input, { flag: "wx" });
		return file;
	}
	async dispose() {
		this.release?.();
		if (this.dir) await this.dir.then((dir) => rm(dir, {
			recursive: true,
			force: true
		})).catch(() => console.warn("[名言卡片] 截图临时目录清理失败"));
	}
};

export { RenderFiles };