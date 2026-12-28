import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createSearch } from '../public/js/song-search.js';
import { parseVideoId } from '../public/js/youtube-link.js';
import { buildLibrary, categoriesOf, otherNames } from '../scripts/songs/library.mjs';
import { parseTitle } from '../scripts/songs/title.mjs';
import { YouTube } from '../scripts/songs/youtube.mjs';

const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url)));
const categories = await json('../scripts/songs/categories.json');
const aliases = await json('../scripts/songs/aliases.json');

test('แยกชื่อเพลงและศิลปินจากชื่อคลิปของแต่ละช่อง', () => {
  for (const [raw, title, artist, alt] of [
    ['คาราโอเกะ ซมซาน (Som-Sarn) - LOSO [ Original Karaoke ]', 'ซมซาน', 'LOSO', 'Som Sarn'],
    ['คาราโอเกะ กลัวความห่างไกล - โดม จารุวัฒน์ feat.แก้ม วิชญาณี', 'กลัวความห่างไกล', 'โดม จารุวัฒน์ feat.แก้ม วิชญาณี'],
    ['ดอกไม้ให้คุณ - ดนุพล แก้วกาญจน์ (คาราโอเกะซาวด์ดนตรี)', 'ดอกไม้ให้คุณ', 'ดนุพล แก้วกาญจน์'],
    ['ยังจำไว้ - อิทธิ พลางกูร | Karaoke', 'ยังจำไว้', 'อิทธิ พลางกูร'],
    ['สกัดดาวยั่ว : ใบเตย อาร์สยาม [Official Karaoke]', 'สกัดดาวยั่ว', 'ใบเตย อาร์สยาม'],
    ['เมื่อไหร่จะบอก - ETC. x The Parkinson [คาราโอเกะ]', 'เมื่อไหร่จะบอก', 'ETC. x The Parkinson'],
    ['แม่ - ไวพจน์ เพชรสุพรรณ (ศิลปินแห่งชาติ) ลิขสิทธิ์ Rose Media (คาราโอเกะ)', 'แม่', 'ไวพจน์ เพชรสุพรรณ'],
    ['ละลาย - Four : Mod | Karaoke', 'ละลาย', 'Four & Mod'],
    ['คาราโอเกะ เธอคือดวงใจ - ก๊อท จักรพันธ์ Original', 'เธอคือดวงใจ', 'ก๊อท จักรพันธ์'],
    ['DESPERADO - Eagles (HD Karaoke)', 'DESPERADO', 'Eagles'],
  ]) assert.deepEqual(parseTitle(raw), { title, artist, ...(alt ? { alt } : {}) }, raw);
  for (const raw of ['ซมซาน - LOSO [Official MV]', 'รวมเพลงคาราโอเกะ - LOSO', 'คาราโอเกะ เพลง - LOSO (มีเสียงร้อง)', 'คาราโอเกะ ไม่มีชื่อศิลปิน']) {
    assert.equal(parseTitle(raw), null, raw);
  }
});

test('แยกชื่อคลิปที่เขียนศิลปินก่อน หรือไม่มีขีดคั่น', () => {
  assert.deepEqual(parseTitle('POLYCAT - อาวรณ์ | I Want You [Karaoke]', { artistFirst: true }), { title: 'อาวรณ์', artist: 'POLYCAT' });
  const artists = ['พุ่มพวง ดวงจันทร์', 'ดวงจันทร์', 'โมเดิร์นด็อก'];
  assert.deepEqual(parseTitle('♬โลกของผึ้ง  พุ่มพวง ดวงจันทร์ #karaoke #คาราโอเกะ', { artists }), { title: 'โลกของผึ้ง', artist: 'พุ่มพวง ดวงจันทร์' });
  assert.deepEqual(parseTitle('บุษบา คาราโอเกะ ( โมเดิร์นด็อก )', { artists }), { title: 'บุษบา', artist: 'โมเดิร์นด็อก' });
  assert.deepEqual(parseTitle('ขาดเงินnew - ยอดรัก สลักใจ #คาราโอเกะ'), { title: 'ขาดเงิน', artist: 'ยอดรัก สลักใจ' });
  assert.deepEqual(parseTitle('จูบแล้วลา - ฝน ธนสุนทร OFFICIAL KARAOKE]'), { title: 'จูบแล้วลา', artist: 'ฝน ธนสุนทร' });
  assert.equal(parseTitle('โลกของผึ้ง ใครไม่รู้ #คาราโอเกะ', { artists }), null);
  assert.equal(parseTitle('บ่อิน - ก้อง ห้วยไร่ | คีย์ผู้หญิง | คาราโอเกะ'), null);
});

test('จัดหมวดจากศิลปิน ชื่อสั้นต้องตรงทั้งชื่อ', () => {
  assert.deepEqual(categoriesOf('LOSO', categories), ['rock']);
  assert.deepEqual(categoriesOf('โดม จารุวัฒน์ feat.แก้ม วิชญาณี', categories), ['pop']);
  assert.ok(!categoriesOf('Butterfly', categories).includes('rock'));
  assert.deepEqual(categoriesOf('ไม่รู้จัก', categories), []);
});

test('ค้นหาทนวรรณยุกต์ ช่องว่าง และลำดับคำ', () => {
  const songs = [
    { videoId: '1', title: 'รักเธอ', artist: 'ก' }, { videoId: '2', title: 'เธอ', artist: 'COCKTAIL' },
    { videoId: '3', title: 'ซมซาน', artist: 'LOSO', alt: 'Som Sarn' }, { videoId: '4', title: 'น้ำตาฝน', artist: 'ดนุพล แก้วกาญจน์' },
  ];
  const search = createSearch(songs);
  const ids = (query) => search(query).map((song) => song.videoId).join('');
  assert.equal(ids('เธอ'), '21');
  assert.equal(ids('loso ซมซาน'), '3');
  assert.equal(ids('somsarn'), '3');
  assert.equal(ids('นำตา ฝน'), '4');
  assert.equal(ids('แกวกาญจน'), '4');
  assert.equal(ids('  - '), '');
  assert.equal(ids('ไม่มีเพลงนี้'), '');
});

const video = (id, title, views, extra = {}) => ({
  id, snippet: { title }, statistics: { viewCount: String(views) },
  status: { embeddable: true, privacyStatus: 'public', ...extra.status },
  contentDetails: { duration: 'PT4M10S', ...extra.contentDetails },
});

/** YouTube จำลอง แบ่งหน้าและจำกัด 50 รายการเหมือนของจริง */
function fakeYouTube(videos) {
  const calls = [];
  const fetcher = async (url, { headers }) => {
    const { pathname, searchParams } = new URL(url);
    const method = pathname.split('/').pop();
    calls.push(method);
    assert.equal(headers['X-Goog-Api-Key'], 'KEY');
    assert.ok(!url.includes('KEY'));
    const start = Number(searchParams.get('pageToken') ?? 0);
    const ids = searchParams.get('id')?.split(',') ?? [];
    assert.ok(ids.length <= 50);
    return Response.json({
      channels: () => ({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] }),
      playlistItems: () => ({
        items: videos.slice(start, start + 50).map(({ id }) => ({ contentDetails: { videoId: id } })),
        ...(start + 50 < videos.length ? { nextPageToken: String(start + 50) } : {}),
      }),
      videos: () => ({ items: videos.filter(({ id }) => ids.includes(id)) }),
    }[method]());
  };
  return { calls, youtube: new YouTube('KEY', fetcher) };
}

test('สร้างคลัง: คัดคลิปที่เล่นไม่ได้และเพลงซ้ำ แบ่งหน้าครบ', async () => {
  const many = Array.from({ length: 110 }, (_, i) => video(`song${i}`, `คาราโอเกะ เพลง ${i} - LOSO`, i));
  const { calls, youtube } = fakeYouTube([
    ...many,
    video('dupLow', 'คาราโอเกะ ซมซาน - LOSO', 5), video('dupTop', 'คาราโอเกะ ซมซาน - LOSO [ 4K ]', 999),
    video('noEmbed', 'คาราโอเกะ ก - LOSO', 9e6, { status: { embeddable: false } }),
    video('blocked', 'คาราโอเกะ ข - LOSO', 9e6, { contentDetails: { regionRestriction: { blocked: ['TH'] } } }),
    video('abroad', 'คาราโอเกะ ค - LOSO', 9e6, { contentDetails: { regionRestriction: { allowed: ['JP'] } } }),
    video('long', 'คาราโอเกะ ง - LOSO', 9e6, { contentDetails: { duration: 'PT1H2M' } }),
  ]);
  const { library } = await buildLibrary({ youtube, channels: [{ name: 'x', channel: '@x', limit: 100 }], categories });
  assert.equal(library.songs.length, 100);
  assert.equal(library.songs[0].videoId, 'dupTop');
  const ids = library.songs.map((song) => song.videoId);
  for (const id of ['dupLow', 'noEmbed', 'blocked', 'abroad', 'long']) assert.ok(!ids.includes(id), id);
  assert.deepEqual(library.categories, [{ key: 'rock', name: 'ร็อก' }]);
  assert.deepEqual(Object.keys(library.songs[0]).sort(), ['artist', 'categories', 'title', 'videoId']);
  assert.equal(calls.length, youtube.units);
  assert.equal(youtube.units, 7);
});

test('ช่องที่กำหนด only เก็บเฉพาะศิลปินในหมวดนั้น', async () => {
  const { youtube } = fakeYouTube([
    video('en', 'DESPERADO - Eagles (HD Karaoke)', 1), video('ph', 'ANAK - Freddie Aguilar (HD Karaoke)', 9),
  ]);
  const { library } = await buildLibrary({ youtube, channels: [{ name: 'x', channel: '@x', limit: 9, only: 'inter' }], categories });
  assert.deepEqual(library.songs.map((song) => song.videoId), ['en']);
  assert.deepEqual(library.songs[0].categories, ['inter']);
});

test('ช่องที่ทำดนตรีเองไม่เพิ่มเพลงที่มีแล้ว แม้สะกดศิลปินต่างกัน', async () => {
  const { youtube } = fakeYouTube([
    video('a', 'ปะการัง - วงซูซู | คาราโอเกะ', 9), video('b', 'ปะการัง - ซูซู | คาราโอเกะ', 5), video('c', 'ปะการัง - คาราบาว | คาราโอเกะ', 1),
  ]);
  const { library } = await buildLibrary({ youtube, channels: [{ name: 'x', channel: '@x', limit: 9, known: true }], categories });
  assert.deepEqual(library.songs.map((song) => song.videoId), ['a', 'c']);
});

test('ชื่อศิลปินไทยและอังกฤษเป็นคนเดียวกัน ค้นได้ทั้งสองแบบ', async () => {
  assert.deepEqual(otherNames('CLASH', aliases), ['แคลช']);
  assert.deepEqual(otherNames('James Blunt', aliases), []);
  const { youtube } = fakeYouTube([
    video('a', 'หึง : D2B [Official Karaoke]', 5), video('b', 'หึง : ดีทูบี [ Karaoke คาราโอเกะ ]', 4),
    video('c', 'หนุ่มบาว-สาวปาน : คาราบาว - ปาน ธนพร [Official Karaoke]', 3), video('d', 'ผู้หญิงลืมยาก : PINK [Official Karaoke]', 2),
  ]);
  const { library: { songs } } = await buildLibrary({ youtube, channels: [{ name: 'x', channel: '@x', thai: true, colon: true }], categories, aliases });
  assert.deepEqual(songs.map((song) => song.videoId), ['a', 'c', 'd']);
  assert.equal(createSearch(songs)('ดีทูบี').length, 1);
  assert.equal(songs[1].title, 'หนุ่มบาว-สาวปาน');
  assert.deepEqual(songs[2].categories, []);
});

test('คีย์ผิดหรือโควตาหมดต้องหยุด', async () => {
  const youtube = new YouTube('KEY', async () => Response.json({ error: { message: 'quota' } }, { status: 403 }));
  await assert.rejects(youtube.uploads('@x'), /403 quota/);
});

test('songs.json ใช้ได้กับ rules', async () => {
  const { songs, categories: groups } = await json('../public/data/songs.json');
  assert.equal(new Set(songs.map((s) => s.videoId)).size, songs.length);
  for (const song of songs) {
    assert.equal(parseVideoId(song.videoId), song.videoId);
    assert.ok(song.title && song.title.length <= 200 && song.artist.length <= 100);
    assert.ok(song.categories.every((key) => groups.some((group) => group.key === key)));
  }
});
