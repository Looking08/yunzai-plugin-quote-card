import { getConfigValue } from "alemonjs";

// src/infrastructure/platform/avatar.ts
/** QQ 号头像地址；只接受纯数字 QQ 号 */
const qqAvatarUrl = (qq) => /^\d{4,}$/.test(qq ?? "") ? `https://q1.qlogo.cn/g?b=qq&s=640&nk=${qq}` : "";
/** QQ 官方机器人：openid 头像（qqapp 接口需要 AppID，优先用事件里的 BotId） */
const qqBotAvatarUrl = (openid, botId) => {
	if (!openid) return "";
	let appId = botId ?? "";
	if (!appId) try {
		const cfg = getConfigValue() ?? {};
		appId = cfg?.["qq-bot"]?.app_id ?? cfg?.["@alemonjs/qq-bot"]?.app_id ?? "";
	} catch {
		appId = "";
	}
	return appId ? `https://q.qlogo.cn/qqapp/${appId}/${openid}/640` : "";
};
/** 按账号形态挑头像：纯数字走 QQ 号头像，否则按官方机器人 openid 处理 */
const resolveAvatarUrl = (id, botId) => qqAvatarUrl(id) || qqBotAvatarUrl(id, botId);

export { qqAvatarUrl, qqBotAvatarUrl, resolveAvatarUrl };