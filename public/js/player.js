// หุ้ม YouTube IFrame Player API ไฟล์นี้ไม่รู้จัก Firebase
const START_TIMEOUT = 6000;

const ERRORS = {
  2: 'ลิงก์วิดีโอไม่ถูกต้อง',
  5: 'เบราว์เซอร์เล่นวิดีโอนี้ไม่ได้',
  100: 'วิดีโอถูกลบหรือตั้งเป็นส่วนตัว',
  101: 'เจ้าของวิดีโอไม่ให้เล่นนอก YouTube',
  150: 'เจ้าของวิดีโอไม่ให้เล่นนอก YouTube',
};

let apiReady;
function loadApi() {
  apiReady ??= new Promise((resolve, reject) => {
    globalThis.onYouTubeIframeAPIReady = () => resolve(globalThis.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { apiReady = undefined; reject(new Error('โหลดเครื่องเล่น YouTube ไม่ได้')); };
    document.head.append(script);
  });
  return apiReady;
}

/**
 * เหตุการณ์: 'playing', 'paused', 'ended', 'blocked' และ 'error' (detail คือเหตุผล)
 */
export class Player extends EventTarget {
  #yt = null;
  #opening = null;
  #startTimer = 0;

  constructor(elementId) {
    super();
    this.elementId = elementId;
  }

  /** เตรียมเครื่องเล่นให้พร้อม เรียกซ้ำได้ */
  open(videoId) {
    this.#opening ??= this.#create(videoId).catch((error) => {
      this.#opening = null;
      throw error;
    });
    return this.#opening;
  }

  async #create(videoId) {
    const YT = await loadApi();
    await new Promise((resolve) => {
      const yt = new YT.Player(this.elementId, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: { playsinline: 1, rel: 0, hl: 'th', origin: location.origin },
        events: {
          onReady: () => { this.#yt = yt; resolve(); },
          onStateChange: ({ data }) => this.#onState(data, YT.PlayerState),
          onError: ({ data }) => this.#onError(data),
          onAutoplayBlocked: () => this.#emit('blocked'),
        },
      });
    });
  }

  async load(videoId, { start = 0, autoplay = true } = {}) {
    await this.open(videoId);
    clearTimeout(this.#startTimer);
    const options = { videoId, startSeconds: start };
    if (!autoplay) {
      this.#yt.cueVideoById(options);
      return;
    }
    this.#yt.loadVideoById(options);
    // บางเบราว์เซอร์ไม่แจ้ง onAutoplayBlocked จึงต้องจับเวลาเอง
    this.#startTimer = setTimeout(() => {
      const { UNSTARTED, CUED } = globalThis.YT.PlayerState;
      if ([UNSTARTED, CUED].includes(this.#yt.getPlayerState())) this.#emit('blocked');
    }, START_TIMEOUT);
  }

  play() { this.#yt?.playVideo(); }
  pause() { this.#yt?.pauseVideo(); }
  seek(seconds) { this.#yt?.seekTo(seconds, true); }
  setVolume(volume) { this.#yt?.setVolume(volume); }

  stop() {
    clearTimeout(this.#startTimer);
    this.#yt?.stopVideo();
  }

  get position() { return this.#yt?.getCurrentTime?.() ?? 0; }
  get duration() { return this.#yt?.getDuration?.() ?? 0; }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  #onState(state, { PLAYING, PAUSED, ENDED }) {
    if (state === PLAYING) {
      clearTimeout(this.#startTimer);
      this.#emit('playing');
    }
    if (state === PAUSED) this.#emit('paused');
    if (state === ENDED) this.#emit('ended');
  }

  #onError(code) {
    clearTimeout(this.#startTimer);
    this.#emit('error', ERRORS[code] ?? `YouTube แจ้งข้อผิดพลาด ${code}`);
  }
}
