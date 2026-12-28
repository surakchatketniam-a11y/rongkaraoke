// จุดเดียวที่โหลด Firebase SDK ไฟล์อื่นนำเข้าฟังก์ชันจากที่นี่
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  connectAuthEmulator, getAuth, signInAnonymously,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  connectDatabaseEmulator, getDatabase, onValue, ref,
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

/** เวลาเซิร์ฟเวอร์โดยประมาณ (มิลลิวินาที) */
export const serverNow = () => Date.now() + clockOffset;

/** ล็อกอินนิรนามและคืน uid */
export async function signIn() {
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  return user.uid;
}

/** ฐานข้อมูลปฏิเสธเพราะกติกาหรือไม่ */
export const isDenied = (error) => /permission[_ ]denied/i.test(`${error?.code} ${error?.message}`);
