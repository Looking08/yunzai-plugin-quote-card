import { scoped } from "../../app/requests.js";
import { MAX_SLOT, clearBgFile, findBgFile, listBgSlots } from "../../infrastructure/storage/backgrounds.js";
import { canManage } from "../../features/background/access.js";
import { useCardEvent } from "../../services/message/types.js";
import { sendCard } from "../../services/message/cardReply.js";
import { deletedActions, more } from "../../features/background/actions.js";
import { gallery, help } from "../../features/quote/actions.js";
import "../../features/background/service.js";
import { parseSlot } from "../../infrastructure/platform/quoted.js";

// src/response/background-delete/res.ts
/**
* /名言删除照片N —— 主人删除指定槽位的背景
* 对应原插件 QuoteCard.delBg
*/
var res_default = scoped(async () => {
	const event = useCardEvent();
	const reply = (text) => sendCard(event, false, [[help]], text);
	if (event.IsMaster !== true) {
		await reply("⚠️ 只有主人可以删除名言背景");
		return;
	}
	if (!await canManage(event)) return reply("请在主人私聊中管理背景。");
	const n = parseSlot(event.MessageText ?? "");
	if (n < 1 || n > 100) {
		await sendCard(event, false, [[gallery]], `⚠️ 槽位仅支持 1~${100}，例如 /名言删除照片1`);
		return;
	}
	if (!await findBgFile(n)) return sendCard(event, false, [[gallery]], `⚠️ 编号 ${n} 的背景不存在。`);
	await clearBgFile(n);
	if (await findBgFile(n)) return sendCard(event, false, [[gallery]], "删除失败，请检查目录写入权限。");
	const count = (await listBgSlots()).length;
	return sendCard(event, false, count ? deletedActions : [[more, help]], `✅ 已删除编号 ${n} 的背景。\n` + (count ? `当前剩余 ${count} 张背景。` : "当前将使用默认插画生成名言卡片。"), { canSend: () => canManage(event) });
});

export { res_default as default };