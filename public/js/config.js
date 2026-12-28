// ค่าเชื่อมต่อ Firebase ค่าเหล่านี้ไม่ใช่ความลับ สิทธิ์คุมด้วย database.rules.json
const live = {
  apiKey: 'AIzaSyAWyE96IFyAFC4h86nJm3SIrs9Bn3iGBYY',
  authDomain: 'rongkaraoke.firebaseapp.com',
  databaseURL: 'https://rongkaraoke-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'rongkaraoke',
  appId: '1:1048608057761:web:1785926f6e2a875cbec3e0',
};

// ในเครื่องใช้ emulator กับโปรเจกต์สมมติ การทดสอบจึงไม่แตะข้อมูลจริง
const local = {
  apiKey: 'demo-key',
  projectId: 'demo-karaoke',
  databaseURL: 'https://demo-karaoke-default-rtdb.firebaseio.com',
};

export const useEmulator = ['localhost', '127.0.0.1'].includes(location.hostname);
export const firebaseConfig = useEmulator ? local : live;
export const emulator = { host: '127.0.0.1', authPort: 9171, databasePort: 9170 };
