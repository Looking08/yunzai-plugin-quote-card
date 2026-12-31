import { requestSignal } from "./requests.js";
import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";

// src/app/config.ts
const DEFAULT_SETTINGS = {
	width: 1280,
	height: 640,
	quality: 92,
	backgroundFit: "cover",
	backgroundX: 50,
	backgroundY: 50,
	privateOnly: false,
	listPublic: true
};
const SETTINGS_FILE = path.join(process.cwd(), "data", "quote-card", "settings.json");
const clampInt = (value, min, max, fallback) => {
	const n = Math.round(Number(value));
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, n));
};
const toBool = (value, fallback) => {
	return value === void 0 ? fallback : value === true;
};
/** 归一化，防止写入非法值 */
const normalizeSettings = (input = {}, base = DEFAULT_SETTINGS) => ({
	width: clampInt(input.width ?? base.width, 480, 3840, base.width),
	height: clampInt(input.height ?? base.height, 240, 2160, base.height),
	quality: clampInt(input.quality ?? base.quality, 60, 100, base.quality),
	backgroundFit: input.backgroundFit === "contain" || input.backgroundFit === "cover" ? input.backgroundFit : base.backgroundFit,
	backgroundX: clampInt(input.backgroundX ?? base.backgroundX, 0, 100, base.backgroundX),
	backgroundY: clampInt(input.backgroundY ?? base.backgroundY, 0, 100, base.backgroundY),
	listPublic: input.privateOnly === true ? false : toBool(input.listPublic, base.listPublic),
	privateOnly: input.privateOnly === true || input.listPublic !== true && toBool(input.privateOnly, base.privateOnly)
});
let configured = false;
const readSettings = async () => {
	try {
		const raw = await fs.readFile(SETTINGS_FILE, "utf8");
		configured = true;
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || typeof parsed.listPublic !== "boolean" || parsed.privateOnly !== void 0 && typeof parsed.privateOnly !== "boolean") throw new Error("无效设置");
		return normalizeSettings(parsed, {
			...DEFAULT_SETTINGS,
			listPublic: false
		});
	} catch (error) {
		if (!configured && error.code === "ENOENT") return { ...DEFAULT_SETTINGS };
		configured = true;
		logger.warn("[名言卡片] 设置不可读，自定义背景仅限主人私聊");
		return {
			...DEFAULT_SETTINGS,
			listPublic: false,
			privateOnly: true
		};
	}
};
let writes = Promise.resolve();
const writeSettings = (patch) => {
	const task = writes.then(async () => {
		const next = normalizeSettings(patch, await readSettings());
		await fs.mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
		const tmp = SETTINGS_FILE + "." + randomUUID();
		try {
			await fs.writeFile(tmp, JSON.stringify(next, null, 2), {
				flag: "wx",
				mode: 384
			});
			requestSignal().throwIfAborted();
			await fs.rename(tmp, SETTINGS_FILE);
			configured = true;
			return next;
		} finally {
			await fs.rm(tmp, { force: true });
		}
	});
	writes = task.then(() => void 0, () => void 0);
	return task;
};
const DEFAULT_CARD_SETTINGS = DEFAULT_SETTINGS;

export { DEFAULT_CARD_SETTINGS, normalizeSettings, readSettings, writeSettings };