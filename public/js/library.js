// โหลดคลังเพลง ใช้ library.json ที่ npm run songs สร้าง ถ้าไม่มีใช้ songs.json ที่คัดเอง
const FILES = ['/data/library.json', '/data/songs.json'];

import { LIBRARY_LASTS } from './limits.js';

export async function loadLibrary() {
  let failure;
  for (const file of FILES) {
    try {
      const response = await fetch(file);
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      const library = await response.json();
      // ข้อมูลจาก YouTube ที่เก่าเกินกำหนดต้องเลิกใช้จนกว่าจะสร้างใหม่
      if (Date.now() - Date.parse(library.builtAt) > LIBRARY_LASTS) throw new Error(`${file}: เกินกำหนด`);
      return library;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
