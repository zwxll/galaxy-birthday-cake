const activeCounts = new WeakMap();
const cancelBound = new WeakSet();

function resolveElements(doc = globalThis.document) {
  if (!doc?.getElementById) return null;
  const dialog = doc.getElementById('upload-notice-dialog');
  if (!dialog) return null;
  return {
    dialog,
    progressEl: doc.getElementById('upload-notice-progress'),
  };
}

export function showUploadNotice(message = '正在处理照片，请稍候…', doc = globalThis.document) {
  const els = resolveElements(doc);
  if (!els) return;
  const { dialog, progressEl } = els;
  const nextCount = (activeCounts.get(dialog) || 0) + 1;
  activeCounts.set(dialog, nextCount);

  if (!cancelBound.has(dialog) && typeof dialog.addEventListener === 'function') {
    cancelBound.add(dialog);
    dialog.addEventListener('cancel', (event) => {
      if ((activeCounts.get(dialog) || 0) > 0) {
        event.preventDefault();
      }
    });
  }

  if (progressEl && message) {
    progressEl.textContent = message;
  }

  if (!dialog.open && typeof dialog.showModal === 'function') {
    dialog.showModal();
  }
}

export function updateUploadNotice(message, doc = globalThis.document) {
  if (!message) return;
  const els = resolveElements(doc);
  if (els?.progressEl) {
    els.progressEl.textContent = message;
  }
}

export function hideUploadNotice(doc = globalThis.document) {
  const els = resolveElements(doc);
  if (!els) return;
  const { dialog } = els;
  const current = activeCounts.get(dialog) || 0;
  const nextCount = Math.max(0, current - 1);
  activeCounts.set(dialog, nextCount);

  if (nextCount === 0 && dialog.open && typeof dialog.close === 'function') {
    dialog.close();
  }
}
