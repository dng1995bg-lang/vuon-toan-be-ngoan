/**
 * Cô Trang — Warm Vietnamese Kindergarten Teacher Dialogue & Voice Scripts.
 * Every spoken line uses natural commas & ellipses for unhurried, gentle prosody
 * and avoids emojis/symbols in TTS strings.
 */

export const TEACHER_NAME = 'Cô Trang';
export const TEACHER_SIGNATURE = 'Cô Trang • Cô Trang Kids';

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
    (name) => `Chào ${name} yêu của cô nhé. Cô Trang đây... Hôm nay, mình cùng đến Cô Trang Kids, để khám phá các siêu nhân, và chơi thật nhiều trò chơi vui nha!`,
    (name) => `Cô Trang chào ${name} ngoan nè. Ở Cô Trang Kids, có siêu nhân, có bạn Thỏ Mây Bông, và có nhiều trò chơi đang đợi con đó. Mình cùng bắt đầu nhé!`,
    (name) => `Ôi, ${name} của cô đến rồi này. Mình chơi với nhau một chút nha, từ từ thôi, không vội đâu con.`,
    (name) => `Xin chào ${name} đáng yêu. Cô Trang rất vui khi gặp con... Hôm nay, mình cùng khám phá siêu nhân, và các trò chơi vui ở Cô Trang Kids nhé!`,
    (name) => `Chào buổi học vui nè, ${name} ơi. Con ngồi thật thoải mái, hít một hơi thật nhẹ... rồi mình cùng vào thế giới trò chơi của Cô Trang Kids nha!`,
  ],
  calibrateStart: 'Cô Trang đang nhìn thấy con rồi nè. Con ngồi thẳng đầu một xíu thôi, để cô căn giữa cho con nhé!',
  calibrateDone: 'Giỏi quá, cô căn xong rồi nè! Bây giờ, con nghiêng đầu sang trái, hoặc sang phải, để chọn đáp án nha!',
  cameraFallback: 'Không sao đâu con nhé. Con vẫn có thể nghiêng nhẹ người sang trái, hay sang phải, hoặc nhờ bố mẹ bấm phím mũi tên giúp con nha.',
  noFaceReminder: 'Bé yêu ơi, con ngồi dịch vào giữa màn hình một xíu nhé, để cô Trang nhìn thấy khuôn mặt xinh của con nha!',
  holdSteady: (side) => (side === 'left' ? 'Giữ nghiêng bên trái một xíu nhé...' : 'Giữ nghiêng bên phải một xíu nhé...'),
  centerReturn: 'Đúng rồi nè! Bây giờ con thẳng đầu lại, mình cùng xem câu tiếp theo nha.',
  praise: [
    'Ôi, giỏi quá! Cả lớp vỗ tay thật to khen con nhé!',
    'Đúng rồi bé ơi! Nghe tiếng vỗ tay vang lên không nè, mọi người khen con đó!',
    'Tuyệt vời quá! Con của cô thông minh lắm đó, hoan hô con!',
    'Hoan hô bé yêu! Con trả lời đúng rồi nè, cô Trang vui lắm!',
    'Con làm giỏi lắm! Cô Trang thương con thật nhiều, mình vỗ tay nào!',
    'Chính xác luôn! Cô thấy con suy nghĩ thật kỹ, cô vui lắm!',
    'Ôi, con của cô giỏi ghê! Cô tặng con một bông hoa bé ngoan nhé!',
    'Đúng rồi con ơi! Cô Trang tự hào về con lắm, hoan hô!',
    'Siêu quá, siêu nhân nhí của cô! Con làm đúng rồi, cả lớp reo lên nè!',
    'Giỏi lắm, giỏi lắm! Con cố gắng thật nhiều, cô khen con từ trái tim nhé!',
  ],
  gentleRetry: [
    'Không sao đâu con yêu. Mình nhìn kỹ lại một xíu, rồi thử bên kia nhé.',
    'Gần đúng rồi bé ơi. Con nghe cô gợi ý, rồi mình chọn lại nha.',
    'Chưa phải bên này đâu con ạ. Không sao hết, mình thử bên còn lại xem nào.',
    'Ồ, mình thử lại một lần nữa nhé. Cô tin là con làm được mà.',
    'Từ từ thôi con nhé, không vội đâu. Mình cùng đếm lại thật chậm nha.',
    'Không sao đâu bé ngoan. Ai cũng có lúc thử lại mà. Mình thử lần nữa nào.',
    'Con cứ thong thả nhé... Cô Trang ở đây với con. Mình cùng nhìn lại thật kỹ nha.',
    'Không sao, không sao đâu con. Thử lại cũng vui mà, cô đợi con nhé.',
  ],
  modelAnswer: (sideLabel) =>
    `Để cô Trang chỉ cho con nhé. Đáp án đúng ở ${sideLabel} đó con. Lần sau, con sẽ làm thật giỏi nha!`,
  idleFirst: 'Bé yêu ơi, cô Trang vẫn đang đợi con nè. Con nghiêng đầu sang trái, hoặc sang phải, để chọn nhé!',
  idleSecond: 'Mình cùng nghe cô gợi ý một xíu, để tìm đáp án thật dễ dàng nha con!',
  victory: (name, flowers) =>
    flowers >= 3
      ? `Hoan hô ${name}! Con hoàn thành giỏi quá! Cô Trang thưởng cho con Phiếu Bé Ngoan, với ba bông hoa hồng thật rực rỡ nhé!`
      : `Hoan hô ${name} chăm chỉ của cô! Cô Trang tặng con Phiếu Bé Ngoan thật đẹp nè! Con học ngoan lắm đó!`,
  voiceTestSample:
    'Xin chào bố mẹ và bé yêu. Cô là cô Trang, giáo viên mầm non của Cô Trang Kids... Hãy để bé phát triển toàn diện nhất. Mình cùng khám phá siêu nhân, và chơi thật nhiều trò chơi vui nhé!',
};

export function pickCoachLine(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const TENS_WORDS = ['', 'mười', 'hai mươi', 'ba mươi', 'bốn mươi', 'năm mươi'];

/** Minutes 1..59 read naturally for clock times (e.g. 15 -> "mười lăm"). */
function minutesToWordVN(m) {
  if (m <= 12) return VN_NUMBERS[m];
  const t = Math.floor(m / 10);
  const u = m % 10;
  if (u === 0) return TENS_WORDS[t];
  const unit = u === 5 ? 'lăm' : u === 1 && t > 1 ? 'mốt' : VN_NUMBERS[u];
  return `${TENS_WORDS[t]} ${unit}`;
}

function digitsToWordsVN(str) {
  return str.replace(/\d/g, (d) => ` ${VN_NUMBERS[Number(d)]} `);
}

function spellSmallNumbers(text) {
  return text
    // Clock times: 7:00 -> "bảy giờ đúng", 7:30 -> "bảy giờ rưỡi", 7:15 -> "bảy giờ mười lăm"
    .replace(/(?<![\d:.,])(\d{1,2}):([0-5]\d)(?![\d:])/g, (match, h, m) => {
      const hour = Number(h);
      if (hour > 12) return match;
      const minute = Number(m);
      const hw = VN_NUMBERS[hour];
      if (minute === 0) return ` ${hw} giờ đúng `;
      if (minute === 30) return ` ${hw} giờ rưỡi `;
      return ` ${hw} giờ ${minutesToWordVN(minute)} `;
    })
    // Decimals: 3.5 / 3,5 -> "ba phẩy năm"
    .replace(/(?<![\d.,])(\d{1,2})[.,](\d+)(?![\d])/g, (match, i, f) => {
      if (Number(i) > 12) return match;
      return ` ${VN_NUMBERS[Number(i)]} phẩy ${digitsToWordsVN(f).trim()} `;
    })
    // Standalone integers 0..12 (not glued to letters or longer numbers)
    .replace(/(?<![\p{L}\d.,:])(\d{1,2})(?![\p{L}\d]|[.,:]\d)/gu, (match, n) => {
      const num = Number(n);
      return num <= 12 ? ` ${VN_NUMBERS[num]} ` : match;
    });
}

export function cleanForSpeech(text) {
  const stripped = String(text ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[←→⬅➡✓✅❌⭐🌟🌸🏅🎁💡🔊🔇🎵🔕🔥⚡🚀🎮🗺]/gu, '')
    .replace(/×/g, ' nhân ')
    .replace(/÷/g, ' chia ')
    // Range "2–5" (en dash glued between digits) -> "đến"; spaced or minus sign "5 − 2" -> "trừ"
    .replace(/(\d)[–-](?=\d)/g, '$1 đến ')
    .replace(/[−–]/g, ' trừ ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\+/g, ' cộng ')
    .replace(/=/g, ' bằng ');
  return spellSmallNumbers(stripped)
    .replace(/\s+([,.!?…])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
