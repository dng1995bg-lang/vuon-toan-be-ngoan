/**
 * Master Curriculum Definition — Vườn Toán Bé Ngoan (4–5 tuổi)
 * 6 Chủ đề × 3 Trò chơi tương tác = 18 Trò chơi chuẩn mầm non.
 */

export const AVATARS = [
  { id: 'bear', name: 'Gấu Nâu', bg: '#FFE8C2' },
  { id: 'bunny', name: 'Thỏ Ngọc', bg: '#FFE4F0' },
  { id: 'cat', name: 'Mèo Cam', bg: '#FFF0D6' },
  { id: 'fox', name: 'Cáo Nhỏ', bg: '#FFE5D9' },
  { id: 'owl', name: 'Cú Mèo', bg: '#E9E5FF' },
  { id: 'frog', name: 'Ếch Xanh', bg: '#DCFCE7' },
  { id: 'duck', name: 'Vịt Vàng', bg: '#FEF9C3' },
  { id: 'bee', name: 'Ong Vàng', bg: '#FFF4C7' },
];

export const CERT_THEMES = {
  rose: {
    id: 'rose',
    name: 'Hoa Hồng Chăm Ngoan',
    border: '#FF5DA2',
    accent: '#E11D48',
    bg1: '#FFF5F8',
    bg2: '#FFE4EE',
    seal: '#FF4D8D',
    badgeEmoji: '🌹',
  },
  star: {
    id: 'star',
    name: 'Ngôi Sao Thông Minh',
    border: '#FFB800',
    accent: '#D97706',
    bg1: '#FFFDF0',
    bg2: '#FEF0BD',
    seal: '#F59E0B',
    badgeEmoji: '⭐',
  },
  crown: {
    id: 'crown',
    name: 'Vương Miện Toán Học',
    border: '#8B68F6',
    accent: '#6D28D9',
    bg1: '#FAF7FF',
    bg2: '#EDE9FE',
    seal: '#7C3AED',
    badgeEmoji: '👑',
  },
  garden: {
    id: 'garden',
    name: 'Khu Vườn Thần Tiên',
    border: '#25C27A',
    accent: '#059669',
    bg1: '#F2FFF8',
    bg2: '#D1FAE5',
    seal: '#10B981',
    badgeEmoji: '🌻',
  },
};

export const STICKERS = [
  { id: 'stk-apple', name: 'Táo Đỏ Chăm Chỉ', art: 'apple', color: '#FFE4E6' },
  { id: 'stk-bunny', name: 'Thỏ Ngọc Nhanh Nhẹn', art: 'bunny', color: '#FCE7F3' },
  { id: 'stk-star', name: 'Ngôi Sao Tỏa Sáng', art: 'star_gold', color: '#FEF9C3' },
  { id: 'stk-rose', name: 'Hoa Hồng Bé Ngoan', art: 'rose', color: '#FFE4EE' },
  { id: 'stk-bear', name: 'Gấu Nâu Mạnh Mẽ', art: 'bear', color: '#FFEDD5' },
  { id: 'stk-sun', name: 'Mặt Trời Bé Con', art: 'sun', color: '#FEF3C7' },
  { id: 'stk-butterfly', name: 'Bướm Xanh Bay Cao', art: 'butterfly', color: '#E0F2FE' },
  { id: 'stk-rainbow', name: 'Cầu Vồng Rực Rỡ', art: 'rainbow', color: '#F3E8FF' },
  { id: 'stk-cat', name: 'Mèo Cam Tinh Mắt', art: 'cat', color: '#FFEDD5' },
  { id: 'stk-cupcake', name: 'Bánh Ngọt Chia Sẻ', art: 'cupcake', color: '#FCE7F3' },
  { id: 'stk-rocket', name: 'Tên Lửa Khám Phá', art: 'rocket', color: '#DBEAFE' },
  { id: 'stk-owl', name: 'Cú Mèo Thông Thái', art: 'owl', color: '#EDE9FE' },
  { id: 'stk-fox', name: 'Cáo Nhỏ Lanh Lợi', art: 'fox', color: '#FFEDD5' },
  { id: 'stk-frog', name: 'Ếch Xanh Nhảy Xa', art: 'frog', color: '#DCFCE7' },
  { id: 'stk-crown', name: 'Vương Miện Nhí', art: 'crown', color: '#FEF3C7' },
  { id: 'stk-train', name: 'Đoàn Tàu Quy Luật', art: 'train', color: '#DBEAFE' },
  { id: 'stk-clock', name: 'Đồng Hồ Đúng Giờ', art: 'clock_mini', color: '#E0F2FE' },
  { id: 'stk-giraffe', name: 'Hươu Cao Cổ Dễ Thương', art: 'giraffe_mini', color: '#FEF3C7' },
  { id: 'stk-bee', name: 'Ong Vàng Chăm Học', art: 'bee', color: '#FEF9C3' },
  { id: 'stk-balloon', name: 'Bóng Bay Lễ Hội', art: 'balloon', color: '#FFE4E6' },
  { id: 'stk-trophy', name: 'Cúp Vàng Siêu Nhí', art: 'trophy', color: '#FEF08A' },
  { id: 'stk-unicorn', name: 'Kỳ Lân Mộng Mơ', art: 'unicorn', color: '#F3E8FF' },
  { id: 'stk-castle', name: 'Lâu Đài Toán Học', art: 'castle', color: '#E0E7FF' },
  { id: 'stk-diamond', name: 'Kim Cương Trí Tuệ', art: 'diamond', color: '#CFFAFE' },
];

export const TOPICS = [
  {
    id: 'numbers',
    title: 'Số & Lượng (Phạm vi 10)',
    shortTitle: 'Số & Lượng 1–10',
    subtitle: 'Đếm 1–10, tạo nhóm số lượng, so sánh nhiều hơn – ít hơn – bằng nhau',
    color: '#FF6B6B',
    softBg: '#FFF0F0',
    border: '#FFC4C4',
    icon: 'apple',
    certTheme: 'rose',
    mascot: 'bear',
    games: [
      {
        id: 'num-count-garden',
        topicId: 'numbers',
        title: 'Đếm Quả Vườn Xanh',
        shortDesc: 'Chạm từng quả để đếm thành tiếng 1–10 và chọn chữ số đúng.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'apple',
        bg: '#FFEBEB',
      },
      {
        id: 'num-fill-jar',
        topicId: 'numbers',
        title: 'Bỏ Kẹo Vào Giỏ',
        shortDesc: 'Tạo nhóm có số lượng đúng theo con số yêu cầu trên giỏ.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'strawberry',
        bg: '#FFF4DE',
      },
      {
        id: 'num-compare',
        topicId: 'numbers',
        title: 'Cân So Sánh Nhiều – Ít',
        shortDesc: 'So sánh hai giỏ đồ vật: nhiều hơn, ít hơn và thêm cho bằng nhau.',
        difficulty: 'Khá • 4–5 tuổi',
        art: 'orange',
        bg: '#E8F7FF',
      },
    ],
  },
  {
    id: 'split_merge',
    title: 'Tách & Gộp (Phạm vi 5)',
    shortTitle: 'Tách & Gộp ≤ 5',
    subtitle: 'Tách nhóm 2–5 thành 2 phần, gộp 2 nhóm và tìm phần còn thiếu',
    color: '#FF9F1C',
    softBg: '#FFF7E6',
    border: '#FFD89B',
    icon: 'cupcake',
    certTheme: 'star',
    mascot: 'bunny',
    games: [
      {
        id: 'sm-share-cakes',
        topicId: 'split_merge',
        title: 'Chia Bánh Cho Hai Bạn',
        shortDesc: 'Tách nhóm đồ vật trong phạm vi 5 ra 2 đĩa cho Thỏ và Mèo.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'cupcake',
        bg: '#FFF1E0',
      },
      {
        id: 'sm-magic-merge',
        topicId: 'split_merge',
        title: 'Cỗ Máy Gộp Số Diệu Kỳ',
        shortDesc: 'Gộp 2 giỏ nhỏ thành 1 giỏ lớn để thấy tổng số trong phạm vi 5.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'candy',
        bg: '#FFEBF4',
      },
      {
        id: 'sm-number-house',
        topicId: 'split_merge',
        title: 'Ngôi Nhà Số Bí Ẩn',
        shortDesc: 'Nhìn mái nhà số 3, 4, 5 và tìm ô cửa sổ còn thiếu.',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'star_gold',
        bg: '#FFF9DB',
      },
    ],
  },
  {
    id: 'thinking',
    title: 'Toán Tư Duy & Logic',
    shortTitle: 'Toán Tư Duy',
    subtitle: 'Tìm vật khác biệt, phân loại theo nhóm và suy luận nhiều thuộc tính',
    color: '#8B68F6',
    softBg: '#F4F0FF',
    border: '#D5C6FF',
    icon: 'owl',
    certTheme: 'crown',
    mascot: 'owl',
    games: [
      {
        id: 'think-odd-one',
        topicId: 'thinking',
        title: 'Tìm Bạn Khác Biệt',
        shortDesc: 'Quan sát 4 hình và tìm 1 hình không cùng nhóm với 3 hình còn lại.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'owl',
        bg: '#EFEAFF',
      },
      {
        id: 'think-sort-baskets',
        topicId: 'thinking',
        title: 'Phân Loại Về Đúng Giỏ',
        shortDesc: 'Xếp đồ vật về đúng giỏ theo màu sắc, hình dạng hoặc nhóm loại.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'butterfly',
        bg: '#E8F7FF',
      },
      {
        id: 'think-clue-detective',
        topicId: 'thinking',
        title: 'Thám Tử Suy Luận 2 Dấu Hiệu',
        shortDesc: 'Kết hợp 2 manh mối (ví dụ: hình tròn + màu đỏ, hoặc bóng hình) để tìm đáp án.',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'crown',
        bg: '#FFF3E0',
      },
    ],
  },
  {
    id: 'measurement',
    title: 'Kích Thước & Đo Lường',
    shortTitle: 'Kích Thước',
    subtitle: 'So sánh to–nhỏ, cao–thấp, dài–ngắn, xếp thứ tự và đo bằng khối vuông',
    color: '#25C27A',
    softBg: '#ECFCF3',
    border: '#A7EBC8',
    icon: 'giraffe_mini',
    certTheme: 'garden',
    mascot: 'frog',
    games: [
      {
        id: 'meas-compare',
        topicId: 'measurement',
        title: 'Thám Tử Kích Thước',
        shortDesc: 'So sánh to hơn – nhỏ hơn, cao hơn – thấp hơn, dài hơn – ngắn hơn.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'giraffe_mini',
        bg: '#E6FBF0',
      },
      {
        id: 'meas-order',
        topicId: 'measurement',
        title: 'Xếp Hàng Theo Thứ Tự',
        shortDesc: 'Sắp xếp 3–4 bạn cây, bóng, gấu từ thấp đến cao hoặc to đến nhỏ.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'sun',
        bg: '#FFF8DF',
      },
      {
        id: 'meas-blocks',
        topicId: 'measurement',
        title: 'Đo Bằng Khối Vuông',
        shortDesc: 'Đếm số khối vuông để đo chiều dài bút chì, sâu xanh và đoàn tàu.',
        difficulty: 'Thử thách • 4–5 tuổi',
        art: 'rocket',
        bg: '#E7F4FF',
      },
    ],
  },
  {
    id: 'time_daily',
    title: 'Thời Gian & Sinh Hoạt',
    shortTitle: 'Thời Gian',
    subtitle: 'Các buổi Sáng–Trưa–Chiều–Tối, trình tự trước–sau, đồng hồ giờ đúng & lịch tuần',
    color: '#2E9BFF',
    softBg: '#ECF6FF',
    border: '#B3DBFF',
    icon: 'clock_mini',
    certTheme: 'star',
    mascot: 'duck',
    games: [
      {
        id: 'time-day-parts',
        topicId: 'time_daily',
        title: 'Một Ngày Của Bé',
        shortDesc: 'Nhận biết buổi Sáng, Trưa, Chiều, Tối qua bầu trời và hoạt động quen thuộc.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'sun',
        bg: '#E8F5FF',
      },
      {
        id: 'time-sequence',
        topicId: 'time_daily',
        title: 'Câu Chuyện Trước – Sau',
        shortDesc: 'Sắp xếp 3 bức tranh theo đúng trình tự thời gian từ bước 1 đến bước 3.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'rainbow',
        bg: '#F3EEFF',
      },
      {
        id: 'time-clock-week',
        topicId: 'time_daily',
        title: 'Đồng Hồ & Lịch Tuần Vui',
        shortDesc: 'Xem đồng hồ giờ đúng (kim phút chỉ số 12) và ôn hôm qua – hôm nay – ngày mai.',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'clock_mini',
        bg: '#FFF4E0',
      },
    ],
  },
  {
    id: 'patterns',
    title: 'Quy Luật & Ma Trận',
    shortTitle: 'Quy Luật & Ma Trận',
    subtitle: 'Quy luật chuỗi ABAB, AABB, ABC và bảng ma trận logic 2×2, 3×3 trực quan',
    color: '#FF5DA2',
    softBg: '#FFF0F7',
    border: '#FFC0DC',
    icon: 'train',
    certTheme: 'crown',
    mascot: 'fox',
    games: [
      {
        id: 'pat-train',
        topicId: 'patterns',
        title: 'Đoàn Tàu Quy Luật',
        shortDesc: 'Tìm toa tàu còn thiếu theo quy luật lặp ABAB, AABB, ABC thật vui.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'train',
        bg: '#FFEBF4',
      },
      {
        id: 'pat-matrix-2x2',
        topicId: 'patterns',
        title: 'Ma Trận 2×2 Kỳ Diệu',
        shortDesc: 'Quan sát hàng ngang và cột dọc để ghép đúng hình vào ô dấu hỏi.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'diamond',
        bg: '#EDE9FF',
      },
      {
        id: 'pat-matrix-3x3',
        topicId: 'patterns',
        title: 'Ma Trận 3×3 Siêu Trí Tuệ',
        shortDesc: 'Hoàn thiện bảng 3×3 kết hợp màu sắc – hình dạng như đề toán tư duy quốc tế.',
        difficulty: 'Siêu sao • 5 tuổi',
        art: 'trophy',
        bg: '#FFF4D8',
      },
    ],
  },
];

export const ALL_GAMES = TOPICS.flatMap((t) => t.games);

export function getTopicById(topicId) {
  return TOPICS.find((t) => t.id === topicId) || TOPICS[0];
}

export function getGameById(gameId) {
  return ALL_GAMES.find((g) => g.id === gameId) || null;
}

export function getStickerById(stickerId) {
  return STICKERS.find((s) => s.id === stickerId) || STICKERS[0];
}

export function getAvatarById(avatarId) {
  return AVATARS.find((a) => a.id === avatarId) || AVATARS[0];
}

export function formatDateVN(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return isoStr.slice(0, 10);
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
