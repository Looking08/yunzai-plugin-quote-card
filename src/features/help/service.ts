import fs from 'node:fs/promises';
import React from 'react';
import HelpPage from '../../img/views/HelpCard';
import { readSettings } from '../../app/config';
import { renderPage, rendererSignal } from '../../services/renderer';

/** 读 package.json 的版本号（src 与 lib 两种层级都能命中） */
export const readVersion = async (): Promise<string> => {
  try {
    const raw = await fs.readFile(new URL('../../../package.json', import.meta.url), 'utf8');
    return (JSON.parse(raw) as { version?: string }).version ?? '1.0.0';
  } catch {
    return '1.0.0';
  }
};

export const renderHelp = async (master = false) => {
  const generation = rendererSignal();
  const { listPublic } = await readSettings();
  const version = await readVersion();
  generation.throwIfAborted();
  const image = await renderPage(React.createElement(HelpPage, { master, version, listPublic }), 92);
  return { image, version, listPublic };
};
