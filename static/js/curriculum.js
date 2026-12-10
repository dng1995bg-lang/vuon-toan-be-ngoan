/**
 * Master Curriculum Definition — Vườn Toán Bé Ngoan cùng Cô Trang (4–5 tuổi)
 * 6 Chủ đề × 5 Trò chơi tương tác nghiêng đầu 2 đáp án = 30 Trò chơi chuẩn mầm non!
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
    subtitle: 'Đếm 1–10, nhận biết chữ số, so sánh nhiều–ít và thêm 1 – bớt 1',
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
        shortDesc: 'Đếm số quả trong vườn cùng Cô Trang rồi nghiêng đầu chọn chữ số đúng (1–10).',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'apple',
        bg: '#FFEBEB',
      },
      {
        id: 'num-fill-jar',
        topicId: 'numbers',
        title: 'Giỏ Kẹo Đúng Số',
        shortDesc: 'Nhìn chữ số trên bảng rồi nghiêng đầu chọn giỏ có đúng số lượng kẹo quả.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'strawberry',
        bg: '#FFF4DE',
      },
      {
        id: 'num-compare',
        topicId: 'numbers',
        title: 'Giỏ Nào Nhiều Hơn – Ít Hơn?',
        shortDesc: 'So sánh 2 giỏ bên trái và bên phải xem giỏ nào nhiều hơn hay ít hơn.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'orange',
        bg: '#E8F7FF',
      },
      {
        id: 'num-find-group',
        topicId: 'numbers',
        title: 'Chữ Số Nào Khớp Hình?',
        shortDesc: 'Quan sát đàn bướm, ngôi sao và chọn đúng con số tương ứng 1–10.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'butterfly',
        bg: '#F2EEFF',
      },
      {
        id: 'num-more-less-one',
        topicId: 'numbers',
        title: 'Thêm Một – Bớt Một',
        shortDesc: 'Nếu thêm 1 hoặc bớt 1 quả thì còn mấy? Luyện tư duy số liền trước – liền sau.',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'balloon',
        bg: '#FFF0F7',
      },
    ],
  },
  {
    id: 'split_merge',
    title: 'Tách & Gộp (Phạm vi 5)',
    shortTitle: 'Tách & Gộp ≤ 5',
    subtitle: 'Tách nhóm 2–5 thành 2 phần, gộp số, bàn tay tròn 5 và hộp quà bí mật',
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
        title: 'Chia Bánh Cho Thỏ & Mèo',
        shortDesc: 'Nghiêng đầu chọn cách tách bánh ra 2 đĩa sao cho gộp lại đúng tổng số.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'cupcake',
        bg: '#FFF1E0',
      },
      {
        id: 'sm-magic-merge',
        topicId: 'split_merge',
        title: 'Cỗ Máy Gộp Số Diệu Kỳ',
        shortDesc: 'Gộp 2 giỏ nhỏ lại thành tất cả mấy món? Chọn đáp án Trái hay Phải.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'candy',
        bg: '#FFEBF4',
      },
      {
        id: 'sm-number-house',
        topicId: 'split_merge',
        title: 'Ngôi Nhà Số Bí Ẩn',
        shortDesc: 'Nhìn mái nhà số 3, 4, 5 và chọn ô cửa sổ còn thiếu giúp bạn Thỏ.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'star_gold',
        bg: '#FFF9DB',
      },
      {
        id: 'sm-five-fingers',
        topicId: 'split_merge',
        title: 'Bàn Tay Tròn Năm',
        shortDesc: 'Đếm số ngón tay giơ lên rồi chọn thêm bàn tay bên nào để tròn 5 ngón.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'sun',
        bg: '#E8F9EE',
      },
      {
        id: 'sm-hidden-box',
        topicId: 'split_merge',
        title: 'Hộp Quà Bí Mật',
        shortDesc: 'Có tổng số kẹo biết trước, mấy viên đang trốn trong hộp quà xinh nhỉ?',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'crown',
        bg: '#F3EEFF',
      },
    ],
  },
  {
    id: 'thinking',
    title: 'Toán Tư Duy & Logic',
    shortTitle: 'Toán Tư Duy',
    subtitle: 'Tìm bạn khác biệt, phân loại giỏ, suy luận 2 dấu hiệu, ghép bóng & cặp đôi ăn ý',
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
        title: 'Ai Khác Biệt Nhỉ?',
        shortDesc: 'Quan sát nhóm mẫu rồi nghiêng đầu chọn bạn KHÔNG cùng nhóm.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'owl',
        bg: '#EFEAFF',
      },
      {
        id: 'think-sort-baskets',
        topicId: 'thinking',
        title: 'Chọn Đúng Giỏ Phân Loại',
        shortDesc: 'Đưa hình vẽ về đúng giỏ bên Trái hay bên Phải theo màu sắc, hình dạng hoặc loại.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'butterfly',
        bg: '#E8F7FF',
      },
      {
        id: 'think-clue-detective',
        topicId: 'thinking',
        title: 'Thám Tử 2 Dấu Hiệu',
        shortDesc: 'Nghe Cô Trang đọc 2 manh mối (vừa đúng hình vừa đúng màu) rồi chọn bên đúng.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'diamond',
        bg: '#FFF3E0',
      },
      {
        id: 'think-shadow-match',
        topicId: 'thinking',
        title: 'Ghép Bóng Hình Bí Ẩn',
        shortDesc: 'Quan sát đường viền hình mẫu và chọn chiếc bóng đen giống hệt.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'cat',
        bg: '#FFF0F6',
      },
      {
        id: 'think-logic-pair',
        topicId: 'thinking',
        title: 'Cặp Đôi Ăn Ý',
        shortDesc: 'Tìm bạn đồng hành phù hợp nhất với hình mẫu (ong–hoa, cá–biển, thỏ–cà rốt...).',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'unicorn',
        bg: '#EBFBF2',
      },
    ],
  },
  {
    id: 'measurement',
    title: 'Kích Thước & Đo Lường',
    shortTitle: 'Kích Thước',
    subtitle: 'Cao–thấp, dài–ngắn, to–nhỏ, xếp thứ tự, nặng–nhẹ, đầy–vơi & đo khối vuông',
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
        title: 'So Sánh Cao – Dài – To',
        shortDesc: 'Quan sát 2 bạn hươu, cây thông, bút chì hay quả bóng và nghiêng đầu chọn đúng.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'giraffe_mini',
        bg: '#E6FBF0',
      },
      {
        id: 'meas-order',
        topicId: 'measurement',
        title: 'Hàng Nào Xếp Đúng Thứ Tự?',
        shortDesc: 'So sánh 2 hàng đồ vật xem hàng bên Trái hay bên Phải xếp đúng từ nhỏ đến lớn.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'castle',
        bg: '#FFF8DF',
      },
      {
        id: 'meas-blocks',
        topicId: 'measurement',
        title: 'Đo Bằng Khối Vuông',
        shortDesc: 'Đếm số khối vuông khít dưới bút chì rồi nghiêng đầu chọn đáp án chính xác.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'rocket',
        bg: '#E7F4FF',
      },
      {
        id: 'meas-heavy-light',
        topicId: 'measurement',
        title: 'Nặng Hơn Hay Nhẹ Hơn?',
        shortDesc: 'Quan sát chiếc bập bênh nghiêng xuống để biết bạn nào nặng hơn – nhẹ hơn.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'bear',
        bg: '#FFF2E6',
      },
      {
        id: 'meas-full-empty',
        topicId: 'measurement',
        title: 'Cốc Nào Đầy Hơn – Vơi Hơn?',
        shortDesc: 'So sánh mực nước trong 2 chiếc cốc để nhận biết đầy hơn và vơi hơn.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'fish',
        bg: '#E4F7FF',
      },
    ],
  },
  {
    id: 'time_daily',
    title: 'Thời Gian & Sinh Hoạt',
    shortTitle: 'Thời Gian',
    subtitle: 'Sáng–Trưa–Chiều–Tối, trước–sau, đồng hồ giờ đúng, ngày–đêm & lịch tuần – bốn mùa',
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
        shortDesc: 'Nghe Cô Trang kể hoạt động rồi nghiêng đầu chọn đúng buổi Sáng, Trưa, Chiều hay Tối.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'sun',
        bg: '#E8F5FF',
      },
      {
        id: 'time-sequence',
        topicId: 'time_daily',
        title: 'Việc Nào Xảy Ra Trước – Sau?',
        shortDesc: 'So sánh 2 bức tranh xem chuyện nào diễn ra trước (gieo hạt→hoa nở, trứng→gà con...).',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'rainbow',
        bg: '#F3EEFF',
      },
      {
        id: 'time-clock-week',
        topicId: 'time_daily',
        title: 'Đồng Hồ Giờ Đúng Của Bé',
        shortDesc: 'Nhìn kim ngắn màu đỏ trên đồng hồ và chọn mấy giờ đúng nhé.',
        difficulty: 'Vừa • 5 tuổi',
        art: 'clock_mini',
        bg: '#FFF4E0',
      },
      {
        id: 'time-day-night',
        topicId: 'time_daily',
        title: 'Ngày Nắng Hay Đêm Trăng?',
        shortDesc: 'Phân biệt hoạt động & bầu trời Ban Ngày với Ban Đêm thật nhanh.',
        difficulty: 'Dễ • 4 tuổi',
        art: 'bee',
        bg: '#FFF9D8',
      },
      {
        id: 'time-week-seasons',
        topicId: 'time_daily',
        title: 'Lịch Tuần & Bốn Mùa',
        shortDesc: 'Ôn Hôm qua – Hôm nay – Ngày mai và khám phá Xuân, Hạ, Thu, Đông.',
        difficulty: 'Thử thách • 5 tuổi',
        art: 'rose',
        bg: '#FFEBF3',
      },
    ],
  },
  {
    id: 'patterns',
    title: 'Quy Luật & Ma Trận',
    shortTitle: 'Quy Luật & Ma Trận',
    subtitle: 'Quy luật ABAB, AABB, ABC, Ma trận 2×2, Ma trận 3×3 & Sudoku hình ảnh',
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
        title: 'Đoàn Tàu Quy Luật ABAB',
        shortDesc: 'Quan sát toa tàu lặp xen kẽ ABAB và nghiêng đầu chọn toa dấu hỏi còn thiếu.',
        difficulty: 'Dễ • 4–5 tuổi',
        art: 'train',
        bg: '#FFEBF4',
      },
      {
        id: 'pat-color-chain',
        topicId: 'patterns',
        title: 'Chuỗi Quy Luật AABB & ABC',
        shortDesc: 'Khám phá quy luật lặp 2–2 và lặp 3 hình liên tiếp thật vui mắt.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'balloon',
        bg: '#FFF5E0',
      },
      {
        id: 'pat-matrix-2x2',
        topicId: 'patterns',
        title: 'Ma Trận 2×2 Kỳ Diệu',
        shortDesc: 'Gióng hàng ngang (hình dạng) và cột dọc (màu sắc) để chọn ô dấu hỏi đúng.',
        difficulty: 'Vừa • 4–5 tuổi',
        art: 'diamond',
        bg: '#EDE9FF',
      },
      {
        id: 'pat-matrix-3x3',
        topicId: 'patterns',
        title: 'Ma Trận 3×3 Siêu Trí Tuệ',
        shortDesc: 'Hoàn thiện bảng ma trận 3×3 hình dạng × màu sắc như kỳ thi toán nhí.',
        difficulty: 'Siêu sao • 5 tuổi',
        art: 'trophy',
        bg: '#FFF4D8',
      },
      {
        id: 'pat-symmetry',
        topicId: 'patterns',
        title: 'Sudoku 3×3 & Gương Đối Xứng',
        shortDesc: 'Tìm hình còn thiếu trong bảng Sudoku 3×3 để mỗi hàng, mỗi cột đủ 3 bạn.',
        difficulty: 'Siêu sao • 5 tuổi',
        art: 'crown',
        bg: '#E8FAFF',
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
