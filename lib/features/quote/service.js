import { checkedSource } from "../../shared/validation.js";
import QuoteCard from "../../img/views/QuoteCard.js";
import { readSettings } from "../../app/config.js";
import { renderPrepared, rendererSignal } from "../../services/renderer/index.js";
import { resolveAvatarUrl } from "../../infrastructure/platform/avatar.js";
import React from "react";

// src/features/quote/service.ts
const rows = (value, columns) => value.replace(/\r\n?/g, "\n").split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(Array.from(line).length / columns)), 0);
const contentHeight = (text, name) => rows(text, 19) * 75 + rows(name, 10) * 65;
function cardSize(width, height, text, name) {
	const estimate = 1700 + contentHeight(text, name);
	const safeWidth = Math.min(width, Math.floor(192e5 / estimate));
	if (safeWidth < 480) throw new Error("内容过长，请分段生成名言卡片");
	return {
		width: safeWidth,
		height: Math.round(height * safeWidth / width)
	};
}
/**
* 渲染名言卡片为图片 Buffer
*
* 由 jsxp 编译并截图。
* 截取完整正文，长文与署名会自动撑高画布。
*/
const renderQuoteCard = async (options) => {
	const generation = rendererSignal();
	const settings = await readSettings();
	generation.throwIfAborted();
	const size = cardSize(settings.width, settings.height, options.text.trim(), options.senderName);
	const estimate = 400 + contentHeight(options.text, options.senderName);
	const pixels = Math.ceil(size.width * Math.max(size.height, estimate * size.width / 1280));
	const waitingBytes = [
		options.text,
		options.senderName,
		options.avatarUrl,
		options.bgImage
	].reduce((total, value) => total + Buffer.byteLength(value ?? ""), 0);
	return renderPrepared(async (files) => {
		await files.reserve(pixels);
		const [avatar, bgImage] = await Promise.all([checkedSource(options.avatarUrl || resolveAvatarUrl(options.qq ?? "", options.botId), files), checkedSource(options.bgImage || "", files)]);
		return React.createElement(QuoteCard, {
			bgColor: options.bgColor,
			bgImage,
			backgroundFit: settings.backgroundFit,
			backgroundX: settings.backgroundX,
			backgroundY: settings.backgroundY,
			avatar,
			text: options.text,
			senderName: options.senderName,
			...size
		});
	}, settings.quality, {
		pixels,
		waitingBytes
	});
};

export { cardSize, renderQuoteCard };