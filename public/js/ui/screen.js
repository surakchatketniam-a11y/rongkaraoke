import { signIn } from '../firebase.js';
import { Playback } from '../playback.js';
import { Player } from '../player.js';
import { Queue } from '../queue.js';
import { getRoom } from '../room.js';
import { roomFromPath } from '../room-code.js';
import { ScreenLease } from '../sync.js';
import { mountBooking } from './booking.js';
import { mountControls } from './controls.js';
import { mountQueueList } from './queue-list.js';

const $ = (id) => document.getElementById(id);
const FAILED = 'ทำรายการไม่สำเร็จ ลองอีกครั้ง';

function showNotice(title, text, action) {
  $('notice-title').textContent = title;
  $('notice-text').textContent = text;
  $('notice-action').hidden = !action;
  if (action) {
    $('notice-action').textContent = action.label;
    $('notice-action').onclick = action.run;
  }
  $('app').hidden = true;
  $('notice').hidden = false;
}

function showApp() {
  $('notice').hidden = true;
  $('app').hidden = false;
}

let statusTimer = 0;
function showStatus(text, keep = false) {
  clearTimeout(statusTimer);
  $('status').textContent = text;
  if (!keep) statusTimer = setTimeout(() => { $('status').textContent = ''; }, 5000);
}

async function start() {
  const room = roomFromPath(location.pathname);
  if (!room) return showNotice('รหัสห้องไม่ถูกต้อง', 'รหัสห้องมี 6 ตัว ตรวจลิงก์แล้วลองอีกครั้ง');

  const uid = await signIn();
  const meta = await getRoom(room);
  if (!meta) return showNotice(`ไม่พบห้อง ${room}`, 'ห้องอาจถูกลบแล้ว เปิดห้องใหม่ได้จากหน้าแรก');

  $('room-code').textContent = room;
  document.title = `ห้อง ${room} · ร้องคาราโอเกะ`;

  const queue = new Queue(room, uid);
  const player = new Player('player');
  const playback = new Playback(room, queue, player);
  const lease = new ScreenLease(room, uid);

  const attempt = async (work) => {
    try {
      return (await work()) !== false;
    } catch (error) {
      console.error(error);
      return false;
    }
  };

  const playNow = (id) => playback.advance('skipped', { nextId: id });

  const drawQueue = mountQueueList($('queue'), async (action, id, index) => {
    const done = await attempt(() => ({
      up: () => queue.move(id, index - 1),
      down: () => queue.move(id, index + 1),
      play: () => playNow(id),
      remove: () => queue.remove(id),
    })[action]());
    if (!done) showStatus(FAILED);
  });

  const markQueued = await mountBooking(async (song, where) => {
    const wasIdle = playback.state === 'idle';
    const done = await attempt(async () => {
      const id = await queue.add(song, where === 'end' ? 'end' : 'next');
      // ถ้าเวทีว่าง เพลงจะเริ่มเองเมื่อเข้าคิว
      return where === 'now' && !wasIdle ? playNow(id) : true;
    });
    showStatus(done ? `จอง ${song.title} แล้ว` : FAILED);
    return done;
  });

  const draw = () => {
    const { current } = playback;
    const { list } = queue;
    $('now-title').textContent = current?.title ?? 'ยังไม่มีเพลง';
    $('now-detail').textContent = [current?.artist, current?.singer && `ร้องโดย ${current.singer}`].filter(Boolean).join(' · ');
    $('next-title').textContent = list[0]?.title ?? 'ยังไม่มี';
    $('next-detail').textContent = list[0]?.singer ? `ร้องโดย ${list[0].singer}` : '';
    $('video-frame').hidden = !current;
    $('empty').hidden = Boolean(current);
    $('queue-count').textContent = list.length ? `${list.length} เพลง` : '';
    $('queue-empty').hidden = list.length > 0;
    drawQueue(list);
    markQueued(new Set(list.map((item) => item.videoId)));
  };

  queue.addEventListener('change', draw);
  playback.addEventListener('change', draw);
  playback.addEventListener('blocked', () => { $('unblock').hidden = false; });
  player.addEventListener('playing', () => { $('unblock').hidden = true; });
  playback.addEventListener('problem', ({ detail: { song, reason } }) => {
    $('unblock').hidden = true;
    showStatus(song ? `${song.title} เล่นไม่ได้: ${reason} กำลังไปเพลงถัดไป` : reason);
  });
  $('unblock').addEventListener('click', () => { $('unblock').hidden = true; player.play(); });
  mountControls(playback, player);

  lease.addEventListener('gained', () => { showApp(); playback.enable(); });
  lease.addEventListener('lost', () => {
    playback.disable();
    const canTake = uid === meta.hostUid;
    showNotice(
      'ห้องนี้มีจอหลักเปิดอยู่แล้ว',
      canTake ? 'ถ้าต้องการร้องที่จอนี้ ให้ย้ายจอหลักมา จออีกฝั่งจะหยุดเล่น' : 'ปิดจอเดิมก่อน แล้วจอนี้จะเริ่มทำงานเอง',
      canTake && { label: 'ใช้จอนี้แทน', run: () => lease.claim({ force: true }) },
    );
  });

  await queue.open();
  draw();
  lease.open();
}

start().catch((error) => {
  console.error(error);
  showNotice('เปิดห้องไม่ได้', 'ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', { label: 'ลองอีกครั้ง', run: () => location.reload() });
});
