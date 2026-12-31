import { scoped } from "../../app/requests.js";
import { MAX_SLOT, listBgSlots } from "../../infrastructure/storage/backgrounds.js";
import { canManage } from "../../features/background/access.js";
import "../../features/background/service.js";
import { gallery } from "../../features/quote/actions.js";
import { MESSAGE_EVENTS } from "../../services/message/types.js";
import { sendCard } from "../../services/message/cardReply.js";
import { more } from "../../features/background/actions.js";
import { consumeUpload } from "../../services/message/session.js";
import res_default from "./res.js";
import { useEvent } from "alemonjs";

// src/response/background-add/follow.ts
var follow_default = scoped(async () => {
	const [ref, next] = useEvent({ selects: [...MESSAGE_EVENTS] });
	const e = ref.current;
	if (!e.MessageMedia?.some((media) => media.Type === "image" && media.Url)) return next();
	const state = consumeUpload(e);
	if (state === "none") return next();
	if (state === "expired") {
		if (!await canManage(e)) return next();
		const full = (await listBgSlots()).length >= 100;
		await sendCard(e, false, [[full ? gallery : more]], "等待已过期，本次图片未保存。");
		return next();
	}
	return res_default();
});

export { follow_default as default };