import { RenderFiles } from './files';
import { Picture } from 'jsxp';
import type { ReactElement } from 'react';
import { accessSync, constants } from 'node:fs';
import { closeQueue, concurrency, enqueue, openQueue } from './queue';
import {requestSignal} from '../../app/requests';

type Instance={client:Picture;users:number;quarantined:boolean};
let picture: Instance | undefined;
let failures = 0;
let retryAfter = 0;
let probing=false;
const retiring=new Set<Promise<void>>();
const unavailable=()=>new Error('jsxp 暂不可用，请稍后重试');

function retire(current:Instance){
  if(picture!==current)return;
  picture=undefined;
  const job=Promise.resolve().then(()=>current.client.browser.close()).catch(()=>console.warn('[名言卡片] jsxp 关闭失败')).finally(()=>retiring.delete(job));
  retiring.add(job);
}

async function close() {
  if(picture)retire(picture);
  failures=retryAfter=0;
  probing=false;
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([Promise.all(retiring),new Promise<void>(resolve=>{
      timer=setTimeout(()=>{console.warn('[名言卡片] jsxp 关闭超时');resolve();},2000);
    })]);
  } finally {clearTimeout(timer);}
}

export function warmupRenderer() {
  openQueue();
  for (const key of ['PUPPETEER_EXECUTABLE_PATH', 'JSXP_EXECUTABLE_PATH']) {
    const file = process.env[key];
    if(!file)continue;
    try {accessSync(file,constants.X_OK);}
    catch {console.warn('[名言卡片] '+key+' 指定的浏览器不存在或不可执行，请检查配置');}
  }
}
export const disposeRenderer=()=>closeQueue(close);

function checkHealth(){
  if(picture?.quarantined || probing || Date.now()<retryAfter || retiring.size>=2) throw unavailable();
}
async function capture(component:ReactElement,quality:number,signal:AbortSignal){
  checkHealth();
  const probe=retryAfter>0;
  const current=(picture??={client:new Picture({timeout:15000},'playwright'),users:0,quarantined:false});
  current.users++;
  if(probe)probing=true;
  const started=performance.now();
  try{
    const image=await current.client.screenshot({component},{
      timeoutMs:30000,
      selector:'body',
      screenshot:{type:'jpeg',quality,scrollIntoView:false},
      goto:{waitUntil:'load',timeout:15000},
      playwright:{waitForStableFrames:1,maxContextPoolSize:concurrency}
    });
    if(!image?.length)throw new Error('jsxp 未返回图片');
    if(current===picture && !signal.aborted && (probe || !retryAfter)){
      failures=retryAfter=0;
    }
    return image;
  }catch(error){
    if(current===picture && !signal.aborted && (probe || !retryAfter) && (++failures>=2 || probe)){
      retryAfter=Date.now()+5000;
      console.warn('[名言卡片] jsxp 连续失败，暂停 5 秒',String(error).slice(0,160));
    }
    throw new Error('jsxp 生图失败，请稍后重试');
  }finally{
    current.users--;
    if(current===picture){
      if(probe)probing=false;
      // JSXP 给首选引擎分配剩余预算的 70%。为编译预留余量，慢请求后等待同批截图结束再隔离。
      if(performance.now()-started>=20000){
        retryAfter=Date.now()+5000;
        current.quarantined=true;
      }
      if(!current.users && current.quarantined)retire(current);
    }else if(signal.aborted){
      // 编译可能在卸载后才结束。只处理该请求原有的独立实例。
      void current.client.browser.close().catch(()=>{});
    }
  }
}

export async function renderPrepared(prepare:(files:RenderFiles)=>Promise<ReactElement>,quality=92){
  const request=requestSignal();
  request.throwIfAborted();
  checkHealth();
  return enqueue(async generation=>{
    checkHealth();
    const timer=new AbortController();
    const deadline=setTimeout(()=>timer.abort(new Error('素材准备超时')),10000);
    const signal=AbortSignal.any([request,generation,timer.signal]);
    const files=new RenderFiles(signal);
    let cancel:()=>void;
    const aborted=new Promise<never>((_,reject)=>{
      cancel=()=>reject(signal.reason);
      signal.addEventListener('abort',cancel,{once:true});
    });
    try{
      signal.throwIfAborted();
      const element=await Promise.race([prepare(files),aborted]);
      clearTimeout(deadline);
      signal.throwIfAborted();
      return await Promise.race([capture(element,quality,signal),aborted]);
    }finally{
      clearTimeout(deadline);
      signal.removeEventListener('abort',cancel!);
      await files.dispose();
    }
  });
}
export const renderPage=(component:ReactElement,quality=92)=>renderPrepared(async()=>component,quality);
