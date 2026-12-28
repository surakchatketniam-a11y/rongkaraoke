import { db, get, isDenied, ref, serverTimestamp, set } from './firebase.js';
import { makeRoomCode } from './room-code.js';

/** สร้างห้องใหม่และคืนรหัส ถ้ารหัสซ้ำจะสุ่มใหม่ */
export async function createRoom(uid) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeRoomCode();
    try {
      await set(ref(db, `rooms/${code}/meta`), {
        hostUid: uid, locked: false, createdAt: serverTimestamp(),
      });
      return code;
    } catch (error) {
      if (!isDenied(error)) throw error;
    }
  }
  throw new Error('สร้างห้องไม่สำเร็จ');
}

/** ข้อมูลห้อง หรือ null ถ้าไม่มีห้องนี้ */
export async function getRoom(code) {
  return (await get(ref(db, `rooms/${code}/meta`))).val();
}
