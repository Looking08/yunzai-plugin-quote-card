import { fileURLToPath } from "node:url";

// src/img/theme/index.ts
const ink = "#163f40";
const teal = "#23665f";
const red = "#ae452a";
const muted = "#516965";
const gold = "#be8b49";
const line = "#dbc9ab";
const paper = "#fcf6e9";
const serif = "\"Songti SC\",\"STSong\",\"Noto Serif CJK SC\",\"Source Han Serif SC\",\"SimSun\",serif";
const sans = "\"PingFang SC\",\"Microsoft YaHei\",\"Noto Sans CJK SC\",\"Source Han Sans SC\",sans-serif";
const cover = encodeURIComponent(fileURLToPath(new URL("../../assets/backgrounds/letter.png", import.meta.url)));

export { cover, gold, ink, line, muted, paper, red, sans, serif, teal };