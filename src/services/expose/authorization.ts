import { galleryVisible, customAllowed } from '../../features/background/access';
import { readSettings } from '../../app/config';
import * as alemon from 'alemonjs';
import { fail, type $Any } from './compat';

/** 当前消息事件（旧版 2.1.113 也有 getCurrentEvent，但保险起见做存在性判断） */
const currentEvent = (): $Any | null => {
  const fn = (alemon as any).getCurrentEvent;
  if (typeof fn !== 'function') return null;
  try {
    return fn() ?? null;
  } catch {
    return null;
  }
};

/* ---------------------------------------------------------------- 配置与授权 */

type ExposeConf = {
  enabled: boolean;
  allowedCallers: string[] | null;
  requireMasterForWrite: boolean;
};

/**
 * 读 alemon.config.yaml（顶层，与平台段同级）：
 *   quote-card:
 *     expose:
 *       enabled: true                 # 总开关，默认 true
 *       allowed_callers: []           # 允许的调用方插件名，留空/缺省 = 不限
 *       require_master_for_write: true # 写操作（改设置/增删背景）仅限主人，默认 true
 */
const readExposeConfig = (): ExposeConf => {
  let root: $Any = {};
  try {
    root = ((alemon as any).getConfigValue?.() as $Any) ?? {};
  } catch {
    throw fail('FORBIDDEN', '无法读取共享权限配置');
  }

  // 允许两种写法：quote-card（与协议同名，推荐）或包名
  const conf = root?.['quote-card']?.expose ?? root?.['alemonjs-quote-card']?.expose;
  if (conf !== undefined && conf !== null && (typeof conf !== 'object' || Array.isArray(conf))) {
    throw fail('FORBIDDEN', 'quote-card.expose 配置格式不正确（应为对象）');
  }

  const allowed = conf?.allowed_callers;
  if (
    allowed !== undefined &&
    !(Array.isArray(allowed) && allowed.every((v: unknown) => typeof v === 'string' && v.trim() && v.trim() === v))
  ) {
    throw fail('FORBIDDEN', 'quote-card.expose.allowed_callers 应为非空字符串数组');
  }

  return {
    enabled: conf?.enabled !== false,
    allowedCallers: Array.isArray(allowed) && allowed.length ? allowed : null,
    requireMasterForWrite: conf?.require_master_for_write !== false
  };
};

/**
 * 授权：配置开关 → 调用方白名单 → 写操作要求主人身份（来自当前消息事件）
 * 抛出的错误在旧框架上会直接冒泡给调用方，新框架则返回 FORBIDDEN
 */
export const assertAllowed = (context: any, options: { write?: boolean } = {}) => {
  const conf = readExposeConfig();
  if (!conf.enabled) throw fail('FORBIDDEN', 'quote-card 的 expose 能力已被配置关闭');

  if (conf.allowedCallers) {
    const caller = context?.callerApp;
    if (!caller) throw fail('FORBIDDEN', '本动作不允许无插件身份的调用');
    if (!conf.allowedCallers.includes(caller)) {
      throw fail('FORBIDDEN', `调用方 ${caller} 不在 quote-card.expose.allowed_callers 白名单内`);
    }
  }

  if (options.write && conf.requireMasterForWrite) {
    const event = currentEvent();
    if (!event) throw fail('FORBIDDEN', '写操作需要在聊天消息链路内发起（按消息身份判断是否为机器人主人）');
    if (event.IsMaster !== true) throw fail('FORBIDDEN', '写操作仅限机器人主人');
  }

  context?.signal?.throwIfAborted?.();
};

export async function assertGalleryAccess(context: any) {
  assertAllowed(context);
  if (!galleryVisible(await readSettings(), currentEvent() ?? undefined)) {
    throw fail('FORBIDDEN', '背景列表仅限机器人主人查看');
  }
}

export const mayList = async () => galleryVisible(await readSettings(), currentEvent() ?? undefined);
export const mayRenderCustom = async () => customAllowed(await readSettings(), currentEvent() ?? undefined);
