// แถบควบคุมและคีย์ลัดของจอหลัก
import { formatTime } from './dom.js';

const $ = (id) => document.getElementById(id);

export function mountControls(playback, player) {
  let seeking = false;
  let volumeBeforeMute = 100;

  const jump = (seconds) => playback.seek(player.position + seconds);
  const setVolume = (volume) => { playback.setVolume(volume); playback.saveVolume(); };
  const actions = {
    toggle: () => playback.toggle(),
    back: () => jump(-10),
    forward: () => jump(10),
    replay: () => playback.replay(),
    stop: () => playback.stop(),
    skip: () => { if (playback.current) playback.advance('skipped'); },
    fullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen()),
    mute: () => {
      if (playback.volume > 0) volumeBeforeMute = playback.volume;
      setVolume(playback.volume > 0 ? 0 : volumeBeforeMute);
    },
  };
  for (const id of ['toggle', 'back', 'forward', 'replay', 'stop', 'skip', 'fullscreen']) {
    $(id).addEventListener('click', actions[id]);
  }

  $('seek').addEventListener('input', () => { seeking = true; drawTime(Number($('seek').value)); });
  $('seek').addEventListener('change', () => { seeking = false; playback.seek(Number($('seek').value)); });
  $('volume').addEventListener('input', () => playback.setVolume(Number($('volume').value)));
  $('volume').addEventListener('change', () => playback.saveVolume());

  const keys = {
    ' ': 'toggle', k: 'toggle', arrowleft: 'back', arrowright: 'forward',
    r: 'replay', s: 'stop', n: 'skip', f: 'fullscreen', m: 'mute',
  };
  // ใช้ code เพื่อให้คีย์ลัดทำงานเมื่อแป้นพิมพ์เป็นภาษาไทย
  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.closest('input')) return;
    if (event.key === ' ' && event.target.closest('button, summary, a')) return;
    const key = event.code.startsWith('Key') ? event.code.slice(3).toLowerCase() : event.key.toLowerCase();
    if (!keys[key]) return;
    event.preventDefault();
    actions[keys[key]]();
  });

  function drawTime(position) {
    const { duration } = player;
    $('elapsed').textContent = formatTime(position);
    $('remaining').textContent = duration ? `-${formatTime(duration - position)}` : '0:00';
    $('seek').max = Math.floor(duration);
    $('seek').setAttribute('aria-valuetext', formatTime(position));
    if (!seeking) $('seek').value = position;
  }

  function draw() {
    const { state, current, volume } = playback;
    $('toggle').textContent = state === 'playing' ? 'พัก' : 'เล่น';
    for (const id of ['toggle', 'replay', 'skip']) $(id).disabled = !current;
    for (const id of ['back', 'forward', 'seek', 'stop']) $(id).disabled = !current || state === 'stopped';
    $('volume').value = volume;
  }

  playback.addEventListener('change', draw);
  setInterval(() => {
    if (!seeking) drawTime(playback.current && playback.state !== 'stopped' ? player.position : 0);
  }, 500);
  draw();
}
