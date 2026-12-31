import { Page, Section } from "../components/Page.js";
import { Icon } from "../components/Icon.js";
import { line, muted, red, serif, teal } from "../theme/index.js";
import React from "react";

// src/img/views/GalleryCard.tsx
function GalleryCard({ items, total, page = 1, pages = 1, listPublic = true, canEdit = false, chat = false, art }) {
	return /* @__PURE__ */ React.createElement(Page, {
		art,
		title: "背景相册",
		tag: "名言卡片",
		subtitle: (chat ? "" : "共 " + total + " 张　·　") + (listPublic ? "公开相册" : "仅主人可见"),
		footer: !total ? "名言卡片自带默认插画" : !chat && pages > 1 ? "翻页指令　/名言照片列表" + (page < pages ? page + 1 : 1) : "生成卡片时随机选取一张背景"
	}, !chat && /* @__PURE__ */ React.createElement(Section, {
		title: "相册目录",
		extra: "第 " + page + " / " + pages + " 页"
	}), items.length ? /* @__PURE__ */ React.createElement("div", { style: {
		display: "grid",
		gridTemplateColumns: "repeat(2,minmax(0,1fr))",
		gap: 28
	} }, items.map(({ slot, src, size }) => /* @__PURE__ */ React.createElement("div", {
		key: slot,
		style: {
			background: "#fffefa",
			padding: 14,
			borderRadius: 18,
			border: "2px solid " + line,
			boxShadow: "0 6px 12px #42341a0b"
		}
	}, src ? /* @__PURE__ */ React.createElement("img", {
		src,
		style: {
			width: "100%",
			height: 275,
			objectFit: "contain",
			borderRadius: 10,
			background: "#e4e6df"
		}
	}) : /* @__PURE__ */ React.createElement("div", { style: {
		height: 275,
		display: "grid",
		placeItems: "center",
		fontSize: 30,
		color: muted
	} }, "预览暂不可用"), /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		padding: "15px 12px 3px",
		gap: 16
	} }, /* @__PURE__ */ React.createElement("b", { style: {
		fontSize: 41,
		fontFamily: serif,
		color: teal
	} }, "#", String(slot).padStart(2, "0")), /* @__PURE__ */ React.createElement("span", { style: {
		flex: 1,
		fontSize: 27,
		color: muted,
		textAlign: "right"
	} }, size))))) : /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		padding: 58,
		border: "3px dashed " + line,
		borderRadius: 24,
		color: teal,
		fontSize: 36,
		gap: 22
	} }, /* @__PURE__ */ React.createElement(Icon, {
		name: "album",
		size: 100
	}), /* @__PURE__ */ React.createElement("b", null, "相册还是空的"), canEdit ? "带图发送 /名言添加照片，收藏第一张背景。" : "主人添加的图片会出现在这里。"), !chat && canEdit && !!items.length && /* @__PURE__ */ React.createElement("div", { style: {
		color: "#ae452a",
		fontSize: 32,
		marginTop: 32
	} }, "管理指令　/名言添加照片　·　/名言删除照片", items[0].slot));
}

export { GalleryCard as default };