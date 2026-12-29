// QR และลิงก์สำหรับชวนเพื่อนเข้ารีโมท สร้างในเครื่อง ไม่ส่งรหัสห้องออกไปที่อื่น
import qrcode from '../../vendor/qrcode.js';

const QUIET = 4;
const SVG = 'http://www.w3.org/2000/svg';

export function qrSvg(text, label = 'QR สำหรับจองเพลงจากมือถือ') {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (code.isDark(row, col)) path += `M${col + QUIET} ${row + QUIET}h1v1h-1z`;
    }
  }
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${count + QUIET * 2} ${count + QUIET * 2}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

/** ปุ่มเปิดปิด คืนสถานะไว้ใน aria-expanded */
function mountToggle(button, onToggle = () => {}) {
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    onToggle(open);
  });
}

/** ใส่ QR ในทุกจุดที่มี data-qr และทำให้ปุ่มในหัวแผงจองทำงาน ปุ่มตั้งค่ามีเฉพาะเจ้าของห้อง */
export function mountInvite(room, isHost, onStatus) {
  const link = `${location.origin}/r/${room}/remote`;
  document.querySelectorAll('[data-qr]').forEach((box) => box.replaceChildren(qrSvg(link)));
  mountToggle(document.getElementById('zoom-qr'));
  const settings = document.getElementById('open-settings');
  settings.hidden = !isHost;
  mountToggle(settings, (open) => { document.getElementById('settings').hidden = !open; });
  document.getElementById('copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link);
      onStatus('คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย');
    } catch {
      onStatus(`คัดลอกไม่ได้ ใช้ลิงก์นี้แทน ${link}`);
    }
  });
}
