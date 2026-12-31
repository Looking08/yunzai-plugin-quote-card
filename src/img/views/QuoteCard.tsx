import React from 'react';
import { Sheet } from '../components/Page';
import { Icon } from '../components/Icon';
import { cover, red, gold, ink, serif } from '../theme';

// JSXP 在整段 HTML 中匹配 CSS url()。相邻文本节点在 SSR 中以注释分隔，显示内容不变。
const literal = (value: string) => value.split(/(?<=url)(?=\()/i);

type Props = {
  bgColor?: string;
  bgImage?: string;
  avatar?: string;
  text: string;
  senderName: string;
  width?: number;
  height?: number;
  art?: string;
  backgroundFit?: 'cover' | 'contain';
  backgroundX?: number;
  backgroundY?: number;
};

const unit = (x: number) => Math.max(0, Math.min(1, x));

export default function QuoteCard({
  bgImage,
  bgColor,
  avatar,
  text,
  senderName,
  width = 1280,
  height = 640,
  art = cover,
  backgroundFit = 'cover',
  backgroundX = 50,
  backgroundY = 50
}: Props) {
  const content = text.trim().replace(/\r\n?/g, '\n');
  const lines = content.split('\n').map(line => Array.from(line).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.65 : 1), 0));
  // 用等效行数连续调整图文分区。实际换行与最终高度由浏览器决定。
  const density = unit((lines.reduce((n, l) => n + Math.max(1, l / 12), 0) - 3) / 2);
  const px = (n: number) => (n * width) / 1280;
  const h = Math.max(560, Math.min(2304, (height * 1280) / width));
  const stacked = Math.max(density, unit((h - 850) / 310));
  const header = Math.min(980, h * 0.48) * stacked;
  const panel = 580 + 540 * stacked;
  const available = h - header - 272;
  const longest = lines.reduce((max, n) => Math.max(max, n), 0);
  const maxFont = Math.round(70 + 28 * unit((h - 1200) / 800));
  let fontSize = longest > 0 && longest <= 12 ? Math.min(maxFont, Math.floor((panel - 10) / longest)) : maxFont;
  for (; fontSize > 48; fontSize--) {
    const rows = lines.reduce((n, l) => n + Math.max(1, Math.ceil((l * fontSize) / (panel - 8))), 0);
    if (rows * fontSize * 1.45 <= available) break;
  }
  const source = bgImage || (!bgColor ? art : '');
  const custom = !!bgImage || !!bgColor;
  const fade = custom ? '#fff7e8f5' : '#fff7e89c';
  const transition = unit((stacked - 0.45) / 0.4);
  const diagonal = `linear-gradient(${90 - 85 * stacked}deg,${fade} 0%,${fade} ${43 + stacked * 26}%,transparent ${68 + stacked * 18}%)`;
  return (
    <Sheet width={width}>
      <div
        style={{
          position: 'relative',
          width,
          minHeight: Math.round(px(h)),
          background: '#fff7e8',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: px(56) + 'px ' + px(80) + 'px',
          paddingTop: px(header + 56)
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: stacked <= 0.85 ? '100%' : px(h + (header + 90 - h) * unit((stacked - 0.85) / 0.15)),
            background: bgColor || '#fff7e8'
          }}
        >
          {source && (
            <img
              src={source}
              style={{
                width: '100%',
                height: '100%',
                objectFit: bgImage ? backgroundFit : 'cover',
                objectPosition: bgImage ? backgroundX + '% ' + backgroundY + '%' : '68% 38%'
              }}
            />
          )}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: diagonal,
              opacity: 1 - transition
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to bottom,transparent ' + px(header * 0.67) + 'px,#fff7e8 ' + px(header + 84) + 'px)',
              opacity: transition
            }}
          />
        </div>
        <div
          style={{
            position: 'absolute',
            inset: px(23),
            border: Math.max(1, px(2)) + 'px solid rgba(173,128,65,.54)',
            outline: '1px solid #fff9',
            outlineOffset: px(5)
          }}
        />
        <div style={{ position: 'relative', width: px(panel) }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: px(20), height: px(70), color: red }}>
            <span style={{ fontFamily: 'Georgia,serif', fontSize: px(128), lineHeight: 1, marginTop: px(44) }}>“</span>
            <span style={{ height: px(2), width: px(90), background: gold }} />
            <span style={{ fontSize: px(24), color: gold }}>✦</span>
          </div>
          <div
            style={{
              margin: px(20) + 'px 0 ' + px(38) + 'px',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              tabSize: 2,
              fontFamily: serif,
              fontSize: px(fontSize),
              textWrap: density > 0.5 ? 'wrap' : 'balance',
              lineHeight: 1.45,
              fontWeight: 800,
              color: ink
            }}
          >
            {literal(content)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: px(19) }}>
            <div
              style={{
                flexShrink: 0,
                width: px(74),
                height: px(74),
                background: '#235f5a',
                color: '#fff3d7',
                borderRadius: '50%',
                border: px(4) + 'px solid #fff8eb',
                boxShadow: '0 0 0 2px #b58e58',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden'
              }}
            >
              {avatar ? (
                <img src={avatar} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Icon name='feather' size={px(40)} />
              )}
            </div>
            <b style={{ fontSize: px(32 + 10 * unit((h - 1200) / 800)), overflowWrap: 'anywhere', minWidth: 0, color: ink }}>
              {literal(senderName)}
            </b>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
