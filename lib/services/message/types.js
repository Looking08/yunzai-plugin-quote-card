import { useEvent } from "alemonjs";

// src/services/message/types.ts
const MESSAGE_EVENTS = ["message.create", "private.message.create"];
const CARD_EVENTS = [
	...MESSAGE_EVENTS,
	"interaction.create",
	"private.interaction.create"
];
const useCardEvent = () => useEvent({ selects: [...CARD_EVENTS] })[0].current;

export { CARD_EVENTS, MESSAGE_EVENTS, useCardEvent };