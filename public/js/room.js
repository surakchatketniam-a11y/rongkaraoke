import {
  db, get, isDenied, onValue, ref, serverNow, serverTimestamp, set, update,
} from './firebase.js';
import { DAY, ROOM_DELETED_AFTER, ROOM_OPEN_FOR } from './limits.js';
import { makeRoomCode } from './room-code.js';

// ข้อมูลจาก YouTube เก็บได้ 30 วัน ที่เก่ากว่านี้ใช้ npm run clean
const LOOK_BACK = 30;
const dayOf = (time) => Math.floor(time / DAY);

/** สร้างห้องใหม่แบบล็อกไว้และคืนรหัส ถ้ารหัสซ้ำจะสุ่มใหม่ */
export async function createRoom(uid) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeRoomCode();
    const day = dayOf(serverNow());
    try {
      await update(ref(db), {
        [`rooms/${code}/meta`]: { hostUid: uid, locked: true, createdAt: serverTimestamp() },
        [`created/${day}/day`]: day,
        [`created/${day}/rooms/${code}`]: true,
      });
      return code;
    } catch (error) {
      if (!isDenied(error)) throw error;
    }
  }
  throw new Error('สร้างห้องไม่สำเร็จ');
}

/** ข้อมูลห้อง หรือ null ถ้าไม่มีห้องนี้หรือหมดอายุแล้ว */
export async function getRoom(code) {
  try {
    const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
    return meta && serverNow() - meta.createdAt < ROOM_OPEN_FOR ? meta : null;
  } catch (error) {
    if (isDenied(error)) return null;
    throw error;
  }
}

/** เรียก onGone เมื่อห้องถูกลบหรือหมดอายุ คืนฟังก์ชันหยุดติดตาม */
export function watchRoom(code, meta, onGone) {
  const timer = setTimeout(onGone, meta.createdAt + ROOM_DELETED_AFTER - serverNow());
  const stop = onValue(ref(db, `rooms/${code}/meta`), (snap) => { if (!snap.exists()) onGone(); }, onGone);
  return () => { clearTimeout(timer); stop(); };
}

const lockRef = (code) => ref(db, `rooms/${code}/meta/locked`);

/** ห้องล็อก: เฉพาะเจ้าของห้อง จอหลัก และมือถือใน managers.js ที่ข้ามเพลง ย้ายคิว หรือลบเพลงของคนอื่นได้ */
export const setLock = (code, locked) => set(lockRef(code), locked);
export const watchLock = (code, onChange) => onValue(lockRef(code), (snap) => onChange(snap.val() === true), () => {});

const remove = (code, day) => update(ref(db), {
  [`rooms/${code}`]: null, [`hostKeys/${code}`]: null, [`created/${day}/rooms/${code}`]: null,
});

export const deleteRoom = (code, meta) => remove(code, dayOf(meta.createdAt));

/** ลบห้องที่หมดอายุของทุกคน เพราะเว็บนี้ไม่มีงานตามเวลาฝั่งเซิร์ฟเวอร์ */
export async function deleteExpiredRooms() {
  // ห้องสุดท้ายของวันนั้นหมดอายุแล้วจึงอ่านรายชื่อได้
  const newest = dayOf(serverNow() - ROOM_DELETED_AFTER) - 1;
  const days = Array.from({ length: LOOK_BACK }, (_, i) => newest - i);
  await Promise.all(days.map(async (day) => {
    const list = (await get(ref(db, `created/${day}`))).val();
    if (!list) return;
    await Promise.all(Object.keys(list.rooms ?? {}).map((code) => remove(code, day)));
    await update(ref(db), { [`created/${day}/day`]: null });
  }));
}
