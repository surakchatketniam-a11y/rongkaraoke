import { bookAndPlay, sendCommand } from '../commands.js';
import { db, onValue, ref, signIn } from '../firebase.js';
import { ROOM_DAYS } from '../limits.js';
import { claimKey, watchManagers } from '../managers.js';
import { Queue } from '../queue.js';
import { getRoom, watchRoom } from '../room.js';
import { roomFromPath } from '../room-code.js';
import { mountBooking } from './booking.js';
import { showApp, showNotice, showStartError, showStatus } from './notice.js';
import { mountQueueList } from './queue-list.js';
import { mountRemoteControls } from './remote-controls.js';
import { mountRoomLock } from './room-lock.js';
import { mountTabs } from './tabs.js';

const $ = (id) => document.getElementById(id);
const FAILED = 'ทำรายการไม่สำเร็จ ลองอีกครั้ง';
const SINGER_KEY = 'singer';

/** รหัสจาก QR เจ้าของห้อง เอาออกจากแถบที่อยู่ทันที ไม่ให้ติดไปกับลิงก์ที่แชร์ต่อ */
function takeKey() {
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  if (key) history.replaceState(null, '', location.pathname);
  return key;
}

async function start() {
  const key = takeKey();
  const room = roomFromPath(location.pathname);
  if (!room) return showNotice('รหัสห้องไม่ถูกต้อง', 'สแกน QR ที่จอหลักอีกครั้ง');

  const uid = await signIn();
  const meta = await getRoom(room);
  if (!meta) return showNotice(`ไม่พบห้อง ${room}`, `ห้องถูกลบหรือเปิดมาเกิน ${ROOM_DAYS} วัน สแกน QR ที่จอหลักอีกครั้ง`);

  $('room-code').textContent = room;
  document.title = `รีโมทห้อง ${room} · ร้องคาราโอเกะ`;
  mountTabs(document.querySelector('.tabs'));

  // จำชื่อผู้ร้องไว้ในมือถือเครื่องนี้
  $('singer').value = localStorage.getItem(SINGER_KEY) ?? '';
  $('singer').addEventListener('change', () => localStorage.setItem(SINGER_KEY, $('singer').value.trim()));

  const queue = new Queue(room, uid);
  let player = null;
  let screenUid = null;
  let locked = meta.locked;
  let isManager = false;
  let online = false;
  const hasScreen = () => screenUid !== null;
  /** uid ของเราถ้าเป็นคนทั่วไปในห้องที่ล็อก */
  const guest = () => (locked && uid !== meta.hostUid && uid !== screenUid && !isManager ? uid : null);

  // ไม่ส่งคำสั่งตอนสายหลุด เพราะ Firebase จะเก็บไว้ส่งทีหลังซึ่งช้าเกินไป
  const attempt = async (work) => {
    if (!online) {
      showStatus('ยังเชื่อมต่อไม่ได้ รอสักครู่แล้วลองอีกครั้ง');
      return false;
    }
    try {
      await work();
      return true;
    } catch (error) {
      console.error(error);
      showStatus(FAILED);
      return false;
    }
  };
  const send = (type, value) => attempt(() => sendCommand(room, uid, type, value));

  const drawControls = mountRemoteControls(send);
  const drawQueue = mountQueueList($('queue'), (action, id, index) => {
    if (action === 'play' && !hasScreen()) return showStatus('เปิดจอหลักก่อน จึงจะสั่งเล่นได้');
    return attempt(() => ({
      up: () => queue.move(id, index - 1),
      down: () => queue.move(id, index + 1),
      play: () => sendCommand(room, uid, 'playNow', id),
      remove: () => queue.remove(id),
    })[action]());
  });

  const markQueued = await mountBooking(async (song, where) => {
    const playNow = where === 'now' && hasScreen();
    const done = await attempt(() => (playNow
      ? bookAndPlay(room, uid, queue.prepare(song, 'next'))
      : queue.add(song, where === 'end' ? 'end' : 'next')));
    if (done) showStatus(where === 'now' && !hasScreen() ? `จอง ${song.title} เป็นเพลงถัดไปแล้ว รอเปิดจอหลัก` : `จอง ${song.title} แล้ว`);
    return done;
  });

  const draw = () => {
    const { list } = queue;
    $('now-title').textContent = player?.itemId ? player.title : 'ยังไม่มีเพลง';
    $('now-singer').textContent = player?.itemId && player.singer ? player.singer : '';
    $('next-title').textContent = list[0]?.title ?? 'ยังไม่มี';
    $('next-singer').textContent = list[0]?.singer ?? '';
    $('queue-count').textContent = list.length || '';
    $('queue-empty').hidden = list.length > 0;
    $('warning').textContent = !online ? 'กำลังเชื่อมต่อใหม่'
      : !hasScreen() ? 'ยังไม่ได้เปิดจอหลัก เพลงที่จองจะรออยู่ในคิว' : '';
    drawControls(player, online && hasScreen(), guest());
  };
  const drawList = () => {
    document.body.toggleAttribute('data-guest', Boolean(guest()));
    $('lock-note').hidden = !guest();
    drawQueue(queue.list, guest());
    markQueued(new Set(queue.list.map((item) => item.videoId)));
    draw();
  };

  queue.addEventListener('change', drawList);
  onValue(ref(db, `rooms/${room}/player`), (snap) => { player = snap.val(); draw(); });
  onValue(ref(db, `rooms/${room}/screen`), (snap) => {
    const next = snap.val()?.uid ?? null;
    if (next === screenUid) return; // จอหลักรายงานตัวทุก 10 วินาที
    screenUid = next;
    drawList();
  });
  mountRoomLock(room, uid === meta.hostUid, attempt, (value) => { locked = value; drawList(); });
  watchManagers(room, (uids) => { isManager = uids.includes(uid); drawList(); });
  onValue(ref(db, '.info/connected'), (snap) => { online = snap.val(); draw(); });
  await queue.open();
  watchRoom(room, meta, () => location.reload());
  drawList();
  showApp();

  if (key && uid !== meta.hostUid) {
    const claimed = await claimKey(room, uid, key);
    showStatus(claimed ? 'มือถือนี้มีสิทธิ์เจ้าของห้องแล้ว' : 'QR นี้ใช้ไปแล้วหรือหมดอายุ สร้างใหม่ที่จอหลัก');
  }
}

addEventListener('hashchange', () => location.reload()); // เปิดลิงก์จาก QR ในแท็บเดิม
start().catch(showStartError);
