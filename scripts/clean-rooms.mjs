// ลบห้องหมดอายุในฐานข้อมูลจริง: npm run clean ดูจำนวนก่อน, npm run clean -- --delete ลบจริง
// ใช้บัญชีที่ล็อกอิน Firebase CLI ไว้ เติม --account <อีเมล> ได้
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DAY, ROOM_DELETED_AFTER } from '../public/js/limits.js';

const args = process.argv.slice(2);
const extra = args.filter((arg) => arg !== '--delete');
const folder = mkdtempSync(join(tmpdir(), 'rooms-'));
const file = join(folder, 'data.json');

function firebase(...command) {
  const line = ['firebase', ...command, ...extra].map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(' ');
  const { status } = spawnSync(line, { shell: true, stdio: ['ignore', 'inherit', 'inherit'] });
  if (status) throw new Error('Firebase CLI ทำงานไม่สำเร็จ');
}

try {
  firebase('database:get', '/rooms', '--output', file);
  const rooms = Object.entries(JSON.parse(readFileSync(file, 'utf8')) ?? {});
  const expired = rooms.filter(([, room]) => !(Date.now() - room.meta?.createdAt < ROOM_DELETED_AFTER));
  console.log(`มี ${rooms.length} ห้อง หมดอายุ ${expired.length} ห้อง`);
  if (expired.length && args.includes('--delete')) {
    writeFileSync(file, JSON.stringify(Object.fromEntries(expired.flatMap(([code, room]) => [
      [`rooms/${code}`, null],
      [`hostKeys/${code}`, null],
      [`created/${Math.floor((room.meta?.createdAt ?? 0) / DAY)}/rooms/${code}`, null],
    ]))));
    firebase('database:update', '/', file, '--force');
    console.log('ลบแล้ว');
  } else if (expired.length) {
    console.log('ยังไม่ได้ลบ เติม -- --delete เพื่อลบ');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
