// เริ่มเพลง จบเพลง ข้าม และบันทึกประวัติ ทำงานเฉพาะบนจอหลัก
import { child, db, get, isDenied, ref, serverTimestamp, update } from './firebase.js';

const REPORT_EVERY = 10_000;
const ERROR_PAUSE = 3000;
const SONG_FIELDS = ['videoId', 'title', 'artist', 'singer', 'duration'];

const pick = (source, fields) =>
  Object.fromEntries(fields.filter((key) => source[key] != null).map((key) => [key, source[key]]));

/**
 * state: 'idle' | 'playing' | 'paused' | 'stopped'
 * เหตุการณ์: 'change', 'blocked' และ 'problem' (detail คือ { song, reason })
 */
export class Playback extends EventTarget {
  current = null;
  state = 'idle';
  volume = 100;
  #enabled = false;
  #advancing = false;
  #errorTimer = 0;

  constructor(room, queue, player) {
    super();
    this.queue = queue;
    this.player = player;
    this.room = ref(db, `rooms/${room}`);

    queue.addEventListener('change', () => this.#startIfIdle());
    player.addEventListener('playing', () => this.#setState('playing'));
    player.addEventListener('paused', () => { if (this.state === 'playing') this.#setState('paused'); });
    player.addEventListener('ended', () => { if (this.state !== 'stopped') this.advance('done'); });
    player.addEventListener('blocked', () => this.dispatchEvent(new Event('blocked')));
    player.addEventListener('error', ({ detail }) => this.#onError(detail));
    setInterval(() => { if (this.state === 'playing') this.#report(); }, REPORT_EVERY);
  }

  /** ได้เป็นจอหลัก: เล่นต่อจากที่ห้องบันทึกไว้ */
  async enable() {
    if (this.#enabled) return;
    const saved = (await get(child(this.room, 'player'))).val();
    this.#enabled = true;
    this.volume = saved?.volume ?? this.volume;
    if (saved?.itemId) {
      this.current = { id: saved.itemId, ...pick(saved, SONG_FIELDS) };
      this.state = saved.state;
      const autoplay = saved.state === 'playing';
      this.#changed();
      await this.#load(saved.state === 'stopped' ? 0 : saved.position, autoplay);
    } else {
      this.current = null;
      this.state = 'idle';
      this.#changed();
      await this.#startIfIdle();
    }
  }

  /** เสียสิทธิ์จอหลัก: เงียบและไม่เขียนข้อมูลอีก */
  disable() {
    this.#enabled = false;
    clearTimeout(this.#errorTimer);
    this.player.stop();
  }

  /**
   * จบเพลงปัจจุบันแล้วเล่นเพลงถัดไป หรือเพลง nextId
   * เขียนทุกตำแหน่งในครั้งเดียว ถ้าส่งซ้ำ กติกาจะปฏิเสธทั้งชุด
   */
  async advance(result, { nextId, reason } = {}) {
    if (!this.#enabled || this.#advancing) return false;
    this.#advancing = true;
    clearTimeout(this.#errorTimer);
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const next = nextId ? this.queue.list.find((item) => item.id === nextId) : this.queue.list[0];
        if (nextId && !next) return false;
        try {
          await update(this.room, this.#transition(next, result, reason));
        } catch (error) {
          // เพลงถัดไปอาจเพิ่งถูกลบ อ่านคิวใหม่แล้วลองอีกครั้ง
          if (!isDenied(error)) throw error;
          continue;
        }
        await this.#enter(next);
        return true;
      }
      return false;
    } finally {
      this.#advancing = false;
      if (this.state === 'idle') queueMicrotask(() => this.#startIfIdle());
    }
  }

  /** เล่นเพลงในคิวทันที รอได้ถ้าเพลงยังมาไม่ถึงหรือกำลังเปลี่ยนเพลงอยู่ */
  async playNow(id) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      if (this.current?.id === id) return true;
      if (!this.#advancing && this.queue.list.some((item) => item.id === id)) {
        return this.advance('skipped', { nextId: id });
      }
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
    return false;
  }

  play() { return this.current ? this.player.play() : this.#startIfIdle(); }
  pause() { if (this.state === 'playing') this.player.pause(); }
  toggle() { return this.state === 'playing' ? this.pause() : this.play(); }

  stop() {
    if (!this.current) return;
    this.player.stop();
    this.#setState('stopped');
  }

  replay() {
    if (!this.current) return;
    this.seek(0);
    this.player.play();
  }

  seek(seconds) {
    if (!this.current || this.state === 'stopped') return;
    const end = this.player.duration || Infinity;
    this.player.seek(Math.min(Math.max(seconds, 0), end));
    this.#report(Math.min(Math.max(seconds, 0), end));
  }

  setVolume(volume) {
    this.volume = volume;
    this.player.setVolume(volume);
    this.#changed();
  }

  /** บันทึกระดับเสียงเมื่อปล่อยมือจากแถบเลื่อน */
  saveVolume() {
    this.#report();
  }

  #transition(next, result, reason) {
    const changes = {};
    if (this.current) {
      const { id } = this.current;
      changes[`history/${id}`] = {
        ...pick(this.current, ['videoId', 'title', 'singer']), result, endedAt: serverTimestamp(),
      };
      if (reason) changes[`history/${id}`].reason = reason;
    }
    if (next) changes[`queue/${next.id}`] = null;
    changes.player = {
      ...(next ? { itemId: next.id, ...pick(next, SONG_FIELDS) } : {}),
      state: next ? 'playing' : 'idle',
      position: 0,
      rate: 1,
      volume: this.volume,
      reportedAt: serverTimestamp(),
    };
    return changes;
  }

  async #enter(next) {
    this.current = next ? { id: next.id, ...pick(next, SONG_FIELDS) } : null;
    this.state = next ? 'playing' : 'idle';
    this.#changed();
    if (next) await this.#load(0, true);
    else this.player.stop();
  }

  async #load(start, autoplay) {
    try {
      await this.player.load(this.current.videoId, { start, autoplay });
      this.player.setVolume(this.volume);
    } catch (error) {
      this.dispatchEvent(new CustomEvent('problem', { detail: { song: null, reason: error.message } }));
    }
  }

  async #startIfIdle() {
    if (this.#enabled && this.state === 'idle' && this.queue.list.length) await this.advance('done');
  }

  // แสดงเหตุผลให้อ่านทันก่อนไปเพลงถัดไป
  #onError(reason) {
    if (!this.#enabled || !this.current) return;
    const song = this.current;
    this.dispatchEvent(new CustomEvent('problem', { detail: { song, reason } }));
    clearTimeout(this.#errorTimer);
    this.#errorTimer = setTimeout(() => {
      if (this.current?.id === song.id) this.advance('error', { reason });
    }, ERROR_PAUSE);
  }

  #setState(state) {
    if (!this.#enabled || !this.current) return;
    this.state = state;
    this.#changed();
    this.#report();
  }

  #report(position = this.state === 'stopped' ? 0 : this.player.position) {
    if (!this.#enabled || !this.current || this.#advancing) return;
    const changes = {
      state: this.state, position, volume: this.volume, reportedAt: serverTimestamp(),
    };
    if (this.player.duration) changes.duration = this.player.duration;
    update(child(this.room, 'player'), changes).catch((error) => console.warn('รายงานสถานะไม่สำเร็จ', error));
  }

  #changed() {
    this.dispatchEvent(new Event('change'));
  }
}
