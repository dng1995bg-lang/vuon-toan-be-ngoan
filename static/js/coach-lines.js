/**
 * Cô Trang — Warm Vietnamese Kindergarten Teacher Dialogue & Voice Scripts.
 * Every spoken line uses natural commas & ellipses for unhurried, gentle prosody
 * and avoids emojis/symbols in TTS strings.
 */

export const TEACHER_NAME = 'Cô Trang';
export const TEACHER_SIGNATURE = 'Cô Trang • Vườn Toán Bé Ngoan';

export const VN_NUMBERS = [
  'không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'mười một', 'mười hai',
];

export function numberToWordVN(n) {
  const idx = Number(n);
  if (Number.isInteger(idx) && idx >= 0 && idx < VN_NUMBERS.length) {
    return VN_NUMBERS[idx];
  }
  return String(n);
}

export const COACH_LINES = {
  greetings: [
    (name) => `Chào ${name} yêu của cô. Cô Trang đây. Hôm nay hai cô trò mình cùng chơi toán vui nhé!`,
    (name) => `Cô Trang chào ${name} ngoan nhé. Bé ngồi thật ngay ngắn, mình cùng nghiêng đầu chọn đáp án nha!`,
  ],
  calibrateStart: 'Cô Trang đang nhìn thấy bé rồi. Bé ngồi thẳng đầu một xíu để cô căn giữa nhé!',
  calibrateDone: 'Giỏi lắm, cô Trang căn xong rồi! Bây giờ bé chỉ cần nghiêng đầu sang trái hoặc sang phải để chọn đáp án nha!',
  cameraFallback: 'Không sao đâu con, bé vẫn có thể nghiêng nhẹ người sang trái hay sang phải, hoặc nhờ bố mẹ bấm phím mũi tên nhé.',
  noFaceReminder: 'Bé yêu ơi, con ngồi dịch vào giữa màn hình để cô Trang nhìn thấy khuôn mặt xinh nha!',
  holdSteady: (side) => (side === 'left' ? 'Giữ nghiêng bên trái một xíu nhé...' : 'Giữ nghiêng bên phải một xíu nhé...'),
  centerReturn: 'Đúng rồi! Bây giờ bé thẳng đầu lại để xem câu tiếp theo cùng cô Trang nha.',
  praise: [
    'Ôi giỏi quá! Cô Trang khen con yêu nhé!',
    'Đúng rồi bé ơi! Cô Trang vỗ tay khen bé thật to nè!',
    'Tuyệt vời quá! Con của cô Trang thông minh lắm!',
    'Xuất sắc luôn! Cô Trang tặng con một bông hoa bé ngoan nhé!',
    'Hoan hô bé yêu! Con trả lời chính xác rồi đó!',
  ],
  gentleRetry: [
    'Không sao đâu con yêu, mình nhìn kỹ lại một xíu rồi thử nghiêng sang bên kia nhé!',
    'Gần đúng rồi bé ơi! Con nghe cô Trang gợi ý rồi chọn lại nha.',
    'Chưa phải bên này rồi con ạ. Không sao đâu, mình thử bên còn lại xem nào!',
  ],
  modelAnswer: (sideLabel) =>
    `Để cô Trang chỉ cho con nhé. Đáp án đúng ở ${sideLabel} đấy. Lần sau con sẽ làm thật giỏi nha!`,
  idleFirst: 'Bé yêu ơi, cô Trang vẫn đang chờ con đó. Con nghiêng đầu sang trái hoặc sang phải để chọn nhé!',
  idleSecond: 'Mình nghe cô Trang gợi ý một xíu để tìm đáp án thật dễ nha con!',
  victory: (name, flowers) =>
    flowers >= 3
      ? `Hoan hô ${name}! Con hoàn thành xuất sắc quá! Cô Trang thưởng cho con Phiếu Bé Ngoan ba bông hoa hồng rực rỡ nhé!`
      : `Hoan hô ${name} chăm chỉ! Cô Trang tặng con Phiếu Bé Ngoan thật đẹp nè! Con học ngoan lắm!`,
  voiceTestSample:
    'Xin chào bố mẹ và bé yêu. Cô là cô Trang, giáo viên mầm non của Vườn Toán Bé Ngoan. Mình cùng nghiêng đầu sang trái, hoặc sang phải, để học toán thật vui nhé!',
};

export function pickCoachLine(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function cleanForSpeech(text) {
  return String(text ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/[←→⬅️➡️✓✅❌⭐🌟🌸🏅🎁💡🔊🔇🎵🔕🔥⚡🚀🎮🗺️👨‍👩‍👧👩‍🏫👶]/g, '')
    .replace(/×/g, ' nhân ')
    .replace(/\+/g, ' cộng ')
    .replace(/=/g, ' bằng ')
    .replace(/\s+/g, ' ')
    .trim();
}
