// จุดเดียวที่โหลด Firebase SDK ไฟล์อื่นนำเข้าฟังก์ชันจากที่นี่
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  connectAuthEmulator, getAuth, signInAnonymously, signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  connectDatabaseEmulator, getDatabase, goOffline, goOnline, onValue, ref,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
import { emulator, firebaseConfig, useEmulator } from './config.js';

export {
  child, get, goOffline, onChildAdded, onDisconnect, onValue, push, ref, remove, runTransaction,
  serverTimestamp, set, update,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
export const db = getDatabase(app);

if (useEmulator) {
  connectAuthEmulator(auth, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
  connectDatabaseEmulator(db, emulator.host, emulator.databasePort);
}

let clockOffset = 0;
onValue(ref(db, '.info/serverTimeOffset'), (snap) => { clockOffset = snap.val() ?? 0; });

// Firebase เว้นช่วงลองใหม่นานขึ้นเรื่อย ๆ จนถึงหลายนาที จึงเริ่มนับใหม่ให้เมื่อยังต่อไม่ติด
const RETRY_EVERY = 15_000;
let retryTimer = 0;
onValue(ref(db, '.info/connected'), (snap) => {
  clearInterval(retryTimer);
  if (!snap.val()) retryTimer = setInterval(() => { goOffline(db); goOnline(db); }, RETRY_EVERY);
});

/** เวลาเซิร์ฟเวอร์โดยประมาณ (มิลลิวินาที) */
export const serverNow = () => Date.now() + clockOffset;

// เซิร์ฟเวอร์ไม่รับล็อกอินนี้แล้ว เช่น บัญชีถูกลบ หรือเปิด emulator ใหม่
const DEAD_LOGIN = ['auth/invalid-refresh-token', 'auth/invalid-user-token', 'auth/user-token-expired'];

/** ออกจากล็อกอินที่จำไว้ถ้าใช้ไม่ได้แล้ว ไม่อย่างนั้นฐานข้อมูลจะรอ token ไม่สิ้นสุด */
async function dropDeadLogin() {
  try {
    await auth.currentUser?.getIdToken(); // เรียกเครือข่ายเฉพาะเมื่อ token หมดอายุ
  } catch (error) {
    if (!DEAD_LOGIN.includes(error.code)) throw error;
    await signOut(auth); // ต้องออกก่อน signInAnonymously จึงจะสร้างผู้ใช้ใหม่
  }
}

/** ล็อกอินนิรนามและคืน uid */
export async function signIn() {
  await auth.authStateReady();
  await dropDeadLogin();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  return user.uid;
}

/** ฐานข้อมูลปฏิเสธเพราะกติกาหรือไม่ */
export const isDenied = (error) => /permission[_ ]denied/i.test(`${error?.code} ${error?.message}`);
