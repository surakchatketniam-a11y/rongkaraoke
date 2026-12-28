// ข้อมูลที่ต้องเขียนพร้อมกันเมื่อเปลี่ยนเพลง ต้องตรงกับ database.rules.json
import { serverTimestamp } from './firebase.js';

const pick = (source, fields) =>
  Object.fromEntries(fields.filter((key) => source[key] != null).map((key) => [key, source[key]]));

export const pickSong = (source) => pick(source, ['videoId', 'title', 'artist', 'singer', 'duration']);

/** ย้าย current ไปประวัติ เอา next ออกจากคิว และตั้งเป็นเพลงที่เล่น ทั้งสองเพลงเป็น null ได้ */
export function transition(current, next, { result, reason, volume }) {
  const changes = {};
  if (current) {
    changes[`history/${current.id}`] = {
      ...pick(current, ['videoId', 'title', 'singer']), result, endedAt: serverTimestamp(),
    };
    if (reason) changes[`history/${current.id}`].reason = reason;
  }
  if (next) changes[`queue/${next.id}`] = null;
  changes.player = {
    ...(next ? { itemId: next.id, ...pickSong(next) } : {}),
    state: next ? 'playing' : 'idle',
    position: 0,
    rate: 1,
    volume,
    reportedAt: serverTimestamp(),
  };
  return changes;
}
