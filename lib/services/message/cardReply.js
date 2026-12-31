import { requestSignal } from "../../app/requests.js";
import { rejection } from "./receipt.js";
import { buttonLayout, keyboard } from "./buttonLayout.js";
import { Format, ResultCode, useMessage } from "alemonjs";

// src/services/message/cardReply.ts
const retryReasons = /* @__PURE__ */ new Set([
	"MESSAGE_COMBINATION_UNSUPPORTED",
	"MEDIA_QUOTA_EXCEEDED",
	"MEDIA_USAGE_UNSUPPORTED"
]);
async function sendCard(event, rendered, actions, fallback, { caption = "", onFailure, onDelivered, imageCommands = [], canSend } = {}) {
	const signal = requestSignal();
	const [message] = useMessage(event);
	const image = await Promise.resolve(rendered).catch((error) => {
		if (!signal.aborted) logger.error("[名言卡片] 出图失败", error);
		return null;
	});
	if (signal.aborted) return;
	const qq = event.Platform === "qq-bot";
	const rows = qq ? buttonLayout(actions) : [];
	const appendCommands = (text, buttons, shown = []) => {
		const known = /* @__PURE__ */ new Set([...shown, ...(text.match(/\/名言(?:照片列表\s*\d*|添加照片\d*|删除照片\d*|帮助|用法|添加说明|继续添加|取消添加|重试[a-f0-9]{32}|卡片)?/gu) ?? []).map((cmd) => cmd.replace(/\s/g, ""))]);
		return [text, ...buttons.flat().map(([, cmd]) => cmd).filter((cmd) => !known.has(cmd) && !text.split("\n").includes(cmd))].filter(Boolean).join("\n");
	};
	const deliver = async (format, buttons = []) => {
		if (canSend && !await canSend()) return;
		if (signal.aborted) return;
		if (buttons.length) format.addButtonGroup(keyboard(buttons));
		const target = event.name === "interaction.create" || event.name === "private.interaction.create" ? { eventId: event.EventId || event.MessageId } : { replyId: event.MessageId };
		const results = await message.send({
			format,
			...qq ? target : {}
		});
		const result = results?.length === 1 ? results[0] : void 0;
		if (result?.code === ResultCode.Ok) {
			if (!signal.aborted) onDelivered?.();
			return;
		}
		if (!qq || !result) return;
		return rejection(result, buttons.length > 0);
	};
	if (image && image.length) {
		const media = Format.create().addImage(image);
		if (caption) media.addText(caption);
		const reason = await deliver(media, rows);
		if (!reason) return;
		if (rows.length && retryReasons.has(reason)) {
			if (!await deliver(Format.create().addImage(image).addText(appendCommands(caption, rows, imageCommands)))) return;
		}
	}
	if (signal.aborted) return;
	const textRows = qq && onFailure ? buttonLayout(onFailure()) : rows;
	const reason = await deliver(Format.create().addText(fallback), textRows);
	if (textRows.length && reason && retryReasons.has(reason)) await deliver(Format.create().addText(appendCommands(fallback, textRows)));
}

export { sendCard };