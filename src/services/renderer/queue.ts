import { AsyncResource } from 'node:async_hooks';
export const concurrency = 2;
export const maxWaiting = 20;
export const maxWaitMs = 15000;
const waiting: {start:()=>void; cancel:(reason:Error)=>void}[]=[];
let active=0;
let closing: Promise<void>|undefined;
let controller=new AbortController();
let barrier=Promise.resolve();
let drained: (()=>void)|undefined;
let paused=false;
export const rendererSignal=()=>controller.signal;

function pump(){
  while(!paused && waiting.length && active<concurrency) waiting.shift()!.start();
}

export function enqueue<T>(task:(signal:AbortSignal)=>Promise<T>):Promise<T>{
  if(closing) return Promise.reject(new Error('名言卡片渲染器已卸载'));
  if(waiting.length>=maxWaiting) return Promise.reject(new Error('出图队列已满，请稍后重试'));
  const {signal}=controller;
  const run=AsyncResource.bind(task);
  return new Promise<T>((resolve,reject)=>{
    const item={
      cancel(reason:Error){ clearTimeout(timer); reject(reason); },
      start(){
        clearTimeout(timer);
        active++;
        let finished=false;
        const finish=()=>{
          if(finished)return;
          finished=true;
          signal.removeEventListener('abort',abort);
          if(!--active)drained?.();
          pump();
        };
        const abort=()=>{reject(signal.reason);finish();};
        signal.addEventListener('abort',abort,{once:true});
        Promise.resolve().then(()=>run(signal)).then(resolve,reject).finally(finish);
      }
    };
    const timer=setTimeout(()=>{
      const index=waiting.indexOf(item);
      if(index>=0) { waiting.splice(index,1); item.cancel(new Error('出图排队超时，请稍后重试')); }
    },maxWaitMs);
    waiting.push(item);
    pump();
  });
}

export function openQueue(){
  if(!closing)return;
  closing=undefined;
  controller=new AbortController();
}

export function closeQueue(dispose:()=>Promise<void>){
  if(closing)return closing;
  paused=true;
  const old=controller;
  const reason=new Error('名言卡片渲染器已卸载');
  for(const item of waiting.splice(0))item.cancel(reason);
  const job=barrier.then(async()=>{
    if(active){
      const timer=setTimeout(()=>old.abort(reason),3000);
      await new Promise<void>(resolve=>{drained=resolve;});
      clearTimeout(timer);
      drained=undefined;
    }
    old.abort(reason);
    await dispose();
  });
  closing=job;
  const next=barrier=job.catch(()=>{}).then(()=>{
    if(barrier===next){paused=false;pump();}
  });
  return job;
}
