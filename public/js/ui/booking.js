// ส่วนจองเพลง: รายการเพลงตัวอย่าง และการวางลิงก์ YouTube
import { parseVideoId } from '../youtube-link.js';
import { actionButton, el } from './dom.js';

const $ = (id) => document.getElementById(id);

function songRow(song) {
  const li = el('li');
  li.dataset.videoId = song.videoId;
  const text = el('div', 'song-text');
  text.append(el('div', 'song-title', song.title), el('div', 'song-detail'));
  const actions = el('div', 'song-actions');
  actions.append(
    actionButton('จอง', 'end', `จอง ${song.title}`, true),
    actionButton('แทรกคิว', 'next', `แทรก ${song.title} เป็นเพลงถัดไป`),
    actionButton('เล่นเลย', 'now', `เล่น ${song.title} เลย`),
  );
  li.append(text, actions);
  return li;
}

/**
 * onBook(song, where) โดย where เป็น 'end' | 'next' | 'now' คืน true ถ้าจองสำเร็จ
 * คืนฟังก์ชันสำหรับแสดงว่าเพลงไหนอยู่ในคิวแล้ว
 */
export async function mountBooking(onBook) {
  const singer = () => $('singer').value.trim();

  $('link-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const videoId = parseVideoId($('link').value);
    const title = $('title').value.trim();
    $('link-error').textContent = '';
    if (!videoId) {
      $('link-error').textContent = 'ลิงก์นี้ไม่ใช่วิดีโอ YouTube คัดลอกลิงก์จากปุ่มแชร์แล้ววางใหม่';
      $('link').focus();
    } else if (!title) {
      $('link-error').textContent = 'ใส่ชื่อเพลงก่อนจอง';
      $('title').focus();
    } else if (await onBook({ videoId, title, singer: singer() }, event.submitter?.value ?? 'end')) {
      event.target.reset();
      $('link').focus();
    }
  });

  let songs = [];
  try {
    const response = await fetch('/data/songs.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    songs = await response.json();
  } catch (error) {
    console.error(error);
    $('songs').append(el('li', 'hint', 'โหลดรายการเพลงไม่ได้ ยังจองจากลิงก์ YouTube ได้'));
  }
  const rows = songs.map(songRow);
  $('songs').append(...rows);
  $('songs').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const song = songs[rows.indexOf(button.closest('li'))];
    onBook({ ...song, singer: singer() }, button.dataset.action);
  });

  return (queued) => rows.forEach((row, index) => {
    const { artist, videoId } = songs[index];
    row.querySelector('.song-detail').textContent = queued.has(videoId) ? `${artist} · อยู่ในคิวแล้ว` : artist;
  });
}
