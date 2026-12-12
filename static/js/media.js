/**
 * Client-Side Media Store, Live Site Config Store & One-Click Image Optimizer
 * for Cô Trang Kids v6 Self-Serve Preschool CMS.
 */

import { api } from './api.js';

export const DEFAULT_PUBLIC_CONFIG = {
  plans: [
    {
      id: 'monthly',
      name: 'Gói 1 Tháng',
      subtitle: 'Mở khóa trọn bộ 128 trò chơi & 6 giọng AI trong 30 ngày',
      amount: 99000,
      original_amount: null,
      price_label: '99.000đ',
      period_label: '/ tháng',
      days: 30,
      badge: 'Linh hoạt',
      popular: false,
      enabled: true,
    },
    {
      id: 'yearly',
      name: 'Gói 1 Năm',
      subtitle: 'Tiết kiệm 66% — chỉ ~33.000đ/tháng học trọn năm',
      amount: 399000,
      original_amount: 1188000,
      original_price_label: '1.188.000đ',
      price_label: '399.000đ',
      period_label: '/ năm',
      days: 365,
      badge: 'Phổ biến nhất',
      popular: true,
      enabled: true,
    },
    {
      id: 'lifetime',
      name: 'Gói Vĩnh Viễn (VIP)',
      subtitle: 'Thanh toán 1 lần — bé học trọn đời + miễn phí mọi bản cập nhật',
      amount: 999000,
      original_amount: 1990000,
      original_price_label: '1.990.000đ',
      price_label: '999.000đ',
      period_label: 'trọn đời',
      days: null,
      badge: 'VIP Trọn Đời',
      popular: false,
      enabled: true,
    },
  ],
  trial: {
    enabled: true,
    days: 3,
    banner_text: '🎁 Bé đang dùng thử miễn phí {days} ngày trọn bộ 128 trò chơi — nâng cấp để bé học không giới hạn!',
  },
  bank: {
    bank_bin: '970418',
    bank_short: 'BIDV',
    bank_name: 'BIDV - CN Kinh Bắc',
    account_no: '2562236522',
    account_name: 'THAN VAN DUNG',
    zalo_phone: '0355346135',
    zalo_url: 'https://zalo.me/0355346135',
    support_hotline: '0355346135',
    support_facebook: '',
    static_qr_url: '/images/vietqr-bidv.jpg',
  },
  brand: {
    site_title: 'Cô Trang Kids',
    hero_badge: '🌸 Lớp Học Mầm Non Cô Trang • 2–5 Tuổi • Chuẩn Montessori',
    hero_title: 'Hãy để bé phát triển toàn diện nhất cùng Cô Trang Kids',
    hero_subtitle:
      '128 trò chơi Toán tư duy, Chữ cái, Tiếng Anh, Vẽ & Lái xe iPad cùng 6 giọng đọc dịu dàng của Cô Trang — học vui không áp lực, nhận Phiếu Bé Ngoan mỗi ngày!',
    teacher_name: 'Cô Trang',
    teacher_title: 'Giáo viên mầm non tận tâm • Người sáng lập Cô Trang Kids',
    school_name: 'Lớp Học Mầm Non Cô Trang Kids',
    announcement_bar: '🎉 Tặng ngay 3 ngày dùng thử miễn phí toàn bộ 128 trò chơi cảm ứng & camera cho bé 2–5 tuổi!',
    theme_preset: 'sky_pastel',
    bg_overlay_opacity: 20,
    bg_fit: 'cover',
    show_sky_animation: true,
  },
  certificate: {
    cert_title: 'PHIẾU BÉ NGOAN',
    cert_org: 'LỚP HỌC MẦM NON CÔ TRANG KIDS',
    cert_signer_name: 'Cô Trang',
    cert_signer_role: 'Giáo viên chủ nhiệm',
    cert_default_note: 'Con rất ngoan, tập trung và hoàn thành xuất sắc bài học hôm nay!',
    flowers_per_cert: 3,
    show_child_photo: true,
  },
  points: {
    points_per_game: 10,
    points_bonus_3flowers: 20,
    daily_checkin_points: 5,
    allow_parent_custom_bg: true,
    allow_parent_avatar_upload: true,
  },
  ranks: [
    { id: 'mam', icon: '🌱', label: 'Mầm Non', min: 0 },
    { id: 'cham', icon: '🌼', label: 'Bé Chăm Ngoan', min: 100 },
    { id: 'sieng', icon: '🌟', label: 'Bé Siêng Năng', min: 300 },
    { id: 'gioi', icon: '🏅', label: 'Bé Giỏi Giang', min: 700 },
    { id: 'xuatsac', icon: '👑', label: 'Bé Xuất Sắc', min: 1500 },
  ],
};

export const THEME_PRESETS = [
  { id: 'sky_pastel', name: 'Bầu Trời Cổ Tích', swatch: 'linear-gradient(135deg, #38BDF8, #8CE9A9)' },
  { id: 'co_trang_rose', name: 'Hồng Đào Cô Trang', swatch: 'linear-gradient(135deg, #FF7EB6, #FFD1DC)' },
  { id: 'montessori_mint', name: 'Xanh Lá Montessori', swatch: 'linear-gradient(135deg, #25C27A, #A7F3D0)' },
  { id: 'sunshine_honey', name: 'Vàng Nắng Mật Ong', swatch: 'linear-gradient(135deg, #FFB800, #FFE082)' },
  { id: 'lavender_dream', name: 'Tím Mơ Mộng', swatch: 'linear-gradient(135deg, #8B68F6, #D8B4FE)' },
];

class SiteConfigStore {
  constructor() {
    this.data =
      typeof structuredClone === 'function'
        ? structuredClone(DEFAULT_PUBLIC_CONFIG)
        : JSON.parse(JSON.stringify(DEFAULT_PUBLIC_CONFIG));
  }

  async load() {
    try {
      const res = await api.getSiteConfig();
      if (res && typeof res === 'object') {
        this.setConfig(res);
      }
    } catch {}
    return this.data;
  }

  setConfig(next) {
    if (!next || typeof next !== 'object') return;
    this.data = {
      ...DEFAULT_PUBLIC_CONFIG,
      ...next,
      trial: { ...DEFAULT_PUBLIC_CONFIG.trial, ...(next.trial || {}) },
      bank: { ...DEFAULT_PUBLIC_CONFIG.bank, ...(next.bank || {}) },
      brand: { ...DEFAULT_PUBLIC_CONFIG.brand, ...(next.brand || {}) },
      certificate: { ...DEFAULT_PUBLIC_CONFIG.certificate, ...(next.certificate || {}) },
      points: { ...DEFAULT_PUBLIC_CONFIG.points, ...(next.points || {}) },
    };
    this.applyTheme();
  }

  get brand() {
    return this.data.brand || DEFAULT_PUBLIC_CONFIG.brand;
  }
  get trial() {
    return this.data.trial || DEFAULT_PUBLIC_CONFIG.trial;
  }
  get bank() {
    return this.data.bank || DEFAULT_PUBLIC_CONFIG.bank;
  }
  get plans() {
    return this.data.plans || DEFAULT_PUBLIC_CONFIG.plans;
  }
  get certificate() {
    return this.data.certificate || DEFAULT_PUBLIC_CONFIG.certificate;
  }
  get points() {
    return this.data.points || DEFAULT_PUBLIC_CONFIG.points;
  }

  applyTheme() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const br = this.brand;
    document.documentElement.dataset.theme = br.theme_preset || 'sky_pastel';
    if (document.body) {
      const op = Math.max(0, Math.min(85, Number(br.bg_overlay_opacity ?? 20))) / 100;
      document.body.style.setProperty('--custom-bg-overlay', op.toFixed(2));
      document.body.style.setProperty('--custom-bg-fit', br.bg_fit === 'contain' ? 'contain' : 'cover');
      document.body.classList.toggle('hide-sky-anim', br.show_sky_animation === false);
    }
    if (br.site_title && br.hero_title) {
      document.title = `${br.site_title} — ${br.hero_title}`;
    }
  }
}

export const siteConfig = new SiteConfigStore();

class SiteMediaStore {
  constructor() {
    this.map = {};
    this._dataUriCache = new Map();
    this._currentUser = null;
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
    this.applyBackground(this._currentUser);
  }

  get(slot) {
    return this.map[slot] || null;
  }

  getCoverHero1() {
    return this.map.cover_hero_1 || '/images/co-trang-portrait.jpg';
  }

  getCoverHero2() {
    return this.map.cover_hero_2 || '/images/co-trang-classroom.jpg';
  }

  getTeacherAvatar() {
    return this.map.teacher_avatar || '/images/co-trang-portrait.jpg';
  }

  getCoverBg() {
    return this.map.cover_bg || null;
  }

  getWorldCardImage(topicId) {
    return this.map[`world_card:${topicId}`] || null;
  }

  applyGlobalBackground() {
    this.applyBackground(this._currentUser);
  }

  applyBackground(user = null) {
    this._currentUser = user || null;
    if (typeof document === 'undefined' || !document.body) return;
    // Priority: 1. Per-account custom background (user_bg:<uid>) -> 2. Global site_bg -> 3. Animated kids sky
    const userBg = user?.user_bg_url || '';
    const globalBg = this.map.site_bg || '';
    const chosenBg = userBg || globalBg;
    if (chosenBg) {
      document.body.style.setProperty('--custom-site-bg', `url("${chosenBg}")`);
      document.body.classList.add('has-custom-bg');
    } else {
      document.body.style.removeProperty('--custom-site-bg');
      document.body.classList.remove('has-custom-bg');
    }
    siteConfig.applyTheme();
  }

  async urlToDataUri(url, strict = false) {
    if (!url) return null;
    if (this._dataUriCache.has(url)) return this._dataUriCache.get(url);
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
      this._dataUriCache.set(url, dataUri);
      return dataUri;
    } catch {
      if (strict) throw new Error('Không tải được ảnh tùy chỉnh để xuất PNG. Vui lòng thử lại.');
      return null;
    }
  }

  async getCertBgDataUri(strict = false) {
    return this.urlToDataUri(this.map.cert_bg, strict);
  }

  async getChildPhotoDataUri(child) {
    if (!child?.avatar_url) return null;
    return this.urlToDataUri(child.avatar_url, false);
  }
}

export const siteMedia = new SiteMediaStore();

/**
 * Resize and compress any selected image file (Mac / Windows / iPad / iPhone)
 * cleanly into a lightweight PNG/JPEG blob <= 1.2 MB before uploading.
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
