// ไม่มี 0 O 1 I เพราะอ่านสับสน
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function makeRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => LETTERS[byte % LETTERS.length]).join('');
}

/** ปรับข้อความที่พิมพ์ให้เป็นรหัสห้อง คืน null ถ้าใช้ไม่ได้ */
export function parseRoomCode(text) {
  const code = text.replace(/[\s-]/g, '').toUpperCase();
  return CODE.test(code) ? code : null;
}

export const roomFromPath = (path) => parseRoomCode(path.split('/')[2] ?? '');
