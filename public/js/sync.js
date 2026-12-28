// สิทธิ์จอหลัก: หนึ่งห้องมีจอที่ทำงานได้จอเดียว
import {
  child, db, goOffline, onDisconnect, onValue, ref, runTransaction, serverNow, serverTimestamp, set,
} from './firebase.js';

const HEARTBEAT = 10_000;
const STALE = 30_000;

/**
 * เหตุการณ์: 'gained' ได้เป็นจอหลัก, 'lost' มีจออื่นทำงานอยู่
 */
export class ScreenLease extends EventTarget {
  active = false;
  #session = crypto.randomUUID();
  #holder = null;
  #claiming = false;

  constructor(room, uid) {
    super();
    this.uid = uid;
    this.ref = ref(db, `rooms/${room}/screen`);
  }

  open() {
    onValue(this.ref, (snap) => {
      this.#holder = snap.val();
      if (this.#holder?.sessionId === this.#session) return;
      if (this.#holder) this.#setActive(false);
      this.claim();
    });
    onValue(ref(db, '.info/connected'), (snap) => { if (snap.val()) this.claim(); });
    setInterval(() => this.#beat(), HEARTBEAT);
    // ปิดการเชื่อมต่อทันทีเมื่อออกจากหน้า เซิร์ฟเวอร์จะปล่อยสิทธิ์ให้เอง
    addEventListener('pagehide', () => goOffline(db));
    addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
  }

  /** ขอเป็นจอหลัก force ใช้เมื่อผู้ใช้กดย้ายมาจอนี้ คืน true ถ้าได้ */
  async claim({ force = false } = {}) {
    if (this.#claiming || (!force && this.#heldByOther(this.#holder))) return this.active;
    this.#claiming = true;
    try {
      const result = await runTransaction(this.ref, (current) => {
        if (!force && this.#heldByOther(current)) return undefined;
        return { uid: this.uid, sessionId: this.#session, seenAt: serverTimestamp() };
      }, { applyLocally: false });
      if (result.committed) {
        await onDisconnect(this.ref).remove();
        this.#setActive(true);
      }
    } catch (error) {
      console.warn('ขอสิทธิ์จอหลักไม่สำเร็จ', error);
    } finally {
      this.#claiming = false;
    }
    return this.active;
  }

  #heldByOther(holder) {
    return Boolean(holder) && holder.sessionId !== this.#session && serverNow() - holder.seenAt < STALE;
  }

  #beat() {
    if (this.active) {
      set(child(this.ref, 'seenAt'), serverTimestamp()).catch(() => {});
    } else {
      this.claim();
    }
  }

  #setActive(active) {
    if (this.active === active) {
      if (!active) this.dispatchEvent(new Event('lost'));
      return;
    }
    this.active = active;
    if (!active) onDisconnect(this.ref).cancel();
    this.dispatchEvent(new Event(active ? 'gained' : 'lost'));
  }
}
