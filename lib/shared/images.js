// src/shared/images.ts
const IMG_TYPES = [
	{
		ext: "jpg",
		mime: "image/jpeg",
		test: (b) => b[0] === 255 && b[1] === 216
	},
	{
		ext: "png",
		mime: "image/png",
		test: (b) => b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71
	},
	{
		ext: "webp",
		mime: "image/webp",
		test: (b) => b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70 && b[8] === 87 && b[9] === 69 && b[10] === 66 && b[11] === 80
	},
	{
		ext: "gif",
		mime: "image/gif",
		test: (b) => b[0] === 71 && b[1] === 73 && b[2] === 70 && b[3] === 56
	}
];
const EXT_MIME = {
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
	gif: "image/gif"
};
const detectType = (buf) => IMG_TYPES.find((t) => t.test(buf)) ?? {
	ext: "jpg",
	mime: "image/jpeg"
};

export { EXT_MIME, detectType };