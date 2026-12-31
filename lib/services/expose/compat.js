import { requestSignal, scoped } from "../../app/requests.js";
import * as alemon from "alemonjs";

// src/services/expose/compat.ts
const ExposeApi = alemon.Expose;
/** 新版才有的 Expose.action / ExposeError，旧版退化成普通对象 / 普通 Error */
const ExposeErrorClass = alemon.ExposeError;
/** 构造带 code 的失败：新版是 ExposeError，旧版手工挂 code */
const fail = (code, message) => {
	if (typeof ExposeErrorClass === "function") return new ExposeErrorClass(code, message);
	const err = new Error(message);
	err.name = "ExposeError";
	err.code = code;
	return err;
};
const action = (spec) => {
	const guarded = {
		...spec,
		handler: scoped(async (input, context) => {
			const result = await spec.handler(input, context);
			requestSignal().throwIfAborted();
			return result;
		})
	};
	return typeof ExposeApi?.action === "function" ? ExposeApi.action(guarded) : guarded;
};

export { ExposeApi, action, fail };