import React from 'react';
import { Sheet, Mark } from '../components/Page';
import { Icon } from '../components/Icon';
import { cover, line, red, teal, serif, muted } from '../theme';

export type ResultProps = { status: 'saved' | 'deleted' | 'failed'; title: string; detail: string; art?: string };
export default function ResultCard({ status, title, detail, art = cover }: ResultProps) {
  const ok = status === 'saved';
  const color = ok ? teal : red;
  return (
    <Sheet width={960}>
      <div style={{ height: 244, background: 'url("' + art + '") center 36% / cover', padding: '46px 52px' }}>
        <Mark text='名言卡片' />
        <b style={{ display: 'block', fontFamily: serif, fontSize: 60, marginTop: 15 }}>背景相册</b>
      </div>
      <div
        style={{
          margin: '-26px 34px 34px',
          position: 'relative',
          display: 'flex',
          gap: 26,
          padding: '34px 30px',
          borderRadius: 22,
          background: '#fffcf6',
          border: '2px solid ' + line
        }}
      >
        <div style={{ color, background: ok ? '#e0eee5' : '#f9e4d6', padding: 17, borderRadius: 48, alignSelf: 'flex-start' }}>
          <Icon name={ok ? 'check' : status === 'deleted' ? 'trash' : 'alert'} size={55} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontSize: 44, color }}>{title}</b>
          <div
            style={{
              marginTop: 12,
              lineHeight: 1.5,
              color: muted,
              fontSize: 32,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere'
            }}
          >
            {detail}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
