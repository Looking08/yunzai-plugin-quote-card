import type { Button, Rows } from '../../services/message/types';

export const help: Button = ['名言帮助', '/名言帮助'];
export const gallery: Button = ['背景列表', '/名言照片列表'];
export const usage: Button = ['使用说明', '/名言用法'];

export const quoteActions = (visible: boolean): Rows => [[help, visible ? gallery : usage]];
