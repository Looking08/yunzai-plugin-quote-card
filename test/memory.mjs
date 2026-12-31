import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { after } from 'node:test';

const run = promisify(execFile);
let peak = 0,
  chrome = 0,
  sampling = false;
async function sample() {
  if (sampling) return;
  sampling = true;
  try {
    const { stdout } = await run('ps', ['-axo', 'pid=,ppid=,rss=,comm='], { maxBuffer: 8 * 1024 * 1024 });
    const children = new Map();
    for (const row of stdout.trim().split('\n')) {
      const [pid, parent, rss, ...command] = row.trim().split(/\s+/);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push({ pid, rss: Number(rss), browser: /chrome|chromium/i.test(command.join(' ')) });
    }
    const pending = [String(process.pid)];
    let total = process.memoryUsage().rss / 1024,
      browsers = 0;
    for (const id of pending)
      for (const proc of children.get(id) ?? []) {
        pending.push(proc.pid);
        total += proc.rss;
        if (proc.browser) browsers += proc.rss;
      }
    peak = Math.max(peak, total);
    chrome = Math.max(chrome, browsers);
  } catch {
    clearInterval(timer);
  } finally {
    sampling = false;
  }
}
const timer = setInterval(sample, 500).unref();
after(() => {
  clearInterval(timer);
  if (peak)
    console.log(
      '采样峰值 RSS（共享页可能重复计数）进程树 ' +
        Math.round(peak / 1024) +
        ' MiB，浏览器子进程 ' +
        Math.round(chrome / 1024) +
        ' MiB'
    );
});
