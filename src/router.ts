import { Router } from 'alemonjs';
import { CARD_EVENTS, MESSAGE_EVENTS } from './services/message/types';

/**
 * 名言卡片模块（Yunzai 插件 yunzai-plugin-quote-card 的 ALemonJS 实现）
 *
 * 命令：
 *   /名言              引用一条消息后生成名言卡片
 *   /名言添加照片      主人：一次发多张图，按顺序自动排号
 *   /名言添加照片N     主人：从第 N 个槽位开始依次排（上限 100）
 *   /名言删除照片N     主人：删除第 N 张背景
 *   /名言照片列表      查看已有背景（缩略图总览，直接发图）
 *   /名言帮助          图片版功能说明
 */

/** 默认展示 /，兼容全角斜杠、旧前缀和无前缀输入。 */
const PREFIX = '[/／#＃!！]?';

/**
 * QQ 官方机器人（qq-bot）的正文会把附件拼成标签放在文字前面，形如
 *   <attachmentType="image/jpeg",attachmentIndex=0,description="...">/名言添加照片
 * alemon 的路由是按整段原文（MessageText）匹配的，不会剥掉这些标签，
 * 于是「带图 + 命令」的写法会匹配失败。这里允许命令两侧出现若干这类标签。
 */
const TAG = '<[^>]*>';
const LEAD = `(?:\\s*${TAG})*\\s*`;
const TAIL = `(?:\\s*${TAG})*`;

/** 生成一条容错正则：忽略首尾的附件标签 */
const route = (body: string) => new RegExp(`^${LEAD}${PREFIX}${body}${TAIL}$`);

export const registerQuoteCard = (router: any) => {
  // 使用 regular 路由直接匹配原文，避免依赖 keyPolicy 分词
  // 注意顺序：/名言照片列表 / /名言帮助 必须排在 /名言 之前（虽然正则各带 $ 锚点，仍保持直观）
  router.res(
    { events: [...CARD_EVENTS], regular: route('名言照片列表(?:\\s*\\d+)?') },
    () => import('./response/background-list/res')
  );

  router.res(
    { events: [...CARD_EVENTS], regular: route('名言(?:帮助|用法|添加说明|继续添加|取消添加)') },
    () => import('./response/help/res')
  );

  router.res({ events: [...CARD_EVENTS], regular: route('名言(?:卡片|重试[a-f0-9]{32})?') }, () => import('./response/quote/res'));

  router.res(
    { events: [...MESSAGE_EVENTS], regular: route('名言添加照片(\\d*)') },
    () => import('./response/background-add/res')
  );

  router.res(
    { events: [...MESSAGE_EVENTS], regular: route('名言删除照片(\\d*)') },
    () => import('./response/background-delete/res')
  );
  // 只检查纯图片候选，未进入等待状态时继续交给其他插件。
  router.res(
    { events: [...MESSAGE_EVENTS], regular: /^\s*(?:<[^>]*>\s*|\[CQ:image,[^\]]+\]\s*)*$/ },
    () => import('./response/background-add/follow')
  );
};

const router = Router.create({ events: [...CARD_EVENTS] });
registerQuoteCard(router);
export default router.define;
