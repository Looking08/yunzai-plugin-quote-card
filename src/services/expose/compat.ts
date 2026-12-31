import { scoped, requestSignal } from '../../app/requests';
import * as alemon from 'alemonjs';

export type $Any = Record<string, any>;

/* ---------------------------------------------------------------- 兼容层 */

export const ExposeApi: any = (alemon as any).Expose;

/** 新版才有的 Expose.action / ExposeError，旧版退化成普通对象 / 普通 Error */
const ExposeErrorClass: any = (alemon as any).ExposeError;

/** 构造带 code 的失败：新版是 ExposeError，旧版手工挂 code */
export const fail = (code: string, message: string): Error => {
  if (typeof ExposeErrorClass === 'function') return new ExposeErrorClass(code, message);
  const err: any = new Error(message);
  err.name = 'ExposeError';
  err.code = code;
  return err;
};

/** 动作规格：两版字段并集，注册时按框架能力裁剪 */
type ActionSpec = {
  description: string;
  params?: Record<string, string>;
  returns?: Record<string, string>;
  inputSchema?: $Any;
  outputSchema?: $Any;
  effect?: 'read' | 'write' | 'unknown';
  authorize?: (input: any, context: any) => boolean;
  handler: (input: any, context?: any) => any;
};

export const action = (spec: ActionSpec) => {
  const guarded = {
    ...spec,
    handler: scoped(async (input: any, context?: any) => {
      const result = await spec.handler(input, context);
      requestSignal().throwIfAborted();
      return result;
    })
  };
  return typeof ExposeApi?.action === 'function' ? ExposeApi.action(guarded) : guarded;
};
