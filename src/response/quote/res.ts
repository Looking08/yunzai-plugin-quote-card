import { scoped } from '../../app/requests';
import { galleryVisible, customAllowed } from '../../features/background/access';
import { offerRetry, takeRetry } from '../../services/message/session';
import type { CardEvent } from '../../services/message/types';
import { useMessage } from 'alemonjs';
import { useCardEvent } from '../../services/message/types';
import { sendCard } from '../../services/message/cardReply';
import { quoteActions, usage, help } from '../../features/quote/actions';
import { readSettings } from '../../app/config';
import { pickBackground } from '../../features/background/service';
import { cardSize, renderQuoteCard } from '../../features/quote/service';
import { resolveAvatarUrl } from '../../infrastructure/platform/avatar';
import { describeQuoteContext, resolveQuoted } from '../../infrastructure/platform/quoted';

/**
 * /名言 —— 引用一条消息后生成名言卡片
 * 对应原插件 QuoteCard.run
 * 兼容 OneBot（ReplyId + get_msg）与 QQ 官方机器人（MessageContent.msg_elements）
 */
export default scoped(async () => {
  const event = useCardEvent();
  const [message] = useMessage(event);
  const reply = async (text: string) => sendCard(event, false, [[usage, help]], text);

  const token = event.MessageText?.match(/名言重试([a-f0-9]{32})/)?.[1];
  if (token) {
    const retry = takeRetry(event, token);
    if (!retry) return sendCard(event, false, [[usage]], '重试已失效或不属于当前会话，请重新引用原消息发送 /名言。');
    return retry(event);
  }

  const quoted = await resolveQuoted(event, messageId => message.get({ messageId }));

  if (!quoted) {
    logger.warn(`[名言卡片] 未取到引用消息 ${describeQuoteContext(event)}`);
    await reply('⚠️ 请引用一条消息后发送 /名言');
    return;
  }

  const text = quoted.text;
  if (!text.trim()) {
    await reply('⚠️ 引用的消息没有文字内容');
    return;
  }

  const botId = event.BotId ? String(event.BotId) : undefined;
  const senderId = String(event.UserId ?? '').trim();
  const senderName = String(event.UserName ?? '').trim();

  // QQ 官方机器人只下发被引用消息的正文，不带作者；此时回退到「发命令的人」
  const quotedId = quoted.userId.trim();
  const quotedName = quoted.userName.trim();
  const isFallback = !quotedId && !quotedName;
  if (isFallback) {
    logger.info('[名言卡片] 引用作者缺失，回退到发送者身份');
  }

  const qq = quotedId || senderId;
  const avatarUrl = isFallback
    ? String(event.UserAvatar ?? '') || (senderId ? resolveAvatarUrl(senderId, botId) : '')
    : resolveAvatarUrl(quotedId, botId);
  const name = quotedName || senderName || '匿名';

  return renderFor(event, { text, senderName: name, qq, avatarUrl, botId });
});

async function renderFor(event: CardEvent, options: Parameters<typeof renderQuoteCard>[0]) {
  const settings = await readSettings();
  const visible = galleryVisible(settings, event);
  const actions = quoteActions(visible);
  try {
    cardSize(480, 240, options.text.trim(), options.senderName);
  } catch {
    return sendCard(event, false, [[usage]], '内容过长，请分段引用后生成名言卡片。');
  }
  const image = renderQuoteCard({ ...options, bgImage: customAllowed(settings, event) ? await pickBackground() : '' });
  return sendCard(event, image, actions, '卡片生成失败，请稍后重试。', {
    canSend: async () => !customAllowed(settings, event) || customAllowed(await readSettings(), event),
    onFailure: () => {
      const cmd = offerRetry(event, next => renderFor(next, options));
      return cmd ? [[['重试', cmd], usage]] : [[usage]];
    }
  });
}
