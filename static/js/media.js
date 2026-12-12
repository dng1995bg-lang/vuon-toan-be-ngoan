/**
 * Client-Side Media Store & One-Click Image Optimizer for Cô Trang Kids v5 CMS.
 * Lets Admin upload custom images (PNG/JPG/WebP) from Mac, Windows, iPad or iPhone
 * to customize outer site background, Phiếu Bé Ngoan frame, QR code, and world cards.
 */

import { api } from './api.js';

class SiteMediaStore {
  constructor() {
    this.map = {};
    this._certDataUri = null;
    this._certDataUrlKey = '';
  }

  async load() {
    try {
      const res = await api.getSiteMedia();
      this.setMap(res?.media || {});
    } catch {}
    return this.map;
  }

  setMap(nextMap) {
    this.map = nextMap && typeof nextMap === 'object' ? { ...nextMap } : {};
    if (this.map.cert_bg !== this._certDataUrlKey) {
      this._certDataUri = null;
      this._certDataUrlKey = '';
    }
    this.applyGlobalBackground();
  }

  get(slot) {
    return this.map[slot] || null;
  }

  getWorldCardImage(topicId) {
    return this.map[`world_card:${topicId}`] || null;
  }

  applyGlobalBackground() {
    if (typeof document === 'undefined' || !document.body) return;
    const bgUrl = this.map.site_bg || '';
    if (bgUrl) {
      document.body.style.setProperty('--custom-site-bg', `url("${bgUrl}")`);
      document.body.classList.add('has-custom-bg');
    } else {
      document.body.style.removeProperty('--custom-site-bg');
      document.body.classList.remove('has-custom-bg');
    }
  }

  async getCertBgDataUri(strict = false) {
    const url = this.map.cert_bg;
    if (!url) return null;
    if (this._certDataUri && this._certDataUrlKey === url) {
      return this._certDataUri;
    }
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const dataUri = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      this._certDataUri = dataUri;
      this._certDataUrlKey = url;
      return dataUri;
    } catch (err) {
      if (strict) throw new Error('Không tải được ảnh khung Phiếu Bé Ngoan tùy chỉnh. Vui lòng thử lại.');
      return null;
    }
  }
}

export const siteMedia = new SiteMediaStore();

/**
 * Resize and compress any selected image file (Mac / iPad / iPhone camera roll)
 * cleanly into a lightweight WebP/JPEG blob <= 1.2 MB before uploading.
 */
export async function compressImageFile(file, maxSide = 1400) {
  if (!file) throw new Error('Chưa chọn tệp ảnh.');
  if (!/^image\/(png|jpe?g|webp)$/i.test(file.type || '')) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP.');
  }

  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(url);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc tệp ảnh này.'));
    };
    el.src = url;
  });

  const srcW = img.naturalWidth || img.width || 800;
  const srcH = img.naturalHeight || img.height || 600;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const cv = document.createElement('canvas');
  cv.width = dstW;
  cv.height = dstH;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, dstW, dstH);

  const isPng = file.type === 'image/png';
  const targetType = isPng && dstW * dstH <= 900 * 900 ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((resolve) => cv.toBlob(resolve, targetType, 0.86));
  if (!blob) throw new Error('Không thể nén ảnh trên trình duyệt này.');
  return blob;
}
