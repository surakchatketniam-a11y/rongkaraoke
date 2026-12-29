// แท็บควบคุมของรีโมท นับเวลาเพลงเองจากตำแหน่งล่าสุดที่จอหลักรายงาน
import { serverNow } from '../firebase.js';
import { formatTime } from './dom.js';

const $ = (id) => document.getElementById(id);
const BUTTONS = ['toggle', 'skip', 'back', 'forward', 'replay', 'stop', 'seek', 'volume'];
const HOST_ONLY = ['skip', 'back', 'forward', 'replay', 'stop', 'seek']; // ตรงกับ commands ใน database.rules.json

/** send(type, value) ส่งคำสั่งไปจอหลัก คืนฟังก์ชัน draw(player, ready, guest) guest คือคนทั่วไปในห้องที่ล็อก */
export function mountRemoteControls(send) {
  let player = null;
  let ready = false; // จอหลักเปิดอยู่และเราเชื่อมต่ออยู่ ถ้าไม่ใช่ เวลาจะหยุดเดิน
  let seeking = false;
  let adjusting = false;

  const position = () => {
    if (!player?.itemId || player.state === 'stopped') return 0;
    const passed = ready && player.state === 'playing' ? ((serverNow() - player.reportedAt) / 1000) * player.rate : 0;
    return Math.min(Math.max(player.position + passed, 0), player.duration ?? Infinity);
  };

  // ขยับตัวเลขทันที ไม่รอจอหลักตอบ ค่าจริงจะมาทับเมื่อจอหลักรายงาน
  const seekTo = (seconds) => {
    const target = Math.min(Math.max(seconds, 0), player.duration ?? 86400);
    player = { ...player, position: target, reportedAt: serverNow() };
    drawTime();
    send('seek', target);
  };

  $('toggle').addEventListener('click', () => send(player.state === 'playing' ? 'pause' : 'play'));
  $('skip').addEventListener('click', () => send('skip', player.itemId));
  $('back').addEventListener('click', () => seekTo(position() - 10));
  $('forward').addEventListener('click', () => seekTo(position() + 10));
  $('replay').addEventListener('click', () => send('replay'));
  $('stop').addEventListener('click', () => send('stop'));
  $('seek').addEventListener('input', () => { seeking = true; $('elapsed').textContent = formatTime($('seek').value); });
  $('seek').addEventListener('change', () => { seeking = false; seekTo(Number($('seek').value)); });
  $('volume').addEventListener('input', () => { adjusting = true; });
  $('volume').addEventListener('change', () => { adjusting = false; send('volume', Number($('volume').value)); });

  function drawTime() {
    if (seeking) return;
    const now = position();
    const duration = player?.duration ?? 0;
    $('elapsed').textContent = formatTime(now);
    $('remaining').textContent = duration ? `-${formatTime(duration - now)}` : '0:00';
    $('seek').max = Math.floor(duration);
    $('seek').value = now;
    $('seek').setAttribute('aria-valuetext', formatTime(now));
  }

  setInterval(drawTime, 500);

  return (nextPlayer, nextReady, guest) => {
    player = nextPlayer;
    ready = nextReady;
    const usable = ready && Boolean(player?.itemId);
    for (const id of BUTTONS) $(id).disabled = !usable;
    if (usable && player.state === 'stopped') for (const id of ['back', 'forward', 'seek', 'stop']) $(id).disabled = true;
    if (guest) for (const id of HOST_ONLY) $(id).disabled = true;
    $('toggle').textContent = player?.state === 'playing' ? 'พัก' : 'เล่น';
    if (!adjusting) $('volume').value = player?.volume ?? 100;
    drawTime();
  };
}
