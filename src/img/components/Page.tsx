import React from 'react';
import { cover, ink, muted, paper, gold, red, sans, serif, line } from '../theme';
import { Icon } from './Icon';

export function Sheet({ children, width = 1280 }: { children: React.ReactNode; width?: number }) {
  return (
    <html>
      <head>
        <meta charSet='utf-8' />
        <style>{' *{box-sizing:border-box} img,svg{display:block} '}</style>
      </head>
      <body style={{ margin: 0, width, fontFamily: sans, background: paper, color: ink }}>{children}</body>
    </html>
  );
}
export function Mark({ text }: { text: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 15, color: red, fontWeight: 600, letterSpacing: 5, fontSize: 25 }}>
      <Icon name='feather' size={38} />
      {text}
      <span style={{ width: 78, height: 2, background: gold }} />✦
    </div>
  );
}
export function Page({
  title,
  tag,
  subtitle,
  children,
  footer,
  art = cover
}: {
  title: string;
  tag: string;
  subtitle: string;
  children: React.ReactNode;
  footer: string;
  art?: string;
}) {
  return (
    <Sheet>
      <div style={{ position: 'relative', height: 440, overflow: 'hidden' }}>
        <img src={art} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 40%' }} />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            padding: '78px 72px',
            background: 'linear-gradient(90deg,#fff4df88,transparent 58%)'
          }}
        >
          <Mark text={tag} />
          <div
            style={{ fontFamily: serif, fontSize: 91, fontWeight: 900, letterSpacing: 7, lineHeight: 1.3, margin: '22px 0 14px' }}
          >
            {title}
          </div>
          <div style={{ fontSize: 33, fontWeight: 600 }}>{subtitle}</div>
        </div>
      </div>
      <div
        style={{
          position: 'relative',
          marginTop: -34,
          borderRadius: '40px 40px 0 0',
          background: paper,
          padding: '42px 54px 32px',
          borderTop: '3px solid white'
        }}
      >
        {children}
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginTop: 36, color: muted, fontSize: 27 }}>
          <span style={{ color: gold }}>✦</span>
          {footer}
          <span style={{ height: 1, flex: 1, background: line }} />
          <b style={{ letterSpacing: 5, fontFamily: serif }}>名言收藏册</b>
        </div>
      </div>
    </Sheet>
  );
}
export function Section({ title, extra }: { title: string; extra: string }) {
  return (
    <div style={{ display: 'flex', gap: 20, alignItems: 'center', marginBottom: 24 }}>
      <span style={{ color: gold, fontSize: 34 }}>✦</span>
      <b style={{ fontSize: 46, fontFamily: serif, letterSpacing: 3 }}>{title}</b>
      <div style={{ flex: 1, height: 1, background: line }} />
      <span style={{ fontSize: 30, color: muted }}>{extra}</span>
    </div>
  );
}
