import { useEvent } from 'alemonjs';

export const MESSAGE_EVENTS = ['message.create', 'private.message.create'] as const;
export const CARD_EVENTS = [...MESSAGE_EVENTS, 'interaction.create', 'private.interaction.create'] as const;

export const useCardEvent = () => useEvent({ selects: [...CARD_EVENTS] })[0].current;
export type CardEvent = ReturnType<typeof useCardEvent>;
export type Button = readonly [label: string, command: string];
export type Rows = readonly (readonly Button[])[];
