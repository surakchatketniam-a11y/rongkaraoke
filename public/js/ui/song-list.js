// คลังเพลง: ช่องค้นหา ปุ่มหมวด และรายการเพลง ใช้ร่วมกันทั้งจอหลักและรีโมท
import { loadLibrary } from '../library.js';
import { createSearch } from '../song-search.js';
import { actionButton, el } from './dom.js';

const $ = (id) => document.getElementById(id);
const PAGE = 30;
const ALL = '';

function songRow(song) {
  const li = el('li');
  const text = el('div', 'song-text');
  text.append(el('div', 'song-title', song.title), el('div', 'song-detail'));
  const actions = el('div', 'song-actions');
  actions.append(
    actionButton('จอง', 'end', `จอง ${song.title}`, true),
    actionButton('แทรกคิว', 'next', `แทรก ${song.title} เป็นเพลงถัดไป`),
    actionButton('เล่นเลย', 'now', `เล่น ${song.title} เลย`),
  );
  li.append(text, actions);
  return li;
}

/** onPick(song, where) คืนฟังก์ชันสำหรับแสดงว่าเพลงไหนอยู่ในคิวแล้ว */
export async function mountSongList(onPick) {
  let library = { categories: [], songs: [] };
  try {
    library = await loadLibrary();
  } catch (error) {
    console.error(error);
    $('song-result').textContent = 'โหลดคลังเพลงไม่ได้ ยังจองจากลิงก์ YouTube ได้';
    $('search').disabled = true;
    return () => {};
  }
  const search = createSearch(library.songs);
  const shown = new Map(); // แถว -> เพลง
  let category = ALL;
  let matches = library.songs;
  let queued = new Set();

  const mark = (row, { artist, videoId }) => {
    row.querySelector('.song-detail').textContent = queued.has(videoId) ? `${artist} · อยู่ในคิวแล้ว` : artist;
  };

  function showMore() {
    for (const song of matches.slice(shown.size, shown.size + PAGE)) {
      const row = songRow(song);
      shown.set(row, song);
      mark(row, song);
      $('songs').append(row);
    }
    $('more-songs').hidden = shown.size >= matches.length;
  }

  function show() {
    const query = $('search').value.trim();
    matches = query ? search(query)
      : library.songs.filter((song) => category === ALL || song.categories.includes(category));
    $('song-result').textContent = !query ? ''
      : matches.length ? `พบ ${matches.length} เพลง` : 'ไม่พบเพลงนี้ ลองพิมพ์ให้สั้นลง หรือจองจากลิงก์ YouTube';
    // ระหว่างค้นให้เห็นผลทันที ช่องวางลิงก์กลับมาเมื่อหาไม่พบ
    $('link-box').hidden = Boolean(query) && matches.length > 0;
    for (const chip of $('categories').children) {
      chip.setAttribute('aria-pressed', String(!query && chip.dataset.key === category));
    }
    shown.clear();
    $('songs').replaceChildren();
    showMore();
  }

  for (const { key, name } of [{ key: ALL, name: 'ทั้งหมด' }, ...library.categories]) {
    const chip = el('button', 'chip', name);
    chip.type = 'button';
    chip.dataset.key = key;
    $('categories').append(chip);
  }
  $('categories').addEventListener('click', (event) => {
    const chip = event.target.closest('button');
    if (!chip) return;
    category = chip.dataset.key;
    $('search').value = '';
    show();
  });
  // คำค้นค้นทั้งคลังเสมอ ไม่จำกัดหมวดที่เลือกไว้
  $('search').addEventListener('input', show);
  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    $('search').blur(); // ปิดแป้นพิมพ์มือถือให้เห็นผล
  });
  $('more-songs').addEventListener('click', showMore);
  $('songs').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (button) onPick(shown.get(button.closest('li')), button.dataset.action);
  });
  show();

  return (videoIds) => {
    queued = videoIds;
    shown.forEach((song, row) => mark(row, song));
  };
}
