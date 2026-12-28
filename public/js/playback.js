// เริ่มเพลง จบเพลง ข้าม และบันทึกประวัติ ทำงานเฉพาะบนจอหลัก
import { child, db, get, isDenied, ref, serverTimestamp, update } from './firebase.js';
import { pickSong, transition } from './transition.js';

const REPORT_EVERY = 10_000;
const ERROR_PAUSE = 3000;
const RESUME_CHECK = 6000;
const ATTEMPTS = 5;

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
  #online = false;
  #resumeTimer = 0;
  #lastPosition = 0;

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
    // จำตำแหน่งไว้เล่นต่อ เผื่อเครื่องเล่นล้มตอนเน็ตหลุด
    setInterval(() => { if (this.state === 'playing') this.#lastPosition = player.position || this.#lastPosition; }, 1000);
  }

  /** ได้เป็นจอหลัก: เล่นต่อจากที่ห้องบันทึกไว้ หรือจากที่ค้างอยู่ถ้าเพิ่งสายหลุด */
  async enable() {
    if (this.#enabled) return this.#resume();
    const saved = (await get(child(this.room, 'player'))).val();
    this.#enabled = true;
    this.#setOnline(true);
    this.volume = saved?.volume ?? this.volume;
    if (saved?.itemId) {
      this.current = { id: saved.itemId, ...pickSong(saved) };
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

  /** สายหลุด: เพลงเล่นต่อได้ แต่หยุดเขียนข้อมูลจนกว่าจะได้สิทธิ์จอหลักคืน */
  suspend() {
    this.#setOnline(false);
    clearTimeout(this.#resumeTimer);
  }

  async #resume() {
    this.#setOnline(true);
    if (this.#advancing) return;
    this.#report();
    await this.#startIfIdle();
    // เครื่องเล่นที่ค้างเพราะเน็ตหลุดอาจไม่เล่นต่อเอง
    const { current } = this;
    const position = this.#lastPosition;
    clearTimeout(this.#resumeTimer);
    this.#resumeTimer = setTimeout(() => {
      const stuck = this.current === current && this.#lastPosition === position;
      if (current && stuck && this.state === 'playing' && !this.#advancing) this.#load(position, true);
    }, RESUME_CHECK);
  }

  #setOnline(online) {
    this.#online = online;
    if (online) this.dispatchEvent(new Event('online'));
  }

  /** รอจนเขียนได้ คืน false ถ้าเสียสิทธิ์จอหลักไประหว่างรอ */
  async #writable() {
    while (this.#enabled && !this.#online) {
      await new Promise((resolve) => { this.addEventListener('online', resolve, { once: true }); });
    }
    return this.#enabled;
  }

  /** เสียสิทธิ์จอหลัก: เงียบและไม่เขียนข้อมูลอีก */
  disable() {
    this.#enabled = false;
    clearTimeout(this.#errorTimer);
    clearTimeout(this.#resumeTimer);
    this.dispatchEvent(new Event('online')); // ปลุกงานที่รอสายอยู่ให้เลิก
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
      for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
        if (!(await this.#writable())) return false;
        const next = nextId ? this.queue.list.find((item) => item.id === nextId) : this.queue.list[0];
        if (nextId && !next) return false;
        try {
          await update(this.room, transition(this.current, next, { result, reason, volume: this.volume }));
        } catch (error) {
          // เพลงถัดไปอาจเพิ่งถูกลบ หรือสายเพิ่งกลับและยังไม่ได้สิทธิ์จอหลักคืน
          if (!isDenied(error)) throw error;
          await new Promise((resolve) => { setTimeout(resolve, 300 * (attempt + 1)); });
          if (await this.#catchUp()) return true;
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

  /** การเขียนก่อนสายหลุดอาจสำเร็จแล้วโดยเราไม่รู้ ถ้าห้องไปเพลงใหม่แล้วให้ตามไป */
  async #catchUp() {
    if (!(await this.#writable())) return false;
    const saved = (await get(child(this.room, 'player'))).val();
    if ((saved?.itemId ?? null) === (this.current?.id ?? null)) return false;
    await this.#enter(saved?.itemId ? { ...saved, id: saved.itemId } : null);
    return true;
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

  async #enter(next) {
    this.current = next ? { id: next.id, ...pickSong(next) } : null;
    this.state = next ? 'playing' : 'idle';
    this.#changed();
    if (next) await this.#load(0, true);
    else this.player.stop();
  }

  async #load(start, autoplay) {
    this.#lastPosition = start;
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
    // เน็ตหลุดไม่ใช่วิดีโอเสีย #resume จะโหลดเพลงเดิมให้ใหม่
    if (!this.#online) return;
    const song = this.current;
    this.dispatchEvent(new CustomEvent('problem', { detail: { song, reason } }));
    clearTimeout(this.#errorTimer);
    this.#errorTimer = setTimeout(() => {
      if (this.#online && this.current?.id === song.id) this.advance('error', { reason });
    }, ERROR_PAUSE);
  }

  #setState(state) {
    if (!this.#enabled || !this.current) return;
    this.state = state;
    this.#changed();
    this.#report();
  }

  #report(position = this.state === 'stopped' ? 0 : this.player.position) {
    if (!this.#enabled || !this.#online || !this.current || this.#advancing) return;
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
