// มือถือที่ได้สิทธิ์เหมือนเจ้าของห้อง ด้วยรหัสลับจาก QR ที่ใช้ได้ครั้งเดียว ต้องตรงกับ hostKeys ใน database.rules.json
import { db, isDenied, onValue, ref, serverTimestamp, update } from './firebase.js';

/** อายุ QR ค่านี้ต้องตรงกับ 300000 ใน database.rules.json */
export const KEY_LASTS = 5 * 60_000;

/** สร้างรหัสใหม่ เจ้าของห้องเท่านั้นที่ทำได้ */
export async function createKey(room) {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_');
  await update(ref(db, `hostKeys/${room}`), { [key]: serverTimestamp() });
  return key;
}

export const dropKey = (room, key) => update(ref(db, `hostKeys/${room}`), { [key]: null });

/** ใช้รหัสแลกสิทธิ์ให้เครื่องนี้ คืน false ถ้ารหัสใช้ไปแล้วหรือหมดอายุ */
export async function claimKey(room, uid, key) {
  try {
    await update(ref(db), { [`rooms/${room}/managers/${uid}`]: key, [`hostKeys/${room}/${key}`]: null });
    return true;
  } catch (error) {
    if (isDenied(error)) return false;
    throw error;
  }
}

/** เรียก onChange(uids) ทุกครั้งที่รายชื่อมือถือเปลี่ยน */
export const watchManagers = (room, onChange) =>
  onValue(ref(db, `rooms/${room}/managers`), (snap) => onChange(Object.keys(snap.val() ?? {})), () => {});

export const removeManagers = (room, uids) =>
  update(ref(db, `rooms/${room}/managers`), Object.fromEntries(uids.map((uid) => [uid, null])));
