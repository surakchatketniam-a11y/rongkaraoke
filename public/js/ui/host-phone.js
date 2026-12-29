// QR ที่ให้สิทธิ์มือถือเจ้าของห้อง แสดงบนจอหลักเฉพาะเมื่อเจ้าของห้องกด
import { createKey, dropKey, KEY_LASTS, removeManagers, watchManagers } from '../managers.js';
import { qrSvg } from './invite.js';
import { showStatus } from './notice.js';

const $ = (id) => document.getElementById(id);

export function mountHostPhone(room, isHost, attempt) {
  if (!isHost) return;
  let key = null;
  let phones = [];
  let timer = 0;

  const close = () => {
    clearTimeout(timer);
    key = null;
    $('host-qr').hidden = true;
    $('host-qr-code').replaceChildren();
    $('add-phone').textContent = 'เพิ่มมือถือเจ้าของห้อง';
  };

  async function open() {
    let created;
    if (!(await attempt(async () => { created = await createKey(room); }))) return showStatus('สร้าง QR ไม่สำเร็จ ลองอีกครั้ง');
    key = created;
    const link = `${location.origin}/r/${room}/remote#key=${key}`;
    $('host-qr-code').replaceChildren(qrSvg(link, 'QR สำหรับมือถือเจ้าของห้อง'));
    $('host-qr').hidden = false;
    $('add-phone').textContent = 'ปิด QR';
    $('host-qr').scrollIntoView({ block: 'nearest' }); // จอเตี้ย แผงคิวจะตัด QR ทำให้สแกนไม่ได้
    timer = setTimeout(close, KEY_LASTS);
  }

  $('host-phone').hidden = false;
  $('add-phone').addEventListener('click', async () => {
    $('add-phone').disabled = true;
    if (key) {
      const old = key;
      close();
      await attempt(() => dropKey(room, old));
    } else {
      await open();
    }
    $('add-phone').disabled = false;
  });
  $('remove-phones').addEventListener('click', async () => {
    const done = await attempt(() => removeManagers(room, phones));
    showStatus(done ? 'ถอนสิทธิ์มือถือแล้ว' : 'ถอนสิทธิ์ไม่สำเร็จ ลองอีกครั้ง');
  });

  watchManagers(room, (uids) => {
    const added = uids.some((uid) => !phones.includes(uid));
    phones = uids;
    $('remove-phones').hidden = !uids.length;
    $('remove-phones').textContent = `ถอนสิทธิ์มือถือ (${uids.length})`;
    if (added && key) {
      close();
      showStatus('มือถือได้สิทธิ์แล้ว ถ้าไม่ใช่เครื่องของคุณให้กดถอนสิทธิ์');
    }
  });
}
