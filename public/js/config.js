// ค่าเชื่อมต่อ Firebase ค่าเหล่านี้ไม่ใช่ความลับ สิทธิ์คุมด้วย database.rules.json
// ก่อนขึ้นใช้งานจริง ให้แทนด้วยค่าจาก Firebase Console
export const firebaseConfig = {
  apiKey: 'demo-key',
  projectId: 'demo-karaoke',
  databaseURL: 'https://demo-karaoke-default-rtdb.firebaseio.com',
};

export const useEmulator = ['localhost', '127.0.0.1'].includes(location.hostname);
export const emulator = { host: '127.0.0.1', authPort: 9171, databasePort: 9170 };
