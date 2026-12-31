import React from 'react';
import { defineConfig } from 'jsxp';
import { readFileSync } from 'node:fs';
import QuoteCard from './src/img/views/QuoteCard';
import HelpCard from './src/img/views/HelpCard';
import GalleryCard from './src/img/views/GalleryCard';
import ResultCard from './src/img/views/ResultCard';

const art =
  'data:image/png;base64,' + readFileSync(new URL('./src/assets/backgrounds/letter.png', import.meta.url)).toString('base64');
const sample = 'data:image/jpeg;base64,' + readFileSync(new URL('./src/assets/help-bg.jpg', import.meta.url)).toString('base64');
const items = [1, 3, 6, 8].map((slot, i) => ({ slot, src: i % 2 ? sample : art, size: '示例' }));
export default defineConfig({
  routes: {
    '/quote': { component: <QuoteCard art={art} text={'山中何事？\n松花酿酒，春水煎茶。'} senderName='张可久' /> },
    '/help': { component: <HelpCard art={art} version='preview' master /> },
    '/backgrounds': { component: <GalleryCard art={art} items={items} total={28} page={2} pages={2} canEdit /> },
    '/result': { component: <ResultCard art={art} status='saved' title='已保存 2 张背景' detail='背景编号　#01、#02' /> }
  }
});
