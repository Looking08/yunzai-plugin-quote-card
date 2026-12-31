import type { Button, Rows } from '../../services/message/types';
import { gallery, help } from '../quote/actions';
import { MAX_PREVIEW, MAX_SLOT } from './service';

export const more: Button = ['继续添加', '/名言继续添加'];
export const instructions: Button = ['添加说明', '/名言添加说明'];
export const savedActions = (full: boolean): Rows => (full ? [[gallery, help]] : [[more, gallery]]);
export const deletedActions: Rows = [[gallery, more]];

export function galleryPage(slots: number[], requested: number, master: boolean) {
  const pages = Math.max(1, Math.ceil(slots.length / MAX_PREVIEW));
  const page = Math.max(1, Math.min(requested, pages));
  const nav: Button[] = [];
  if (page > 1) nav.push(['上一页', '/名言照片列表' + (page - 1)]);
  if (page < pages) nav.push(['下一页', '/名言照片列表' + (page + 1)]);
  const actions: Rows = [nav, master && slots.length < MAX_SLOT ? [help, more] : [help]];
  return { page, pages, actions, slots: slots.slice((page - 1) * MAX_PREVIEW, page * MAX_PREVIEW) };
}
