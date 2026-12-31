import { requestSignal, scoped } from "../../app/requests.js";
import { MAX_SLOT, listBgSlots } from "../../infrastructure/storage/backgrounds.js";
import { canManage } from "../../features/background/access.js";
import { UploadPreview } from "../../features/background/preview.js";
import { endUpload } from "../../services/message/session.js";
import { useCardEvent } from "../../services/message/types.js";
import { sendCard } from "../../services/message/cardReply.js";
import { instructions, more, savedActions } from "../../features/background/actions.js";
import { gallery, help } from "../../features/quote/actions.js";
import { appendBg, saveBg } from "../../features/background/service.js";
import { downloadImage } from "../../infrastructure/network/images.js";
import { parseExplicitSlot, resolveQuoted } from "../../infrastructure/platform/quoted.js";
import { useMessage } from "alemonjs";

// src/response/background-add/res.ts
/**
* /名言添加照片 / /名言添加照片N —— 主人发送图片保存为背景
* 支持一次多张：
*   不带数字 → 按顺序接在现有最大槽位后面
*   带数字   → 从该槽位开始依次占用
* 对应 Yunzai 插件 QuoteCard.addBg（v1.2.0 起的批量版）
*/
var res_default = scoped(async () => {
	const event = useCardEvent();
	const reply = (text) => sendCard(event, false, [[help]], text);
	if (event.IsMaster !== true) {
		await reply("⚠️ 只有主人可以添加名言背景");
		return;
	}
	endUpload(event);
	if (!await canManage(event)) return sendCard(event, false, [[help]], "请在主人私聊中管理背景。");
	const [message] = useMessage(event);
	const startSlot = parseExplicitSlot(String(event.MessageText ?? ""));
	if (startSlot > 100 || startSlot < 0) {
		await sendCard(event, false, [[gallery]], `⚠️ 槽位仅支持 1~${100}，例如 /名言添加照片10`);
		return;
	}
	let urls = (Array.isArray(event.MessageMedia) ? event.MessageMedia : []).filter((item) => item?.Type === "image").map((item) => String(item.Url ?? "")).filter(Boolean);
	if (!urls.length) urls = (await resolveQuoted(event, (messageId) => message.get({ messageId })))?.imageUrls ?? [];
	const seen = /* @__PURE__ */ new Set();
	const duplicates = [];
	const files = urls.map((url, i) => ({
		url,
		index: i + 1
	})).filter(({ url, index }) => {
		if (seen.has(url)) {
			duplicates.push(index);
			return false;
		}
		seen.add(url);
		return true;
	});
	if (!urls.length) {
		const full = (await listBgSlots()).length >= 100;
		await sendCard(event, false, full ? [[gallery, instructions]] : [[more, instructions]], "⚠️ 请附带图片（可一次发多张 + 命令，或引用一条带图消息）");
		return;
	}
	const exist = await listBgSlots();
	const limit = startSlot ? 100 - startSlot + 1 : 100 - exist.length;
	if (limit <= 0) return sendCard(event, false, [[gallery]], "背景槽位已满，请先删除或指定编号替换。");
	const targets = files.slice(0, limit);
	const dropped = files.slice(limit).map((f) => f.index);
	const saved = [];
	const failed = [];
	const previews = new UploadPreview();
	try {
		for (let i = 0; i < targets.length; i++) {
			if (requestSignal().aborted) return;
			const { url, index } = targets[i];
			try {
				const buf = await downloadImage(url);
				if (!await canManage(event)) return;
				const slot = startSlot ? startSlot + i : (await appendBg(buf)).slot;
				if (startSlot) await saveBg(slot, buf);
				saved.push(slot);
				await previews.add(buf);
			} catch (error) {
				logger.warn(`[名言卡片] 保存第 ${index} 张图片失败: ${error.message}`);
				failed.push(index);
			}
		}
		const notes = [];
		if (duplicates.length) notes.push(`第 ${duplicates.join("、")} 张重复，已跳过。`);
		if (failed.length) notes.push(`第 ${failed.join("、")} 张保存失败，请检查图片后重发。`);
		if (dropped.length) notes.push(`第 ${dropped.join("、")} 张超出容量，未保存。`);
		const count = (await listBgSlots()).length;
		if (!saved.length) return sendCard(event, false, count >= 100 ? [[gallery, instructions]] : [[more, instructions]], notes.join("\n"));
		const replaced = saved.filter((slot) => exist.includes(slot));
		const status = failed.length || dropped.length ? "⚠️" : "✅";
		const result = saved.length === 1 ? `已${replaced.length ? "替换" : "保存"}编号 ${saved[0]} 的背景。` : `已保存 ${saved.length} 张背景，编号 ${saved.join("、")}。`;
		if (saved.length > 1 && replaced.length) notes.unshift(`其中替换了 ${replaced.length} 张。`);
		const fallback = [
			status + " " + result,
			...notes,
			`当前共有 ${count} 张背景。`
		].join("\n");
		const caption = previews.count < saved.length ? fallback + "\n仅预览前 " + previews.count + " 张。" : fallback;
		return await sendCard(event, previews.render(), savedActions(count >= 100), fallback, {
			caption,
			canSend: () => canManage(event)
		});
	} finally {
		await previews.dispose();
	}
});

export { res_default as default };