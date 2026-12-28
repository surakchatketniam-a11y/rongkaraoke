// โหลดคลังเพลง ใช้ library.json ที่ npm run songs สร้าง ถ้าไม่มีใช้ songs.json ที่คัดเอง
const FILES = ['/data/library.json', '/data/songs.json'];

export async function loadLibrary() {
  let failure;
  for (const file of FILES) {
    try {
      const response = await fetch(file);
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
