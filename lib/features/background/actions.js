import { MAX_SLOT } from "../../infrastructure/storage/backgrounds.js";
import { gallery, help } from "../quote/actions.js";
import { MAX_PREVIEW } from "./service.js";

// src/features/background/actions.ts
const more = ["继续添加", "/名言继续添加"];
const instructions = ["添加说明", "/名言添加说明"];
const savedActions = (full) => full ? [[gallery, help]] : [[more, gallery]];
const deletedActions = [[gallery, more]];
function galleryPage(slots, requested, master) {
	const pages = Math.max(1, Math.ceil(slots.length / 12));
	const page = Math.max(1, Math.min(requested, pages));
	const nav = [];
	if (page > 1) nav.push(["上一页", "/名言照片列表" + (page - 1)]);
	if (page < pages) nav.push(["下一页", "/名言照片列表" + (page + 1)]);
	return {
		page,
		pages,
		actions: [nav, master && slots.length < 100 ? [help, more] : [help]],
		slots: slots.slice((page - 1) * 12, page * 12)
	};
}

export { deletedActions, galleryPage, instructions, more, savedActions };