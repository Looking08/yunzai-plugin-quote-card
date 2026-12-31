// src/services/message/receipt.ts
function hasReceipt(value, depth = 0) {
	if (!value || typeof value !== "object" || depth > 4) return false;
	const obj = value;
	return [
		"id",
		"message_id",
		"messageId",
		"MessageId"
	].some((key) => key in obj) || [
		"data",
		"failure",
		"response",
		"media",
		"message"
	].some((key) => hasReceipt(obj[key], depth + 1));
}
const unsupported = "MESSAGE_COMBINATION_UNSUPPORTED";
const keyboardErrors = /* @__PURE__ */ new Set([
	"keyboard is not supported for msg_type 7",
	"msg_type 7 does not support keyboard",
	"keyboard is not supported for msg_type 2",
	"msg_type 2 does not support keyboard",
	"keyboard is not supported for this message type",
	"当前消息类型不支持按钮组",
	"当前消息类型不支持按钮"
]);
function rejectedKeyboard(value) {
	if (!value || typeof value !== "object") return false;
	const body = value;
	const code = Number(body.err_code ?? body.code);
	const msg = String(body.message ?? body.msg ?? body.err_msg ?? "").trim().toLowerCase().replace(/[。.!]$/, "");
	return Number.isSafeInteger(code) && code > 0 && code < 5e7 && code !== 304057 && keyboardErrors.has(msg);
}
function rejection(result, withButtons) {
	if (hasReceipt(result)) return;
	const media = result.media;
	if (media?.rejectedBeforeDelivery === false) return;
	if (media?.stage === "prepare" || media?.rejectedBeforeDelivery === true || result.message === "媒体上传失败") return media?.reason ?? "UPLOAD_FAILED";
	if (withButtons && (rejectedKeyboard(result.message) || rejectedKeyboard(result.data) || media?.reason === unsupported && rejectedKeyboard(media.failure))) return unsupported;
}

export { rejection };