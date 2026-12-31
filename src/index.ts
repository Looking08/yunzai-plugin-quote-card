import { defineChildren } from 'alemonjs';
import { lifecycle } from './app/lifecycle';
import responseRouter from './router';
import koaRouter from './api-router';
import { quoteCardExpose } from './services/expose';

export default defineChildren({
  register() {
    return {
      responseRouter,
      koaRouter,
      ...(quoteCardExpose ? { expose: quoteCardExpose } : {})
    };
  },
  ...lifecycle
});
