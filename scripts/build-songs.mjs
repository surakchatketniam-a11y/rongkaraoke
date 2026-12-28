// สร้างคลังเพลงจากช่องคาราโอเกะบน YouTube: npm run songs
// ต้องมี YOUTUBE_API_KEY ในไฟล์ .env ซึ่งไม่ขึ้น git
import { readFile, rename, writeFile } from 'node:fs/promises';
import { buildLibrary } from './songs/library.mjs';
import { LIBRARY_LASTS } from '../public/js/limits.js';
import { YouTube } from './songs/youtube.mjs';

const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url)));
const output = new URL('../public/data/library.json', import.meta.url);

const key = process.env.YOUTUBE_API_KEY?.trim();
if (!key) {
  console.error('ยังไม่มีคีย์ สร้างไฟล์ .env แล้วใส่บรรทัด YOUTUBE_API_KEY=คีย์ของคุณ');
  process.exit(1);
}

const youtube = new YouTube(key);
try {
  const { library, report } = await buildLibrary({
    youtube, log: console.log, channels: await json('./songs/channels.json'), categories: await json('./songs/categories.json'),
    aliases: await json('./songs/aliases.json'),
  });
  if (!library.songs.length) throw new Error('ไม่ได้เพลงเลย');

  // เขียนไฟล์ชั่วคราวก่อน คลังเดิมจึงไม่เสียถ้าหยุดกลางทาง
  const temporary = new URL('./library.json.tmp', output);
  await writeFile(temporary, JSON.stringify(library));
  await rename(temporary, output);

  console.table(report);
  console.table(library.categories.map(({ key: id, name }) => ({
    หมวด: name, เพลง: library.songs.filter((song) => song.categories.includes(id)).length,
  })));
  const missing = new Map();
  for (const { artist, categories } of library.songs) {
    if (!categories.length) missing.set(artist, (missing.get(artist) ?? 0) + 1);
  }
  const top = [...missing].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([name, count]) => `${name} (${count})`);
  if (top.length) console.log(`\nศิลปินที่ยังไม่มีหมวด เพิ่มได้ใน scripts/songs/categories.json:\n${top.join(', ')}`);
  const due = new Date(Date.parse(library.builtAt) + LIBRARY_LASTS).toLocaleDateString('th-TH');
  console.log(`\nได้ ${library.songs.length} เพลง ใช้ ${youtube.units} หน่วย ต้องสร้างใหม่และนำขึ้นเว็บก่อน ${due} ไม่เช่นนั้นเว็บจะเหลือเพลงใน songs.json`);
} catch (error) {
  console.error(`สร้างคลังเพลงไม่สำเร็จ คลังเดิมยังอยู่: ${error.message}`);
  process.exit(1);
}
