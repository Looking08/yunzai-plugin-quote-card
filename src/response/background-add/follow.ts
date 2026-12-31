import { scoped } from '../../app/requests';
import { canManage } from '../../features/background/access';
import { listBgSlots, MAX_SLOT } from '../../features/background/service';
import { gallery } from '../../features/quote/actions';
import { useEvent } from 'alemonjs';
import { MESSAGE_EVENTS } from '../../services/message/types';
import { sendCard } from '../../services/message/cardReply';
import { more } from '../../features/background/actions';
import { consumeUpload } from '../../services/message/session';
import add from './res';

export default scoped(async () => {
  const [ref, next] = useEvent({ selects: [...MESSAGE_EVENTS] });
  const e = ref.current;
  if (!e.MessageMedia?.some(media => media.Type === 'image' && media.Url)) return next();
  const state = consumeUpload(e);
  if (state === 'none') return next();
  if (state === 'expired') {
    if (!(await canManage(e))) return next();
    const full = (await listBgSlots()).length >= MAX_SLOT;
    await sendCard(e, false, [[full ? gallery : more]], '等待已过期，本次图片未保存。');
    return next();
  }
  return add();
});
