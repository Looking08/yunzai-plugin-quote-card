import { scoped } from "../../app/requests.js";
import { MAX_SLOT, listBgSlots } from "../../infrastructure/storage/backgrounds.js";
import { galleryVisible } from "../../features/background/access.js";
import { collectBgItems, renderBackgroundList } from "../../features/background/service.js";
import { galleryPage, instructions, more } from "../../features/background/actions.js";
import { help } from "../../features/quote/actions.js";
import { readSettings } from "../../app/config.js";
import { sendCard } from "../../services/message/cardReply.js";
import { useCardEvent } from "../../services/message/types.js";

// src/response/background-list/res.ts
var res_default = scoped(async () => {
	const event = useCardEvent();
	const settings = await readSettings();
	const { listPublic } = settings;
	const master = event.IsMaster === true;
	if (!galleryVisible(settings, event)) return;
	const canSend = async () => galleryVisible(await readSettings(), event);
	const slots = await listBgSlots();
	const requested = Number(event.MessageText?.replace(/<[^>]*>/g, "").match(/名言照片列表\s*(\d+)/)?.[1] ?? 1);
	const { page, pages, actions, slots: shown } = galleryPage(slots, requested, master);
	if (!slots.length) return sendCard(event, false, master ? [[more, instructions]] : [[help]], "暂无自定义背景，当前使用默认插画。", { canSend });
	const caption = `共 ${slots.length} 张背景 · 第 ${page}/${pages} 页` + (master ? `\n剩余 ${100 - slots.length} 个空闲槽位` : "");
	const items = await collectBgItems(shown).catch(() => []);
	const available = items.filter((item) => item.src).length;
	const image = available ? renderBackgroundList(items, slots.length, listPublic, master, page, pages, true) : null;
	const withRetry = [[["重试", "/名言照片列表" + page]], ...actions];
	return sendCard(event, image, available < shown.length ? withRetry : actions, caption + "\n背景编号 " + shown.join("、"), {
		caption,
		canSend,
		onFailure: () => withRetry
	});
});

export { res_default as default };