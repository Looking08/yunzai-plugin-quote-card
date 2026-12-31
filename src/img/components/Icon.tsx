import React from 'react';

// 统一 48×48 画布，所有路径均为插件内联矢量。
const paths = {
  feather: 'M5 43L32 16M11 37C9 23 18 8 42 5L38 18L29 21L36 22L30 30L23 31L26 34Q20 38 11 37Z',
  album: 'M6 12H38V40H6ZM12 6H44V34M7 34L16 24L23 31L29 25L38 34M29 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  add: 'M7 15H41V41H7ZM24 33V5M15 14L24 5L33 14',
  trash: 'M7 13H41M18 13V7H30V13M12 13L15 41H33L36 13M20 21V33M28 21V33',
  check: 'M7 25L19 37L41 11',
  alert: 'M24 5L45 41H3ZM24 17V27M24 34V35',
  book: 'M24 13Q14 6 4 10V37Q14 33 24 40Q34 33 44 37V10Q34 6 24 13V40'
};
export type SymbolName = keyof typeof paths;
export function Icon({ name, size = 48 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox='0 0 48 48'
      fill='none'
      stroke='currentColor'
      strokeWidth='3'
      strokeLinecap='round'
      strokeLinejoin='round'
    >
      <path d={paths[name]} />
    </svg>
  );
}
