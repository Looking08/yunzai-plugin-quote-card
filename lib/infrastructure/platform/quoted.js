// src/infrastructure/platform/quoted.ts
/** 提取引用消息中的纯文本 */
const extractText = (quoted) => {
	if (!quoted) return "";
	const segments = Array.isArray(quoted.message) ? quoted.message : [];
	if (!segments.length) return String(quoted.raw_message ?? "");
	return segments.filter((item) => item?.type === "text").map((item) => String(item.data?.text ?? "")).join("");
};
/** 提取引用消息中的图片地址 */
const extractImageUrls = (quoted) => {
	if (!quoted) return [];
	return (Array.isArray(quoted.message) ? quoted.message : []).filter((item) => item?.type === "image").map((item) => String(item.data?.url ?? item.data?.file ?? "")).filter(Boolean);
};
/** 引用消息的发送者 QQ */
const extractUserId = (quoted) => {
	if (!quoted) return "";
	const id = quoted.user_id ?? quoted.sender?.user_id ?? "";
	return String(id).trim();
};
/** 引用消息的发送者昵称（群名片优先） */
const extractUserName = (quoted) => {
	if (!quoted) return "";
	return quoted.sender?.card || quoted.sender?.nickname || "";
};
const slotDigits = (text) => text.replace(/<[^>]*>/g, "").trim().match(/名言(?:添加|删除)照片(\d+)$/)?.[1];
const parseSlot = (text) => Number(slotDigits(text) ?? 0);
const parseExplicitSlot = (text) => {
	const digits = slotDigits(text);
	return digits === void 0 ? 0 : Number(digits) || -1;
};
/**
* 从框架标准化后的 MessageContent 中取被引用消息（QQ 官方机器人等）
* QQ 侧结构：message_scene.ext 里有 ref_msg_idx，msg_elements 里带被引用消息的正文与作者
*/
const fromNormalizedContent = (content) => {
	if (!content || typeof content !== "object") return null;
	const refId = content.replyReferenceId;
	if (!refId) return null;
	const flat = [];
	const walk = (list) => {
		for (const item of list) {
			if (!item || typeof item !== "object") continue;
			flat.push(item);
			if (Array.isArray(item.content?.elements)) walk(item.content.elements);
		}
	};
	if (Array.isArray(content.elements)) walk(content.elements);
	if (!flat.length) return null;
	const hit = flat.find((item) => item.referenceId && String(item.referenceId) === String(refId)) ?? [...flat].reverse().find((item) => String(item.text ?? "").trim() || (item.attachments?.length ?? 0) > 0);
	if (!hit) return null;
	return {
		text: String(hit.text ?? ""),
		imageUrls: (Array.isArray(hit.attachments) ? hit.attachments : []).filter((item) => item?.Type === "image" && item?.Url).map((item) => String(item.Url)),
		userId: String(hit.userId ?? hit.author?.UserId ?? "").trim(),
		userName: String(hit.userName ?? hit.author?.UserName ?? "").trim()
	};
};
/**
* 解析当前消息引用的那条消息
* 1) QQ 官方机器人：平台直接下发被引用消息，读 event.MessageContent
* 2) OneBot（NapCat / Lagrange）：event.ReplyId + get_msg 拉取
*/
const resolveQuoted = async (event, getMessage) => {
	const direct = fromNormalizedContent(event?.MessageContent);
	if (direct) return direct;
	const replyId = event?.ReplyId ?? event?.ReplyID;
	if (replyId && getMessage) try {
		const quoted = (await getMessage(String(replyId)))?.data ?? null;
		if (quoted) return {
			text: extractText(quoted),
			imageUrls: extractImageUrls(quoted),
			userId: extractUserId(quoted),
			userName: extractUserName(quoted)
		};
	} catch (err) {
		logger.warn(`[名言卡片] 拉取引用消息失败: ${err.message}`);
	}
	return null;
};
/** 诊断用：把事件里与引用相关的字段摘出来，便于排查平台差异 */
const describeQuoteContext = (event) => {
	const content = event?.MessageContent ?? {};
	const brief = {
		ReplyId: event?.ReplyId ?? null,
		replyReferenceId: content.replyReferenceId ?? null,
		referenceId: content.referenceId ?? null,
		ext: content.context ?? null,
		elements: (Array.isArray(content.elements) ? content.elements : []).map((item) => ({
			referenceId: item?.referenceId ?? null,
			text: String(item?.text ?? "").slice(0, 30),
			userId: item?.userId ?? null,
			userName: item?.userName ?? null
		}))
	};
	return JSON.stringify(brief).slice(0, 600);
};

export { describeQuoteContext, extractImageUrls, extractText, extractUserId, extractUserName, parseExplicitSlot, parseSlot, resolveQuoted };