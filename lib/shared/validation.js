import { downloadImage } from "../infrastructure/network/images.js";
import sharp from "sharp";
import { fileURLToPath } from "node:url";

// src/shared/validation.ts
const decoder = (input) => sharp(input, {
	limitInputPixels: 64e6,
	failOn: "warning"
});
async function validImage(input, files) {
	try {
		const image = decoder(input);
		const { format, width, height } = await image.metadata();
		if (![
			"jpeg",
			"png",
			"gif",
			"webp"
		].includes(format)) return false;
		if (files) await files.reserve(width * height);
		await image.resize(1, 1).raw().toBuffer();
		return true;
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

export { checkedSource, decoder, validImage };