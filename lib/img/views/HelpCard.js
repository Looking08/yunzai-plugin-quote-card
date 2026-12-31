import { Page, Section } from "../components/Page.js";
import { Icon } from "../components/Icon.js";
import { line, muted, red, teal } from "../theme/index.js";
import React from "react";

// src/img/views/HelpCard.tsx
function Entry({ icon, command, description, owner = false }) {
	const color = owner ? red : teal;
	return /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 32,
		padding: "29px 34px",
		border: "2px solid " + line,
		borderRadius: 20,
		background: "#fffdfa",
		marginBottom: 18
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		borderRadius: 24,
		color,
		background: owner ? "#fbe9da" : "#e3f0e8",
		padding: 21
	} }, /* @__PURE__ */ React.createElement(Icon, {
		name: icon,
		size: 54
	})), /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("b", { style: {
		color,
		fontSize: 42
	} }, command), /* @__PURE__ */ React.createElement("div", { style: {
		fontSize: 34,
		lineHeight: 1.5,
		marginTop: 6,
		color: muted
	} }, description)));
}
function HelpCard({ version, listPublic = true, master = false, art }) {
	return /* @__PURE__ */ React.createElement(Page, {
		art,
		tag: "名言卡片",
		title: "使用手册",
		subtitle: "把聊天里的好句子，收进画里。",
		footer: "使用 / 或 # 均可　·　v" + version
	}, /* @__PURE__ */ React.createElement(Section, {
		title: "制作卡片",
		extra: "群聊与私聊"
	}), /* @__PURE__ */ React.createElement(Entry, {
		icon: "feather",
		command: "/名言",
		description: "引用一条文字消息，再发送这条指令。"
	}), listPublic && /* @__PURE__ */ React.createElement(Entry, {
		icon: "album",
		command: "/名言照片列表",
		description: "查看背景编号，翻页可发送 /名言照片列表2。"
	}), master && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 42 } }, /* @__PURE__ */ React.createElement(Section, {
		title: "管理背景",
		extra: "仅主人可操作"
	}), !listPublic && /* @__PURE__ */ React.createElement(Entry, {
		owner: true,
		icon: "album",
		command: "/名言照片列表",
		description: "查看背景编号，当前列表仅主人可见。"
	}), /* @__PURE__ */ React.createElement(Entry, {
		owner: true,
		icon: "add",
		command: "/名言添加照片",
		description: "可附多张图。指定起始编号如 /名言添加照片10，会替换对应位置的旧图。"
	}), /* @__PURE__ */ React.createElement(Entry, {
		owner: true,
		icon: "trash",
		command: "/名言删除照片10",
		description: "删除 10 号背景。请先核对相册中的编号。"
	})), /* @__PURE__ */ React.createElement("div", { style: {
		fontSize: 32,
		lineHeight: 1.6,
		marginTop: 30,
		padding: "24px 32px",
		background: "#f4e9d3",
		borderLeft: "6px solid #bd8d4e"
	} }, "没有原作者信息时，卡片会使用发指令者的署名。转发前请核对。"));
}

export { HelpCard as default };