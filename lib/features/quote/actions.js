// src/features/quote/actions.ts
const help = ["名言帮助", "/名言帮助"];
const gallery = ["背景列表", "/名言照片列表"];
const usage = ["使用说明", "/名言用法"];
const quoteActions = (visible) => [[help, visible ? gallery : usage]];

export { gallery, help, quoteActions, usage };