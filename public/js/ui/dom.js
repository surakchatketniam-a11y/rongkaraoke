/** สร้าง element ข้อความใส่ผ่าน textContent เท่านั้น */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** ปุ่มของเพลง action ใช้บอกว่ากดปุ่มไหน label คือคำอ่านเต็มสำหรับโปรแกรมอ่านหน้าจอ */
export function actionButton(text, action, label, primary = false) {
  const button = el('button', primary ? 'button primary' : 'button', text);
  button.type = 'button';
  button.dataset.action = action;
  button.setAttribute('aria-label', label);
  return button;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
