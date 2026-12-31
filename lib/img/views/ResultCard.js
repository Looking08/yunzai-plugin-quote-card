import { Mark, Sheet } from "../components/Page.js";
import { Icon } from "../components/Icon.js";
import { cover, line, muted, red, serif, teal } from "../theme/index.js";
import React from "react";

// src/img/views/ResultCard.tsx
function ResultCard({ status, title, detail, art = cover }) {
	const ok = status === "saved";
	const color = ok ? teal : red;
	return /* @__PURE__ */ React.createElement(Sheet, { width: 960 }, /* @__PURE__ */ React.createElement("div", { style: {
		height: 244,
		background: "url(\"" + art + "\") center 36% / cover",
		padding: "46px 52px"
	} }, /* @__PURE__ */ React.createElement(Mark, { text: "名言卡片" }), /* @__PURE__ */ React.createElement("b", { style: {
		display: "block",
		fontFamily: serif,
		fontSize: 60,
		marginTop: 15
	} }, "背景相册")), /* @__PURE__ */ React.createElement("div", { style: {
		margin: "-26px 34px 34px",
		position: "relative",
		display: "flex",
		gap: 26,
		padding: "34px 30px",
		borderRadius: 22,
		background: "#fffcf6",
		border: "2px solid " + line
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		color,
		background: ok ? "#e0eee5" : "#f9e4d6",
		padding: 17,
		borderRadius: 48,
		alignSelf: "flex-start"
	} }, /* @__PURE__ */ React.createElement(Icon, {
		name: ok ? "check" : status === "deleted" ? "trash" : "alert",
		size: 55
	})), /* @__PURE__ */ React.createElement("div", { style: {
		flex: 1,
		minWidth: 0
	} }, /* @__PURE__ */ React.createElement("b", { style: {
		fontSize: 44,
		color
	} }, title), /* @__PURE__ */ React.createElement("div", { style: {
		marginTop: 12,
		lineHeight: 1.5,
		color: muted,
		fontSize: 32,
		whiteSpace: "pre-wrap",
		overflowWrap: "anywhere"
	} }, detail))));
}

export { ResultCard as default };