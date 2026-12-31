// 只接受适配器能明确归因到键盘组合的拒绝。投递凭据始终优先。
function hasReceipt(value: unknown, depth = 0): boolean {
  if (!value || typeof value !== 'object' || depth > 4) return false;
  const obj = value as Record<string, unknown>;
  return (
    ['id', 'message_id', 'messageId', 'MessageId'].some(key => key in obj) ||
    ['data', 'failure', 'response', 'media', 'message'].some(key => hasReceipt(obj[key], depth + 1))
  );
}

const unsupported = 'MESSAGE_COMBINATION_UNSUPPORTED';
const keyboardErrors = new Set([
  'keyboard is not supported for msg_type 7',
  'msg_type 7 does not support keyboard',
  'keyboard is not supported for msg_type 2',
  'msg_type 2 does not support keyboard',
  'keyboard is not supported for this message type',
  '当前消息类型不支持按钮组',
  '当前消息类型不支持按钮'
]);

function rejectedKeyboard(value: unknown) {
  if (!value || typeof value !== 'object') return false;
  const body = value as Record<string, unknown>;
  const code = Number(body.err_code ?? body.code);
  const msg = String(body.message ?? body.msg ?? body.err_msg ?? '')
    .trim()
    .toLowerCase()
    .replace(/[。.!]$/, '');
  return Number.isSafeInteger(code) && code > 0 && code < 50000000 && code !== 304057 && keyboardErrors.has(msg);
}

export function rejection(result: { message?: unknown; data?: unknown; media?: unknown }, withButtons: boolean) {
  if (hasReceipt(result)) return;
  const media = result.media as
    { stage?: string; reason?: string; rejectedBeforeDelivery?: boolean; failure?: unknown } | undefined;
  if (media?.rejectedBeforeDelivery === false) return;
  if (media?.stage === 'prepare' || media?.rejectedBeforeDelivery === true || result.message === '媒体上传失败') {
    return media?.reason ?? 'UPLOAD_FAILED';
  }
  if (
    withButtons &&
    (rejectedKeyboard(result.message) ||
      rejectedKeyboard(result.data) ||
      (media?.reason === unsupported && rejectedKeyboard(media.failure)))
  )
    return unsupported;
}
