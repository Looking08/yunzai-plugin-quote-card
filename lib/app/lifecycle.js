import { startRequests, stopRequests } from "./requests.js";
import { clearSessions } from "../services/message/session.js";
import { disposeRenderer, warmupRenderer } from "../services/renderer/index.js";

// src/app/lifecycle.ts
const lifecycle = {
	onCreated() {
		startRequests();
		warmupRenderer();
	},
	onDispose() {
		stopRequests();
		clearSessions();
		return disposeRenderer();
	}
};

export { lifecycle };