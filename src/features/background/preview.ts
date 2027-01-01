import React from 'react';
import { RenderFiles } from '../../services/renderer/files';
import { renderPrepared } from '../../services/renderer';
import { imageSize } from 'image-size';
import { validImage } from '../../shared/validation';

function sheet(content: React.ReactNode, style: React.CSSProperties) {
  return React.createElement(
    'html',
    null,
    React.createElement('body', { style: { margin: 0, width: 'fit-content', ...style } }, content)
  );
}

export function previewTile(file: string, limit = 1600) {
  return renderPrepared(
    async files => {
      const snapshot = await files.snapshot(file);
      if (!(await validImage(snapshot, files))) throw new Error('背景图片不可读');
      return sheet(
        React.createElement('img', {
          src: encodeURIComponent(snapshot),
          style: { display: 'block', maxWidth: limit, maxHeight: limit }
        }),
        { background: '#fff' }
      );
    },
    limit === 480 ? 80 : 90
  );
}

// 保存成功后将原始上传内容暂存，避免并发替换槽位改变回执，也不在内存中累积整批图片。
export class UploadPreview {
  private staging = new RenderFiles();
  private files: string[] = [];
  private bytes = 0;
  private pixels = 0;
  private full = false;
  get count() {
    return this.files.length;
  }

  async add(buf: Buffer) {
    if (this.full || this.count >= 12) return;
    try {
      const { width, height } = imageSize(buf);
      this.bytes += buf.length;
      this.pixels += width * height;
      if (this.bytes > 40 * 1024 * 1024 || this.pixels > 64_000_000) {
        this.full = true;
        return;
      }
      this.files.push(await this.staging.snapshot(buf));
    } catch {
      this.full = true;
    }
  }

  async render() {
    if (!this.count) return null;
    if (this.count === 1) return previewTile(this.files[0]);
    const columns = Math.min(4, Math.ceil(Math.sqrt(this.count)));
    const content = this.files.map((file, key) =>
      React.createElement('img', {
        key,
        src: encodeURIComponent(file),
        style: { display: 'block', width: 360, height: 256, objectFit: 'contain', background: '#fcf6e9' }
      })
    );
    return renderPrepared(
      async files => {
        await files.reserve(this.pixels);
        return sheet(content, {
          display: 'grid',
          gridTemplateColumns: 'repeat(' + columns + ',360px)',
          padding: 12,
          gap: 12,
          background: '#e4dbc6'
        });
      },
      90,
      { pixels: this.pixels + this.count * 360 * 256 }
    );
  }

  async dispose() {
    await this.staging.dispose();
  }
}
