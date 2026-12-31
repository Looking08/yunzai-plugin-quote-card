import { lifecycle } from "./app/lifecycle.js";
import router_default from "./router.js";
import router from "./api-router.js";
import quoteCardExpose from "./services/expose/index.js";
import { defineChildren } from "alemonjs";

// src/index.ts
var src_default = defineChildren({
	register() {
		return {
			responseRouter: router_default,
			koaRouter: router,
			...quoteCardExpose ? { expose: quoteCardExpose } : {}
		};
	},
	...lifecycle
});

export { src_default as default };