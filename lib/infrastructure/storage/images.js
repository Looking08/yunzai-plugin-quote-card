import { EXT_MIME } from "../../shared/images.js";
import path from "node:path";
import fs from "node:fs/promises";

// src/infrastructure/storage/images.ts
/** 本地文件转 data URL（渲染时内嵌，避免 file:// 被拦） */
const fileToDataUrl = async (file) => {
	try {
		const buf = await fs.readFile(file);
		const ext = path.extname(file).slice(1).toLowerCase();
		return `data:${EXT_MIME[ext] ?? "image/jpeg"};base64,${buf.toString("base64")}`;
	} catch {
		return "";
	}
};

export { fileToDataUrl };