import { downloadImage } from "../infrastructure/network/images.js";
import { decodeImage } from "./decode.js";
import { imageSize } from "image-size";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// src/shared/validation.ts
const limitInputPixels = 64e6;
async function validImage(input, files) {
	try {
		const bytes = typeof input === "string" ? await readFile(input) : input;
		const { type, width, height } = imageSize(bytes);
		if (!type || ![
			"jpg",
			"png",
			"gif",
			"webp"
		].includes(type)) return false;
		if (!width || !height || width * height > limitInputPixels) return false;
		if (files) await files.reserve(width * height);
		return await decodeImage(bytes, width, height);
	} catch {
		return false;
	}
}
async function checkedSource(source, files) {
	if (!source) return "";
	try {
		let input;
		if (source.startsWith("file:")) input = fileURLToPath(source);
		else if (source.startsWith("data:")) {
			const data = /^data:image\/(?:jpe?g|png|webp|gif);base64,/i.exec(source);
			if (!data || source.length > 28e6) return "";
			input = Buffer.from(source.slice(data[0].length), "base64");
		} else if (/^https?:\/\//i.test(source)) input = await downloadImage(source, 5e3, files.signal);
		else return "";
		const file = await files.snapshot(input);
		return await validImage(file, files) ? encodeURIComponent(file) : "";
	} catch {
		return "";
	}
}

export { checkedSource, validImage };