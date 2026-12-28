// ส่วนจองเพลง: คลังเพลง และการวางลิงก์ YouTube
import { parseVideoId } from '../youtube-link.js';
import { mountSongList } from './song-list.js';

const $ = (id) => document.getElementById(id);

/**
 * onBook(song, where) โดย where เป็น 'end' | 'next' | 'now' คืน true ถ้าจองสำเร็จ
 * คืนฟังก์ชันสำหรับแสดงว่าเพลงไหนอยู่ในคิวแล้ว
 */
export function mountBooking(onBook) {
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

  return mountSongList((song, where) => onBook({ ...song, singer: singer() }, where));
}
