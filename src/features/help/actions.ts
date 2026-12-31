import { instructions, more } from '../background/actions';
import type { Rows } from '../../services/message/types';
import { gallery, help, usage } from '../quote/actions';

export const helpActions = (visible: boolean, master: boolean, guide: boolean, full = false): Rows => [
  [guide ? help : usage, ...(visible ? [gallery] : [])],
  ...(master ? [guide || full ? [instructions] : [instructions, more]] : [])
];
