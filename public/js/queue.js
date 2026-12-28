import { child, db, onValue, push, ref, remove, set, update } from './firebase.js';
import { orderForEnd, orderForMove, orderForNext, respace, sortQueue } from './queue-order.js';

/** คิวเพลงของห้อง เก็บรายการล่าสุดไว้ใน list */
export class Queue extends EventTarget {
  list = [];

  constructor(room, uid) {
    super();
    this.uid = uid;
    this.ref = ref(db, `rooms/${room}/queue`);
  }

  /** เริ่มติดตามคิว เสร็จเมื่อได้รายการแรก */
  open() {
    return new Promise((resolve, reject) => {
      onValue(this.ref, (snap) => {
        this.list = sortQueue(snap.val());
        this.dispatchEvent(new Event('change'));
        resolve();
      }, reject);
    });
  }

  /** จองเพลง where เป็น 'end' หรือ 'next' คืน id ในคิว */
  async add(song, where = 'end') {
    const entry = push(this.ref);
    const item = {
      videoId: song.videoId,
      title: song.title.slice(0, 200),
      order: where === 'next' ? orderForNext(this.list) : orderForEnd(this.list),
      addedBy: this.uid,
    };
    if (song.artist) item.artist = song.artist.slice(0, 100);
    if (song.singer) item.singer = song.singer.slice(0, 40);
    await set(entry, item);
    return entry.key;
  }

  remove(id) {
    return remove(child(this.ref, id));
  }

  async move(id, toIndex) {
    const from = this.list.findIndex((item) => item.id === id);
    if (from < 0 || toIndex === from || toIndex < 0 || toIndex >= this.list.length) return;

    const order = orderForMove(this.list, id, toIndex);
    const orders = order === null ? respace(this.list, id, toIndex) : { [id]: order };
    const changes = Object.entries(orders).map(([key, value]) => [`${key}/order`, value]);
    await update(this.ref, Object.fromEntries(changes));
  }
}
