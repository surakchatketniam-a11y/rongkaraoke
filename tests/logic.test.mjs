import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { orderForEnd, orderForMove, orderForNext, respace, sortQueue } from '../public/js/queue-order.js';
import { makeRoomCode, parseRoomCode, roomFromPath } from '../public/js/room-code.js';
import { parseVideoId } from '../public/js/youtube-link.js';

const ID = 'niukZCvB67I';
const list = sortQueue({ c: { order: 3000 }, a: { order: 1000 }, b: { order: 2000 } });
const reorder = (id, index) => {
  const order = orderForMove(list, id, index);
  return sortQueue(Object.fromEntries(list.map((i) => [i.id, { order: i.id === id ? order : i.order }]))).map((i) => i.id).join('');
};

test('อ่าน videoId จากลิงก์หลายแบบ', () => {
  for (const link of [
    ID, ` ${ID} `, `https://www.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?pp=x&v=${ID}&t=5`,
    `https://youtu.be/${ID}?si=abc`, `youtu.be/${ID}`, `https://www.youtube.com/live/${ID}`,
    `https://youtube.com/shorts/${ID}`, `https://music.youtube.com/watch?v=${ID}`,
  ]) assert.equal(parseVideoId(link), ID, link);
});

test('ปฏิเสธลิงก์ที่ไม่ใช่วิดีโอ YouTube', () => {
  for (const link of ['', 'สวัสดี', 'https://example.com/watch?v=' + ID, 'https://youtube.com/watch?v=short',
    'https://youtube.com.evil.test/watch?v=' + ID, 'https://www.youtube.com/@gmmkaraoke']) {
    assert.equal(parseVideoId(link), null, link);
  }
});

test('รหัสห้อง', () => {
  for (let i = 0; i < 500; i += 1) assert.ok(parseRoomCode(makeRoomCode()));
  assert.equal(parseRoomCode(' abc-234 '), 'ABC234');
  assert.equal(parseRoomCode('ABC0I1'), null);
  assert.equal(roomFromPath('/r/ABC234'), 'ABC234');
  assert.equal(roomFromPath('/'), null);
});

test('ลำดับคิว', () => {
  assert.equal(list.map((i) => i.id).join(''), 'abc');
  assert.ok(orderForEnd(list) > 3000);
  assert.ok(orderForNext(list) < 1000);
  assert.equal(orderForEnd([]), orderForNext([]));
  assert.equal(sortQueue({ y: { order: 1 }, x: { order: 1 } })[0].id, 'x');
});

test('ย้ายลำดับ', () => {
  assert.equal(reorder('c', 0), 'cab');
  assert.equal(reorder('c', 1), 'acb');
  assert.equal(reorder('a', 1), 'bac');
  assert.equal(reorder('a', 2), 'bca');
  assert.equal(orderForMove(list, 'a', 0), null);
  assert.equal(orderForMove(list, 'a', 3), null);
});

test('จัดเลขใหม่เมื่อช่องว่างหมด', () => {
  const tight = sortQueue({ a: { order: 1 }, b: { order: 1 }, c: { order: 2 } });
  assert.equal(orderForMove(tight, 'c', 1), null);
  assert.deepEqual(respace(tight, 'c', 1), { a: 1000, c: 2000, b: 3000 });
});

test('songs.json ใช้ได้กับ rules', async () => {
  const songs = JSON.parse(await readFile(new URL('../public/data/songs.json', import.meta.url)));
  assert.equal(new Set(songs.map((s) => s.videoId)).size, songs.length);
  for (const song of songs) {
    assert.equal(parseVideoId(song.videoId), song.videoId);
    assert.ok(song.title && song.title.length <= 200 && song.artist.length <= 100);
  }
});
