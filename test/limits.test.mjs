import test from 'node:test';
import assert from 'node:assert/strict';
import {Picture} from 'jsxp';
import {renderPage,renderPrepared,disposeRenderer,warmupRenderer} from '../lib/services/renderer/index.js';
import {enqueue,maxWaiting,maxWaitMs} from '../lib/services/renderer/queue.js';
import {scoped,stopRequests,startRequests} from '../lib/app/requests.js';
import {downloadImage} from '../lib/infrastructure/network/images.js';
import {offerRetry,takeRetry,clearSessions} from '../lib/services/message/session.js';
import {access} from 'node:fs/promises';

const ok=Buffer.from('image');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function faster(t,delay){
  const schedule=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>schedule(fn,ms===delay?25:ms,...args));
}
test.afterEach(async()=>{startRequests();clearSessions();await disposeRenderer();warmupRenderer();});

test('两个执行名额和二十个排队名额，溢出请求不准备素材',async()=>{
  const gate=Promise.withResolvers();
  const current=Array.from({length:2},()=>enqueue(()=>gate.promise));
  const queued=Array.from({length:maxWaiting},(_,i)=>enqueue(async()=>i));
  await assert.rejects(renderPrepared(async()=>assert.fail()),/队列已满/);
  gate.resolve();
  await Promise.all(current);
  assert.deepEqual(await Promise.all(queued),Array.from({length:20},(_,i)=>i));
});

test('排队超时释放名额且迟到任务不会启动',async t=>{
  faster(t,maxWaitMs);
  const gate=Promise.withResolvers();
  const active=[enqueue(()=>gate.promise),enqueue(()=>gate.promise)];
  await assert.rejects(enqueue(async()=>assert.fail()),/排队超时/);
  gate.resolve();
  await Promise.all(active);
  assert.equal(await enqueue(async()=>42),42);
});

test('卸载取消待执行请求，限制排空时间，迟到的旧结果不污染新队列',async t=>{
  faster(t,3000);
  const gate=Promise.withResolvers();
  const active=[enqueue(()=>gate.promise),enqueue(()=>gate.promise)];
  const waiting=enqueue(async()=>assert.fail());
  const stopped=Promise.all([...active,waiting].map(p=>assert.rejects(p,/已卸载/)));
  await disposeRenderer();
  await stopped;
  warmupRenderer();
  assert.equal(await enqueue(async()=>1),1);
  gate.resolve();
  await tick();
  assert.equal(await enqueue(async()=>2),2);
});

test('素材准备超时清理临时文件，不出图也不触发冷却',async t=>{
  faster(t,10000);
  const shots=t.mock.method(Picture.prototype,'screenshot',async()=>ok);
  let file;
  await assert.rejects(renderPrepared(async files=>{
    file=await files.snapshot(Buffer.from('snapshot'));
    return new Promise(()=>{});
  }),/素材准备超时/);
  await assert.rejects(access(file),{code:'ENOENT'});
  assert.equal(shots.mock.callCount(),0);
  assert.equal(await renderPage(null),ok);
});

test('累加背景与画布像素，大图串行且失败释放额度',async t=>{
  t.mock.method(Picture.prototype,'screenshot',async()=>ok);
  let active=0, peak=0;
  const draw=fail=>renderPrepared(async files=>{
    await files.reserve(7_000_000);
    await files.reserve(6_000_000);
    peak=Math.max(peak,++active);
    await tick();
    active--;
    if(fail)throw Error('bad asset');
    return null;
  });
  await Promise.all([assert.rejects(draw(true),/bad asset/),draw(false),draw(false)]);
  assert.equal(peak,1);
});

test('素材准备跨过冷却边界不可穿透，恢复时只允许一次探测',async t=>{
  let now=100;
  t.mock.method(Date,'now',()=>now);
  const gate=Promise.withResolvers(), probe=Promise.withResolvers(), started=Promise.withResolvers();
  let calls=0;
  t.mock.method(Picture.prototype,'screenshot',async()=>{
    if(++calls<=2)return null;
    started.resolve();
    return probe.promise;
  });
  const delayed=renderPrepared(()=>gate.promise);
  for(let i=0;i<2;i++)await assert.rejects(renderPage(null),/生图失败/);
  gate.resolve(null);
  await assert.rejects(delayed,/暂不可用/);
  assert.equal(calls,2);
  now+=5001;
  const recovering=renderPage(null);
  await started.promise;
  await assert.rejects(renderPage(null),/暂不可用/);
  probe.resolve(ok);
  assert.equal(await recovering,ok);
  await Promise.all([renderPage(null),renderPage(null)]);
  assert.equal(calls,5);
});

test('慢降级隔离实例，等待同批任务收尾，旧成功不能提前解除冷却',async t=>{
  let time=0,now=100;
  t.mock.method(performance,'now',()=>time);
  t.mock.method(Date,'now',()=>now);
  const slow=Promise.withResolvers(),other=Promise.withResolvers(), seen=[];
  let closed=0;
  t.mock.method(Picture.prototype,'screenshot',async function(){
    this.browser.close=async()=>{closed++};
    seen.push(this);
    return seen.length===1?slow.promise:seen.length===2?other.promise:ok;
  });
  const a=renderPage(null), b=renderPage(null);
  await tick();
  time=21100;
  slow.resolve(ok);
  await a;
  assert.equal(closed,0);
  await assert.rejects(renderPage(null),/暂不可用/);
  other.resolve(ok);
  await b;
  assert.equal(closed,1);
  await assert.rejects(renderPage(null),/暂不可用/);
  now+=5001;
  await renderPage(null);
  assert.notEqual(seen[2],seen[0]);
});

test('旧请求跨重载不能继续截图或创建重试会话',async t=>{
  const shots=t.mock.method(Picture.prototype,'screenshot',async()=>ok);
  const gate=Promise.withResolvers();
  const event={IsPrivate:true,UserId:'1',BotId:'2',Platform:'qq-bot'};
  const old=scoped(async()=>{
    await gate.promise;
    assert.equal(offerRetry(event,async()=>{}),undefined);
    await assert.rejects(renderPage(null),/已卸载/);
  })();
  stopRequests();
  await disposeRenderer();
  startRequests();
  warmupRenderer();
  gate.resolve();
  await old;
  assert.equal(shots.mock.callCount(),0);
  const cmd=offerRetry(event,async()=>{});
  assert.ok(takeRetry(event,cmd.slice(-32)));
});

test('卸载中断下载，旧任务不得恢复下载',async t=>{
  const started=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',(_,init)=>new Promise((_,reject)=>{
    init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true});
    started.resolve();
  }));
  const task=scoped(()=>downloadImage('https://example.invalid/img'))();
  await started.promise;
  stopRequests();
  await assert.rejects(task,/已卸载/);
});
