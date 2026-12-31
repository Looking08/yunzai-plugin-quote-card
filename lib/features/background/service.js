import { requestSignal } from "../../app/requests.js";
import { BG_DIR, MAX_SLOT, THUMB_DIR, clearBgFile, ensureBgDir, findBgFile, invalidateThumb, listBgSlots, withSlot } from "../../infrastructure/storage/backgrounds.js";
import { detectType } from "../../shared/images.js";
import { validImage } from "../../shared/validation.js";
import { previewTile } from "./preview.js";
import GalleryCard from "../../img/views/GalleryCard.js";
import { renderPrepared } from "../../services/renderer/index.js";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import React from "react";

// src/features/background/service.ts
const MAX_PREVIEW = 12;
function freeSlots(slots) {
	const used = new Set(slots);
	const max = Math.max(0, ...slots);
	return Array.from({ length: 100 }, (_, i) => (max + i) % 100 + 1).filter((n) => !used.has(n));
}
let allocation = Promise.resolve();
function appendBg(buf) {
	const task = allocation.then(async () => {
		const candidates = freeSlots(await listBgSlots());
		for (const slot of candidates) try {
			return {
				slot,
				type: await saveBg(slot, buf, false)
			};
		} catch (error) {
			if (!(error instanceof OccupiedSlot)) throw error;
		}
		throw new Error("背景槽位已满");
	});
	allocation = task.then(() => void 0, () => void 0);
	return task;
}
var OccupiedSlot = class extends Error {};
const saveBg = async (n, buf, overwrite = true) => {
	if (!await validImage(buf)) throw new Error("背景图片损坏或格式不受支持");
	return withSlot(n, async () => {
		if (!overwrite && await findBgFile(n)) throw new OccupiedSlot("槽位已被占用");
		return replaceBackground(n, buf);
	});
};
const replaceBackground = async (n, buf) => {
	const type = detectType(buf);
	await ensureBgDir();
	const target = path.join(BG_DIR, `custom-${n}.${type.ext}`);
	const tmp = path.join(BG_DIR, randomUUID());
	try {
		await fs.writeFile(tmp, buf, { flag: "wx" });
		requestSignal().throwIfAborted();
		await fs.rename(tmp, target);
		for (const name of await fs.readdir(BG_DIR)) if (name.startsWith("custom-" + n + ".") && name !== path.basename(target)) await fs.rm(path.join(BG_DIR, name), { force: true });
		await invalidateThumb(n).catch(() => console.warn("[名言卡片] 清理旧缩略图失败"));
	} finally {
		await fs.rm(tmp, { force: true });
	}
	return type;
};
const pickBackground = async () => {
	try {
		const slots = await listBgSlots();
		if (!slots.length) return "";
		const pick = slots[Math.floor(Math.random() * slots.length)];
		const file = await findBgFile(pick);
		if (!file) return "";
		return pathToFileURL(file).href;
	} catch (err) {
		logger.error(`[名言卡片] 加载背景失败: ${err.message}`);
		return "";
	}
};
/** 缩略图最长边：列表页每格只有 275px 高，喂原图纯属浪费 */
const THUMB_WIDTH = 480;
async function version(file) {
	const { dev, ino, size, mtimeNs, ctimeNs } = await fs.stat(file, { bigint: true });
	return createHash("sha256").update([
		file,
		dev,
		ino,
		size,
		mtimeNs,
		ctimeNs
	].join(":")).digest("hex");
}
const building = /* @__PURE__ */ new Map();
async function ensureThumb(slot, file) {
	const id = await version(file);
	const out = path.join(THUMB_DIR, `custom-${slot}.${id}.webp`);
	const existing = building.get(out);
	if (existing) return existing;
	const task = (async () => {
		if (await validImage(out)) return out;
		const buf = await previewTile(file, THUMB_WIDTH);
		return withSlot(slot, async () => {
			if (await findBgFile(slot) !== file || await version(file) !== id) return null;
			await fs.mkdir(THUMB_DIR, { recursive: true });
			const tmp = path.join(THUMB_DIR, randomUUID());
			try {
				await fs.writeFile(tmp, buf, { flag: "wx" });
				requestSignal().throwIfAborted();
				await invalidateThumb(slot);
				requestSignal().throwIfAborted();
				await fs.rename(tmp, out);
				return out;
			} finally {
				await fs.rm(tmp, { force: true });
			}
		});
	})();
	building.set(out, task);
	try {
		return await task;
	} finally {
		building.delete(out);
	}
}
/** 按槽位顺序读取背景图，供列表页渲染 */
const collectBgItems = async (slots) => {
	const items = [];
	for (const slot of slots) {
		requestSignal().throwIfAborted();
		const file = await findBgFile(slot);
		if (!file) continue;
		const thumb = await ensureThumb(slot, file).catch(() => null);
		const src = thumb ? pathToFileURL(thumb).href : "";
		let size = "";
		try {
			const stat = await fs.stat(file);
			size = stat.size >= 1048576 ? `${(stat.size / 1024 / 1024).toFixed(1)}MB` : `${Math.round(stat.size / 1024)}KB`;
		} catch {
			size = "";
		}
		items.push({
			slot,
			src,
			size
		});
	}
	return items;
};
const renderBackgroundList = async (items, total, listPublic, canEdit, page = 1, pages = 1, chat = false) => {
	return renderPrepared(async (files) => {
		const snapshots = await Promise.all(items.map(async (item) => {
			if (!item.src.startsWith("file:")) return item;
			const src = await files.snapshot(fileURLToPath(item.src)).then(encodeURIComponent).catch(() => "");
			return {
				...item,
				src
			};
		}));
		if (items.length && !snapshots.some((item) => item.src)) throw new Error("背景预览暂不可用，请重试");
		return React.createElement(GalleryCard, {
			items: snapshots,
			total,
			listPublic,
			canEdit,
			page,
			pages,
			chat
		});
	}, 90);
};

export { MAX_PREVIEW, MAX_SLOT, appendBg, clearBgFile, collectBgItems, findBgFile, freeSlots, listBgSlots, pickBackground, renderBackgroundList, saveBg };