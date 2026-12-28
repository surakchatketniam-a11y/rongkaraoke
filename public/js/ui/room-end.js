// ปลายทางของห้อง: เจ้าของกดลบ ถูกลบ หรือหมดอายุ
import { deleteRoom, watchRoom } from '../room.js';
import { showStatus } from './notice.js';

const CONFIRM_FOR = 5000;

export function mountRoomEnd(room, meta, isHost, attempt) {
  const button = document.getElementById('delete-room');
  const watch = () => watchRoom(room, meta, () => location.reload());
  let stopWatching = watch();
  let timer = 0;

  const ask = (asking) => {
    clearTimeout(timer);
    button.dataset.asking = asking ? 'yes' : '';
    button.textContent = asking ? 'กดอีกครั้งเพื่อลบ' : 'ลบห้องนี้';
    if (asking) timer = setTimeout(ask, CONFIRM_FOR, false);
  };

  button.hidden = !isHost;
  button.addEventListener('click', async () => {
    if (!button.dataset.asking) {
      ask(true);
      showStatus('คิวและประวัติเพลงของทุกคนในห้องจะถูกลบ เอากลับไม่ได้');
      return;
    }
    ask(false);
    button.disabled = true;
    // สำเนาในเครื่องหายก่อนเซิร์ฟเวอร์ตอบ จึงหยุดติดตามก่อนลบ ไม่ให้หน้าโหลดใหม่กลางทาง
    stopWatching();
    if (await attempt(() => deleteRoom(room, meta))) {
      location.href = '/';
      return;
    }
    stopWatching = watch();
    button.disabled = false;
    showStatus('ลบห้องไม่สำเร็จ ลองอีกครั้ง');
  });
}
