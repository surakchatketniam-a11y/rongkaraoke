import { listenCommands } from '../commands.js';
import { signIn } from '../firebase.js';
import { ROOM_DAYS } from '../limits.js';
import { Playback } from '../playback.js';
import { Player } from '../player.js';
import { Queue } from '../queue.js';
import { deleteExpiredRooms, getRoom } from '../room.js';
import { roomFromPath } from '../room-code.js';
import { ScreenLease } from '../sync.js';
import { mountBooking } from './booking.js';
import { mountControls } from './controls.js';
import { mountRoomEnd } from './room-end.js';
import { mountHostPhone } from './host-phone.js';
import { mountRoomLock } from './room-lock.js';
import { mountInvite } from './invite.js';
import { setLastingStatus, showApp, showNotice, showStartError, showStatus } from './notice.js';
import { mountQueueList } from './queue-list.js';

const $ = (id) => document.getElementById(id);
const FAILED = 'ทำรายการไม่สำเร็จ ลองอีกครั้ง';
const OFFLINE = 'เน็ตหลุด กำลังเชื่อมต่อใหม่ คิวเพลงยังอยู่ครบ';

async function start() {
  const room = roomFromPath(location.pathname);
  if (!room) return showNotice('รหัสห้องไม่ถูกต้อง', 'รหัสห้องมี 6 ตัว ตรวจลิงก์แล้วลองอีกครั้ง');

  const uid = await signIn();
  const meta = await getRoom(room);
  if (!meta) return showNotice(`ไม่พบห้อง ${room}`, `ห้องถูกลบหรือเปิดมาเกิน ${ROOM_DAYS} วัน เปิดห้องใหม่ได้จากหน้าแรก`);

  $('room-code').textContent = room;
  document.title = `ห้อง ${room} · ร้องคาราโอเกะ`;

  const queue = new Queue(room, uid);
  const player = new Player('player');
  const playback = new Playback(room, queue, player);
  const lease = new ScreenLease(room, uid);

  const attempt = async (work) => {
    if (!lease.online) return false;
    try {
      return (await work()) !== false;
    } catch (error) {
      console.error(error);
      return false;
    }
  };

  const drawQueue = mountQueueList($('queue'), async (action, id, index) => {
    const done = await attempt(() => ({
      up: () => queue.move(id, index - 1),
      down: () => queue.move(id, index + 1),
      play: () => playback.playNow(id),
      remove: () => queue.remove(id),
    })[action]());
    if (!done) showStatus(lease.online ? FAILED : OFFLINE);
  });

  const markQueued = await mountBooking(async (song, where) => {
    const done = await attempt(async () => {
      const id = await queue.add(song, where === 'end' ? 'end' : 'next');
      return where === 'now' ? playback.playNow(id) : true;
    });
    showStatus(done ? `จอง ${song.title} แล้ว` : lease.online ? FAILED : OFFLINE);
    return done;
  });

  const draw = () => {
    const { current } = playback;
    const { list } = queue;
    $('now-title').textContent = current?.title ?? 'ยังไม่มีเพลง';
    $('now-singer').textContent = current?.singer ? `ร้องโดย ${current.singer}` : '';
    $('now-artist').textContent = current?.artist ?? '';
    $('next-title').textContent = list[0]?.title ?? 'ยังไม่มี';
    $('next-singer').textContent = list[0]?.singer ?? '';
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
  mountInvite(room, uid === meta.hostUid, showStatus);
  mountRoomEnd(room, meta, uid === meta.hostUid, attempt);
  mountRoomLock(room, uid === meta.hostUid, attempt);
  mountHostPhone(room, uid === meta.hostUid, attempt);

  let stopListening = null;
  lease.addEventListener('gained', async () => {
    showApp();
    setLastingStatus('');
    await playback.enable();
    if (lease.active) stopListening ??= listenCommands(room, playback);
  });
  lease.addEventListener('offline', () => {
    playback.suspend();
    setLastingStatus(OFFLINE);
  });
  lease.addEventListener('lost', () => {
    setLastingStatus('');
    stopListening?.();
    stopListening = null;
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
  deleteExpiredRooms().catch((error) => console.warn('ลบห้องหมดอายุไม่สำเร็จ', error));
}

start().catch(showStartError);
