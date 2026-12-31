import { readSettings, type CardSettings } from '../../app/config';
import type { CardEvent } from '../../services/message/types';

type Actor = Partial<Pick<CardEvent, 'IsMaster' | 'IsPrivate'>>;
export function galleryVisible(settings: CardSettings, event?: Actor) {
  return settings.listPublic || (event?.IsMaster === true && (!settings.privateOnly || event.IsPrivate === true));
}
export async function canManage(event: Actor) {
  return event.IsMaster === true && galleryVisible(await readSettings(), event);
}
export function customAllowed(settings: CardSettings, event?: Actor) {
  return !settings.privateOnly || galleryVisible(settings, event);
}
