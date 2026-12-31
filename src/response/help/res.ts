import { scoped } from '../../app/requests';
import { galleryVisible, canManage } from '../../features/background/access';
import { listBgSlots, MAX_SLOT } from '../../features/background/service';
import { gallery } from '../../features/quote/actions';
import { endUpload, beginUpload } from '../../services/message/session';
import { readSettings } from '../../app/config';
import { renderHelp } from '../../features/help/service';
import { helpActions } from '../../features/help/actions';
import { sendCard } from '../../services/message/cardReply';
import { useCardEvent } from '../../services/message/types';
import { savedActions } from '../../features/background/actions';

const usage = '先在聊天中引用一条带文字的消息，再发送 /名言。\n卡片会使用引用的正文和作者信息，背景随机选取。';

export default scoped(async () => {
  const event = useCardEvent();
  const text = (event.MessageText ?? '').replace(/<[^>]*>/g, '');
  const cancel = text.includes('名言取消添加');
  const cancelled = cancel && endUpload(event);
  if (text.includes('名言继续添加')) {
    endUpload(event);
    if (event.IsMaster !== true) return;
    // 在第一次异步读取前登记请求，使紧随其后的取消立即生效。
    const confirm = beginUpload(event);
    try {
      if (!(await canManage(event))) return;
      if (!confirm) return sendCard(event, false, [[gallery]], '请带图发送 /名言添加照片。');
      const full = (await listBgSlots()).length >= MAX_SLOT;
      if (!confirm.current()) return;
      if (full) return sendCard(event, false, [[gallery]], '背景槽位已满，请先删除或指定编号替换。');
      await sendCard(
        event,
        false,
        [[['取消添加', '/名言取消添加']]],
        '请在 60 秒内发送一条图片消息，可附多张。按编号追加，到达上限后自动补空位。',
        {
          canSend: async () => (await canManage(event)) && confirm.current(),
          onDelivered: () => confirm(true)
        }
      );
    } finally {
      confirm?.(false);
    }
    return;
  }
  const visible = galleryVisible(await readSettings(), event);
  const master = event.IsMaster === true && visible;
  const full = master && (await listBgSlots()).length >= MAX_SLOT;
  const actionsForOwner = savedActions(full);
  if (cancel) {
    if (!master) return;
    return sendCard(event, false, actionsForOwner, cancelled ? '已取消添加。' : '当前没有等待中的添加操作。');
  }
  if (text.includes('名言添加说明')) {
    if (!master) return;
    return sendCard(
      event,
      false,
      actionsForOwner,
      '选择一张或多张图片，附上 /名言添加照片 一起发送。\n也可以引用图片发送 /名言添加照片。指定起始位置如 /名言添加照片12，会替换已有背景。'
    );
  }
  const guide = text.includes('名言用法');
  const actions = helpActions(visible, master, guide, full);
  return sendCard(event, guide ? false : renderHelp(master).then(r => r.image), actions, usage, {
    imageCommands: visible ? ['/名言照片列表'] : [],
    canSend: async () => !visible || galleryVisible(await readSettings(), event),
    onFailure: guide ? undefined : () => [[['重试', '/名言帮助']], ...actions]
  });
});
