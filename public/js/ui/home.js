import { signIn } from '../firebase.js';
import { ROOM_DAYS } from '../limits.js';
import { createRoom, getRoom } from '../room.js';
import { parseRoomCode } from '../room-code.js';

const $ = (id) => document.getElementById(id);

/** ทำงานโดยล็อกปุ่มไว้ และแสดงข้อความถ้าไม่สำเร็จ */
async function run(work) {
  const buttons = document.querySelectorAll('button');
  buttons.forEach((button) => { button.disabled = true; });
  $('message').textContent = '';
  try {
    location.href = await work();
  } catch (error) {
    console.error(error);
    $('message').textContent = error.userMessage ?? 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง';
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

const problem = (userMessage) => Object.assign(new Error(userMessage), { userMessage });

$('create').addEventListener('click', () => run(async () => `/r/${await createRoom(await signIn())}`));

$('join').addEventListener('submit', (event) => {
  event.preventDefault();
  const page = event.submitter?.value ?? '/remote';
  run(async () => {
    const code = parseRoomCode($('code').value);
    if (!code) throw problem('รหัสห้องมี 6 ตัว ไม่มีเลข 0 กับ 1 และไม่มีตัว O กับ I');
    await signIn();
    if (!(await getRoom(code))) throw problem(`ไม่พบห้อง ${code} ตรวจรหัสอีกครั้ง ห้องใช้ได้ ${ROOM_DAYS} วัน`);
    return `/r/${code}${page}`;
  });
});
