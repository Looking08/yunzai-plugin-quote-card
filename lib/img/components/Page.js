import { cover, gold, ink, line, muted, paper, red, sans, serif } from "../theme/index.js";
import { Icon } from "./Icon.js";
import React from "react";

// src/img/components/Page.tsx
function Sheet({ children, width = 1280 }) {
	return /* @__PURE__ */ React.createElement("html", null, /* @__PURE__ */ React.createElement("head", null, /* @__PURE__ */ React.createElement("meta", { charSet: "utf-8" }), /* @__PURE__ */ React.createElement("style", null, " *{box-sizing:border-box} img,svg{display:block} ")), /* @__PURE__ */ React.createElement("body", { style: {
		margin: 0,
		width,
		fontFamily: sans,
		background: paper,
		color: ink
	} }, children));
}
function Mark({ text }) {
	return /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 15,
		color: red,
		fontWeight: 600,
		letterSpacing: 5,
		fontSize: 25
	} }, /* @__PURE__ */ React.createElement(Icon, {
		name: "feather",
		size: 38
	}), text, /* @__PURE__ */ React.createElement("span", { style: {
		width: 78,
		height: 2,
		background: gold
	} }), "✦");
}
function Page({ title, tag, subtitle, children, footer, art = cover }) {
	return /* @__PURE__ */ React.createElement(Sheet, null, /* @__PURE__ */ React.createElement("div", { style: {
		position: "relative",
		height: 440,
		overflow: "hidden"
	} }, /* @__PURE__ */ React.createElement("img", {
		src: art,
		style: {
			width: "100%",
			height: "100%",
			objectFit: "cover",
			objectPosition: "center 40%"
		}
	}), /* @__PURE__ */ React.createElement("div", { style: {
		position: "absolute",
		inset: 0,
		padding: "78px 72px",
		background: "linear-gradient(90deg,#fff4df88,transparent 58%)"
	} }, /* @__PURE__ */ React.createElement(Mark, { text: tag }), /* @__PURE__ */ React.createElement("div", { style: {
		fontFamily: serif,
		fontSize: 91,
		fontWeight: 900,
		letterSpacing: 7,
		lineHeight: 1.3,
		margin: "22px 0 14px"
	} }, title), /* @__PURE__ */ React.createElement("div", { style: {
		fontSize: 33,
		fontWeight: 600
	} }, subtitle))), /* @__PURE__ */ React.createElement("div", { style: {
		position: "relative",
		marginTop: -34,
		borderRadius: "40px 40px 0 0",
		background: paper,
		padding: "42px 54px 32px",
		borderTop: "3px solid white"
	} }, children, /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 24,
		marginTop: 36,
		color: muted,
		fontSize: 27
	} }, /* @__PURE__ */ React.createElement("span", { style: { color: gold } }, "✦"), footer, /* @__PURE__ */ React.createElement("span", { style: {
		height: 1,
		flex: 1,
		background: line
	} }), /* @__PURE__ */ React.createElement("b", { style: {
		letterSpacing: 5,
		fontFamily: serif
	} }, "名言收藏册"))));
}
function Section({ title, extra }) {
	return /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		gap: 20,
		alignItems: "center",
		marginBottom: 24
	} }, /* @__PURE__ */ React.createElement("span", { style: {
		color: gold,
		fontSize: 34
	} }, "✦"), /* @__PURE__ */ React.createElement("b", { style: {
		fontSize: 46,
		fontFamily: serif,
		letterSpacing: 3
	} }, title), /* @__PURE__ */ React.createElement("div", { style: {
		flex: 1,
		height: 1,
		background: line
	} }), /* @__PURE__ */ React.createElement("span", { style: {
		fontSize: 30,
		color: muted
	} }, extra));
}

export { Mark, Page, Section, Sheet };