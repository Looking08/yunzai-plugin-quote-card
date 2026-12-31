import { readSettings } from "../../app/config.js";

// src/features/background/access.ts
function galleryVisible(settings, event) {
	return settings.listPublic || event?.IsMaster === true && (!settings.privateOnly || event.IsPrivate === true);
}
async function canManage(event) {
	return event.IsMaster === true && galleryVisible(await readSettings(), event);
}
function customAllowed(settings, event) {
	return !settings.privateOnly || galleryVisible(settings, event);
}

export { canManage, customAllowed, galleryVisible };