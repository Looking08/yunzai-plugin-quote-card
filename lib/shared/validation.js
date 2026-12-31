import { downloadImage } from "../infrastructure/network/images.js";
import sharp from "sharp";
import { fileURLToPath } from "node:url";

// src/shared/validation.ts
const decoder = (input) => sharp(input, {
	limitInputPixels: 64e6,
	failOn: "warning"
});
async function validImage(input) {
	try {
		const image = decoder(input);
		const { format } = await image.metadata();
		if (![
			"jpeg",
			"png",
			"gif",
			"webp"
		].includes(format)) return false;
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
		const { width, height } = await decoder(file).metadata();
		await files.reserve(width * height);
		return await validImage(file) ? encodeURIComponent(file) : "";
	} catch {
		return "";
	}
}

export { checkedSource, decoder, validImage };