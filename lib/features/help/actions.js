import { instructions, more } from "../background/actions.js";
import { gallery, help, usage } from "../quote/actions.js";

// src/features/help/actions.ts
const helpActions = (visible, master, guide, full = false) => [[guide ? help : usage, ...visible ? [gallery] : []], ...master ? [guide || full ? [instructions] : [instructions, more]] : []];

export { helpActions };