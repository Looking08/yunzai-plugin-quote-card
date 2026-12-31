import HelpCard from "../../img/views/HelpCard.js";
import { readSettings } from "../../app/config.js";
import { renderPage, rendererSignal } from "../../services/renderer/index.js";
import fs from "node:fs/promises";
import React from "react";

// src/features/help/service.ts
/** 读 package.json 的版本号（src 与 lib 两种层级都能命中） */
const readVersion = async () => {
	try {
		const raw = await fs.readFile(new URL("../../../package.json", import.meta.url), "utf8");
		return JSON.parse(raw).version ?? "1.0.0";
	} catch {
		return "1.0.0";
	}
};
const renderHelp = async (master = false) => {
	const generation = rendererSignal();
	const { listPublic } = await readSettings();
	const version = await readVersion();
	generation.throwIfAborted();
	return {
		image: await renderPage(React.createElement(HelpCard, {
			master,
			version,
			listPublic
		}), 92),
		version,
		listPublic
	};
};

export { readVersion, renderHelp };