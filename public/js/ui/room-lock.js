// ช่องเลือกล็อกห้อง แสดงเฉพาะเจ้าของห้อง
import { setLock, watchLock } from '../room.js';
import { showStatus } from './notice.js';

/** onChange(locked) ถูกเรียกครั้งแรกเมื่ออ่านค่าได้ และทุกครั้งที่เปลี่ยน */
export function mountRoomLock(room, isHost, attempt, onChange = () => {}) {
  const box = document.getElementById('lock');
  let locked = true;

  document.getElementById('lock-row').hidden = !isHost;
  watchLock(room, (value) => {
    locked = value;
    box.checked = value;
    onChange(value);
  });
  box.addEventListener('change', async () => {
    const wanted = box.checked;
    if (await attempt(() => setLock(room, wanted))) {
      showStatus(wanted ? 'ล็อกแล้ว คนอื่นข้ามหรือลบเพลงของกันไม่ได้' : 'ปลดล็อกแล้ว ทุกคนข้ามและลบเพลงได้');
    } else {
      box.checked = locked;
      showStatus('เปลี่ยนการล็อกไม่สำเร็จ ลองอีกครั้ง');
    }
  });
}
