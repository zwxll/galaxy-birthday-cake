import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  showUploadNotice,
  updateUploadNotice,
  hideUploadNotice,
} from '../src/ui/UploadNotice.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMockNoticeDoc() {
  const listeners = new Map();
  let showCalls = 0;
  let closeCalls = 0;

  const dialog = {
    open: false,
    showModal() {
      showCalls += 1;
      this.open = true;
    },
    close() {
      closeCalls += 1;
      this.open = false;
    },
    addEventListener(type, fn) {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    },
    dispatchCancel() {
      let defaultPrevented = false;
      const event = {
        preventDefault() {
          defaultPrevented = true;
        },
      };
      for (const fn of listeners.get('cancel') || []) {
        fn(event);
      }
      return defaultPrevented;
    },
  };

  const progressEl = { textContent: '' };

  const doc = {
    getElementById(id) {
      if (id === 'upload-notice-dialog') return dialog;
      if (id === 'upload-notice-progress') return progressEl;
      return null;
    },
  };

  return {
    doc,
    dialog,
    progressEl,
    get showCalls() {
      return showCalls;
    },
    get closeCalls() {
      return closeCalls;
    },
  };
}

test('UploadNotice opens modal, updates progress, blocks Escape while active, and closes on refcount 0', () => {
  const mock = createMockNoticeDoc();

  showUploadNotice('正在上传照片 1 / 2…', mock.doc);
  assert.equal(mock.dialog.open, true);
  assert.equal(mock.showCalls, 1);
  assert.equal(mock.progressEl.textContent, '正在上传照片 1 / 2…');
  assert.equal(mock.dialog.dispatchCancel(), true);

  updateUploadNotice('正在上传照片 2 / 2…', mock.doc);
  assert.equal(mock.progressEl.textContent, '正在上传照片 2 / 2…');

  showUploadNotice('嵌套上传任务…', mock.doc);
  assert.equal(mock.showCalls, 1);
  hideUploadNotice(mock.doc);
  assert.equal(mock.dialog.open, true);
  assert.equal(mock.closeCalls, 0);

  hideUploadNotice(mock.doc);
  assert.equal(mock.dialog.open, false);
  assert.equal(mock.closeCalls, 1);
  assert.equal(mock.dialog.dispatchCancel(), false);
});

test('UploadNotice is safe no-op when DOM is unavailable', () => {
  assert.doesNotThrow(() => {
    showUploadNotice('test', null);
    updateUploadNotice('test', null);
    hideUploadNotice(null);
  });
});

test('index.html contains upload notice dialog with copyright statement and Douyin ID', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.match(html, /id="upload-notice-dialog"/);
  assert.match(html, /开源说明与版权声明/);
  assert.match(html, /Vvxxx1223/);
  assert.match(html, /侵权必究/);
});

test('README.md references all preview and Alipay QR images and every asset exists on disk', () => {
  const readme = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
  assert.match(readme, /Vvxxx1223/);
  assert.match(readme, /侵权必究/);
  assert.match(readme, /制作不易，你的支持是我最大的动力，您可以稍微支持一下我的作品，感谢使用/);

  const assets = [
    'docs/images/preview-cake-blessing.jpg',
    'docs/images/preview-cake-firework-text.jpg',
    'docs/images/preview-nebula-gallery.jpg',
    'docs/images/preview-photo-focus.jpg',
    'docs/images/support-alipay-qr.jpg',
  ];
  for (const rel of assets) {
    assert.ok(readme.includes(rel), `README.md missing reference to ${rel}`);
    assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing asset file ${rel}`);
  }
});
