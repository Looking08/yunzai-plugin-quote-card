import { Sheet } from "../components/Page.js";
import { Icon } from "../components/Icon.js";
import { cover, gold, ink, red, serif } from "../theme/index.js";
import React from "react";

// src/img/views/QuoteCard.tsx
const literal = (value) => value.split(/(?<=url)(?=\()/i);
const unit = (x) => Math.max(0, Math.min(1, x));
function QuoteCard({ bgImage, bgColor, avatar, text, senderName, width = 1280, height = 640, art = cover, backgroundFit = "cover", backgroundX = 50, backgroundY = 50 }) {
	const content = text.trim().replace(/\r\n?/g, "\n");
	const lines = content.split("\n").map((line) => Array.from(line).reduce((n, c) => n + (/[ -~]/.test(c) ? .65 : 1), 0));
	const density = unit((lines.reduce((n, l) => n + Math.max(1, l / 12), 0) - 3) / 2);
	const px = (n) => n * width / 1280;
	const h = Math.max(560, Math.min(2304, height * 1280 / width));
	const stacked = Math.max(density, unit((h - 850) / 310));
	const header = Math.min(980, h * .48) * stacked;
	const panel = 580 + 540 * stacked;
	const available = h - header - 272;
	const longest = lines.reduce((max, n) => Math.max(max, n), 0);
	const maxFont = Math.round(70 + 28 * unit((h - 1200) / 800));
	let fontSize = longest > 0 && longest <= 12 ? Math.min(maxFont, Math.floor((panel - 10) / longest)) : maxFont;
	for (; fontSize > 48; fontSize--) if (lines.reduce((n, l) => n + Math.max(1, Math.ceil(l * fontSize / (panel - 8))), 0) * fontSize * 1.45 <= available) break;
	const source = bgImage || (!bgColor ? art : "");
	const fade = !!bgImage || !!bgColor ? "#fff7e8f5" : "#fff7e89c";
	const transition = unit((stacked - .45) / .4);
	const diagonal = `linear-gradient(${90 - 85 * stacked}deg,${fade} 0%,${fade} ${43 + stacked * 26}%,transparent ${68 + stacked * 18}%)`;
	return /* @__PURE__ */ React.createElement(Sheet, { width }, /* @__PURE__ */ React.createElement("div", { style: {
		position: "relative",
		width,
		minHeight: Math.round(px(h)),
		background: "#fff7e8",
		display: "flex",
		flexDirection: "column",
		justifyContent: "center",
		padding: px(56) + "px " + px(80) + "px",
		paddingTop: px(header + 56)
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		position: "absolute",
		top: 0,
		left: 0,
		width: "100%",
		height: stacked <= .85 ? "100%" : px(h + (header + 90 - h) * unit((stacked - .85) / .15)),
		background: bgColor || "#fff7e8"
	} }, source && /* @__PURE__ */ React.createElement("img", {
		src: source,
		style: {
			width: "100%",
			height: "100%",
			objectFit: bgImage ? backgroundFit : "cover",
			objectPosition: bgImage ? backgroundX + "% " + backgroundY + "%" : "68% 38%"
		}
	}), /* @__PURE__ */ React.createElement("div", { style: {
		position: "absolute",
		inset: 0,
		background: diagonal,
		opacity: 1 - transition
	} }), /* @__PURE__ */ React.createElement("div", { style: {
		position: "absolute",
		inset: 0,
		background: "linear-gradient(to bottom,transparent " + px(header * .67) + "px,#fff7e8 " + px(header + 84) + "px)",
		opacity: transition
	} })), /* @__PURE__ */ React.createElement("div", { style: {
		position: "absolute",
		inset: px(23),
		border: Math.max(1, px(2)) + "px solid rgba(173,128,65,.54)",
		outline: "1px solid #fff9",
		outlineOffset: px(5)
	} }), /* @__PURE__ */ React.createElement("div", { style: {
		position: "relative",
		width: px(panel)
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: px(20),
		height: px(70),
		color: red
	} }, /* @__PURE__ */ React.createElement("span", { style: {
		fontFamily: "Georgia,serif",
		fontSize: px(128),
		lineHeight: 1,
		marginTop: px(44)
	} }, "“"), /* @__PURE__ */ React.createElement("span", { style: {
		height: px(2),
		width: px(90),
		background: gold
	} }), /* @__PURE__ */ React.createElement("span", { style: {
		fontSize: px(24),
		color: gold
	} }, "✦")), /* @__PURE__ */ React.createElement("div", { style: {
		margin: px(20) + "px 0 " + px(38) + "px",
		whiteSpace: "pre-wrap",
		overflowWrap: "anywhere",
		tabSize: 2,
		fontFamily: serif,
		fontSize: px(fontSize),
		textWrap: density > .5 ? "wrap" : "balance",
		lineHeight: 1.45,
		fontWeight: 800,
		color: ink
	} }, literal(content)), /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: px(19)
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		flexShrink: 0,
		width: px(74),
		height: px(74),
		background: "#235f5a",
		color: "#fff3d7",
		borderRadius: "50%",
		border: px(4) + "px solid #fff8eb",
		boxShadow: "0 0 0 2px #b58e58",
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden"
	} }, avatar ? /* @__PURE__ */ React.createElement("img", {
		src: avatar,
		style: {
			width: "100%",
			height: "100%",
			objectFit: "cover"
		}
	}) : /* @__PURE__ */ React.createElement(Icon, {
		name: "feather",
		size: px(40)
	})), /* @__PURE__ */ React.createElement("b", { style: {
		fontSize: px(32 + 10 * unit((h - 1200) / 800)),
		overflowWrap: "anywhere",
		minWidth: 0,
		color: ink
	} }, literal(senderName))))));
}

export { QuoteCard as default };