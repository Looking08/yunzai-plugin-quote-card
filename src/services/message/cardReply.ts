import { requestSignal } from '../../app/requests';
import { rejection } from './receipt';
import { Format, ResultCode, useMessage } from 'alemonjs';
import { buttonLayout, keyboard } from './buttonLayout';
import type { CardEvent, Rows } from './types';

type Image = Buffer | null | false;
const retryReasons = new Set(['MESSAGE_COMBINATION_UNSUPPORTED', 'MEDIA_QUOTA_EXCEEDED', 'MEDIA_USAGE_UNSUPPORTED']);

export async function sendCard(
  event: CardEvent,
  rendered: Image | Promise<Image>,
  actions: Rows,
  fallback: string,
  {
    caption = '',
    onFailure,
    onDelivered,
    imageCommands = [],
    canSend
  }: {
    caption?: string;
    onDelivered?: () => void;
    imageCommands?: string[];
    onFailure?: () => Rows;
    canSend?: () => Promise<boolean>;
  } = {}
) {
  const signal = requestSignal();
  const [message] = useMessage(event);
  const image = await Promise.resolve(rendered).catch(error => {
    if (!signal.aborted) logger.error('[名言卡片] 出图失败', error);
    return null;
  });
  if (signal.aborted) return;
  const qq = event.Platform === 'qq-bot';
  const rows = qq ? buttonLayout(actions) : [];
  const appendCommands = (text: string, buttons: Rows, shown: string[] = []) => {
    // 识别嵌在句子里的完整指令，保留不同页码和不同操作。
    const known = new Set([
      ...shown,
      ...(
        text.match(
          /\/名言(?:照片列表\s*\d*|添加照片\d*|删除照片\d*|帮助|用法|添加说明|继续添加|取消添加|重试[a-f0-9]{32}|卡片)?/gu
        ) ?? []
      ).map(cmd => cmd.replace(/\s/g, ''))
    ]);
    const extra = buttons
      .flat()
      .map(([, cmd]) => cmd)
      .filter(cmd => !known.has(cmd) && !text.split('\n').includes(cmd));
    return [text, ...extra].filter(Boolean).join('\n');
  };

  // 只在明确未投递时重试。网络异常、空回执和多条回执均不能证明原消息未送达。
  const deliver = async (format: Format, buttons: Rows = []) => {
    // 渲染或重试期间可能收回相册权限，每次实际发送前重新检查。
    if (canSend && !(await canSend())) return;
    if (signal.aborted) return;
    if (buttons.length) format.addButtonGroup(keyboard(buttons));
    const interaction = event.name === 'interaction.create' || event.name === 'private.interaction.create';
    const target = interaction ? { eventId: event.EventId || event.MessageId } : { replyId: event.MessageId };
    const results = await message.send({ format, ...(qq ? target : {}) });
    const result = results?.length === 1 ? results[0] : undefined;
    if (result?.code === ResultCode.Ok) {
      if (!signal.aborted) onDelivered?.();
      return;
    }
    if (!qq || !result) return;
    return rejection(result, buttons.length > 0);
  };

  if (image && image.length) {
    const media = Format.create().addImage(image);
    if (caption) media.addText(caption);
    const reason = await deliver(media, rows);
    if (!reason) return;
    if (rows.length && retryReasons.has(reason)) {
      const plain = Format.create()
        .addImage(image)
        .addText(appendCommands(caption, rows, imageCommands));
      const retryFailure = await deliver(plain);
      if (!retryFailure) return;
    }
  }
  if (signal.aborted) return;
  const textRows = qq && onFailure ? buttonLayout(onFailure()) : rows;
  const reason = await deliver(Format.create().addText(fallback), textRows);
  if (textRows.length && reason && retryReasons.has(reason)) {
    await deliver(Format.create().addText(appendCommands(fallback, textRows)));
  }
}
