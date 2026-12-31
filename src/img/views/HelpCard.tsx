import React from 'react';
import { Page, Section } from '../components/Page';
import { Icon, type SymbolName } from '../components/Icon';
import { line, red, teal, muted } from '../theme';

function Entry({
  icon,
  command,
  description,
  owner = false
}: {
  icon: SymbolName;
  command: string;
  description: string;
  owner?: boolean;
}) {
  const color = owner ? red : teal;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 32,
        padding: '29px 34px',
        border: '2px solid ' + line,
        borderRadius: 20,
        background: '#fffdfa',
        marginBottom: 18
      }}
    >
      <div style={{ borderRadius: 24, color, background: owner ? '#fbe9da' : '#e3f0e8', padding: 21 }}>
        <Icon name={icon} size={54} />
      </div>
      <div style={{ flex: 1 }}>
        <b style={{ color, fontSize: 42 }}>{command}</b>
        <div style={{ fontSize: 34, lineHeight: 1.5, marginTop: 6, color: muted }}>{description}</div>
      </div>
    </div>
  );
}
export default function HelpCard({
  version,
  listPublic = true,
  master = false,
  art
}: {
  version: string;
  listPublic?: boolean;
  master?: boolean;
  art?: string;
}) {
  return (
    <Page
      art={art}
      tag='名言卡片'
      title='使用手册'
      subtitle='把聊天里的好句子，收进画里。'
      footer={'使用 / 或 # 均可　·　v' + version}
    >
      <Section title='制作卡片' extra='群聊与私聊' />
      <Entry icon='feather' command='/名言' description='引用一条文字消息，再发送这条指令。' />
      {listPublic && <Entry icon='album' command='/名言照片列表' description='查看背景编号，翻页可发送 /名言照片列表2。' />}
      {master && (
        <div style={{ marginTop: 42 }}>
          <Section title='管理背景' extra='仅主人可操作' />
          {!listPublic && <Entry owner icon='album' command='/名言照片列表' description='查看背景编号，当前列表仅主人可见。' />}
          <Entry
            owner
            icon='add'
            command='/名言添加照片'
            description='可附多张图。指定起始编号如 /名言添加照片10，会替换对应位置的旧图。'
          />
          <Entry owner icon='trash' command='/名言删除照片10' description='删除 10 号背景。请先核对相册中的编号。' />
        </div>
      )}
      <div
        style={{
          fontSize: 32,
          lineHeight: 1.6,
          marginTop: 30,
          padding: '24px 32px',
          background: '#f4e9d3',
          borderLeft: '6px solid #bd8d4e'
        }}
      >
        没有原作者信息时，卡片会使用发指令者的署名。转发前请核对。
      </div>
    </Page>
  );
}
