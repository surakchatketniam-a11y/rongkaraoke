// คำสั่งจากรีโมทไปจอหลัก รูปแบบตรงกับ rooms/$room/commands ใน database.rules.json
import {
  child, db, onChildAdded, push, ref, remove, serverNow, serverTimestamp, set, update,
} from './firebase.js';

const MAX_AGE = 10_000;

const build = (uid, type, value) => ({
  type, by: uid, at: serverTimestamp(), ...(value === undefined ? {} : { value }),
});

export function sendCommand(room, uid, type, value) {
  return set(push(ref(db, `rooms/${room}/commands`)), build(uid, type, value));
}

/** จองแล้วสั่งเล่นเลยในการเขียนครั้งเดียว */
export function bookAndPlay(room, uid, { id, item }) {
  const command = push(ref(db, `rooms/${room}/commands`)).key;
  return update(ref(db, `rooms/${room}`), {
    [`queue/${id}`]: item,
    [`commands/${command}`]: build(uid, 'playNow', id),
  });
}

/** จอหลักรับคำสั่ง ลบทิ้งทันที และทำเฉพาะคำสั่งที่ไม่เก่าเกิน 10 วินาที คืนฟังก์ชันหยุดรับ */
export function listenCommands(room, playback) {
  return onChildAdded(ref(db, `rooms/${room}/commands`), (snap) => {
    const { type, value, at } = snap.val();
    remove(child(snap.ref.parent, snap.key)).catch((error) => console.warn('ลบคำสั่งไม่สำเร็จ', error));
    if (serverNow() - at <= MAX_AGE) run(playback, type, value);
  });
}

function run(playback, type, value) {
  switch (type) {
    case 'play': return playback.play();
    case 'pause': return playback.pause();
    case 'stop': return playback.stop();
    case 'replay': return playback.replay();
    // ข้ามเฉพาะเพลงที่ผู้กดเห็นอยู่ กดพร้อมกันสองคนจึงข้ามเพลงเดียว
    case 'skip': return playback.current?.id === value && playback.advance('skipped');
    case 'playNow': return playback.playNow(value);
    case 'seek': return playback.seek(value);
    case 'volume': playback.setVolume(value); return playback.saveVolume();
    default: return undefined;
  }
}
