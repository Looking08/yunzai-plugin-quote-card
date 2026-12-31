import { Format } from 'alemonjs';
import type { Button, Rows } from './types';

// 保留分组、执行指令和完整标签。超过一行的宽度时自动换行。
export function buttonLayout(actions: Rows) {
  const seen = new Set<string>();
  const rows: Button[][] = [];
  for (const buttons of actions) {
    let row: Button[] = [];
    let width = 0;
    for (const [label, command] of buttons) {
      if (!command.trim() || seen.has(command)) continue;
      const size = Array.from(label).length;
      if (!size || size > 4) throw new RangeError('按钮标签应为 1 到 4 个字');
      if (width + size > 8 || row.length === 5) {
        rows.push(row);
        row = [];
        width = 0;
      }
      row.push([label, command]);
      seen.add(command);
      width += size;
    }
    if (row.length) rows.push(row);
  }
  if (rows.length > 5) throw new RangeError('按钮超过五行，请分页');
  return rows;
}

export function keyboard(rows: Rows) {
  const group = Format.createButtonGroup();
  rows.forEach((row, i) => {
    group.addRow();
    for (const [label, command] of row) {
      const link = command.startsWith('https://');
      group.addButton(label, command, {
        type: link ? 'link' : 'command',
        autoEnter: !link,
        style: i === 0 ? 'blue' : 'gray',
        rawData: {}
      });
    }
  });
  return group;
}
