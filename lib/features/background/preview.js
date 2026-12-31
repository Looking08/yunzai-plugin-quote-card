import { RenderFiles } from "../../services/renderer/files.js";
import { renderPrepared } from "../../services/renderer/index.js";
import { decoder, validImage } from "../../shared/validation.js";
import React from "react";

// src/features/background/preview.ts
function sheet(content, style) {
	return React.createElement("html", null, React.createElement("body", { style: {
		margin: 0,
		width: "fit-content",
		...style
	} }, content));
}
function previewTile(file, limit = 1600) {
	return renderPrepared(async (files) => {
		const snapshot = await files.snapshot(file);
		const { width, height } = await decoder(snapshot).metadata();
		await files.reserve(width * height);
		if (!await validImage(snapshot)) throw new Error("背景图片不可读");
		return sheet(React.createElement("img", {
			src: encodeURIComponent(snapshot),
			style: {
				display: "block",
				maxWidth: limit,
				maxHeight: limit
			}
		}), { background: "#fff" });
	}, limit === 480 ? 80 : 90);
}
var UploadPreview = class {
	staging = new RenderFiles();
	files = [];
	bytes = 0;
	pixels = 0;
	full = false;
	get count() {
		return this.files.length;
	}
	async add(buf) {
		if (this.full || this.count >= 12) return;
		try {
			const { width, height } = await decoder(buf).metadata();
			this.bytes += buf.length;
			this.pixels += width * height;
			if (this.bytes > 41943040 || this.pixels > 64e6) {
				this.full = true;
				return;
			}
			this.files.push(await this.staging.snapshot(buf));
		} catch {
			this.full = true;
		}
	}
	async render() {
		if (!this.count) return null;
		if (this.count === 1) return previewTile(this.files[0]);
		const columns = Math.min(4, Math.ceil(Math.sqrt(this.count)));
		const content = this.files.map((file, key) => React.createElement("img", {
			key,
			src: encodeURIComponent(file),
			style: {
				display: "block",
				width: 360,
				height: 256,
				objectFit: "contain",
				background: "#fcf6e9"
			}
		}));
		return renderPrepared(async (files) => {
			await files.reserve(this.pixels);
			return sheet(content, {
				display: "grid",
				gridTemplateColumns: "repeat(" + columns + ",360px)",
				padding: 12,
				gap: 12,
				background: "#e4dbc6"
			});
		}, 90);
	}
	async dispose() {
		await this.staging.dispose();
	}
};

export { UploadPreview, previewTile };