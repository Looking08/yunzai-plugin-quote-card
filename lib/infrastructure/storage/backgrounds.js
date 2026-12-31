import { requestSignal } from "../../app/requests.js";
import path from "node:path";
import fs from "node:fs/promises";

// src/infrastructure/storage/backgrounds.ts
const MAX_SLOT = 100;
/** 背景槽位持久化目录（bind mount 到宿主机 ./data，容器重建不丢失） */
const BG_DIR = path.join(process.cwd(), "data", "quote-card", "backgrounds");
const THUMB_DIR = path.join(BG_DIR, ".thumbs");
const ensureBgDir = async () => {
	await fs.mkdir(BG_DIR, { recursive: true });
};
const findBgFile = async (n) => {
	try {
		const hit = (await fs.readdir(BG_DIR)).find((f) => f.startsWith(`custom-${n}.`));
		return hit ? path.join(BG_DIR, hit) : null;
	} catch {
		return null;
	}
};
const pending = /* @__PURE__ */ new Map();
async function withSlot(n, work) {
	const task = (pending.get(n) ?? Promise.resolve()).then(work);
	const done = task.then(() => void 0, () => void 0);
	pending.set(n, done);
	try {
		return await task;
	} finally {
		if (pending.get(n) === done) pending.delete(n);
	}
}
async function invalidateThumb(n) {
	const names = await fs.readdir(THUMB_DIR).catch((err) => {
		if (err.code === "ENOENT") return [];
		throw err;
	});
	for (const name of names) if (name.startsWith("custom-" + n + ".")) await fs.rm(path.join(THUMB_DIR, name), { force: true });
}
const clearBgFile = (n) => withSlot(n, async () => {
	await ensureBgDir();
	for (const f of await fs.readdir(BG_DIR)) {
		requestSignal().throwIfAborted();
		if (f.startsWith(`custom-${n}.`)) await fs.unlink(path.join(BG_DIR, f));
	}
	await invalidateThumb(n);
});
const listBgSlots = async () => {
	try {
		const files = await fs.readdir(BG_DIR);
		const set = /* @__PURE__ */ new Set();
		for (const f of files) {
			const m = f.match(/^custom-(\d+)\./);
			if (m && Number(m[1]) >= 1 && Number(m[1]) <= 100) set.add(Number(m[1]));
		}
		return [...set].sort((a, b) => a - b);
	} catch {
		return [];
	}
};

export { BG_DIR, MAX_SLOT, THUMB_DIR, clearBgFile, ensureBgDir, findBgFile, invalidateThumb, listBgSlots, withSlot };