import { actionButton, el } from './dom.js';

function row(item, index, count) {
  const li = el('li');
  li.dataset.id = item.id;
  const text = el('div', 'song-text');
  text.append(el('div', 'song-title', `${index + 1}. ${item.title}`));
  const parts = [item.artist, item.singer && `ร้องโดย ${item.singer}`].filter(Boolean);
  if (parts.length) {
    const detail = el('div', 'song-detail');
    detail.append(...parts.map((part) => el('span', '', part)));
    text.append(detail);
  }

  const actions = el('div', 'song-actions');
  const up = actionButton('↑', 'up', `เลื่อน ${item.title} ขึ้น`);
  const down = actionButton('↓', 'down', `เลื่อน ${item.title} ลง`);
  up.disabled = index === 0;
  down.disabled = index === count - 1;
  actions.append(
    up, down,
    actionButton('เล่นเลย', 'play', `เล่น ${item.title} เลย`),
    actionButton('ลบ', 'remove', `ลบ ${item.title} ออกจากคิว`),
  );
  li.append(text, actions);
  return li;
}

/** แสดงคิวและส่งปุ่มที่กดไปที่ onAction(action, id, index) */
export function mountQueueList(container, onAction) {
  container.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const li = button.closest('li');
    onAction(button.dataset.action, li.dataset.id, [...container.children].indexOf(li));
  });

  return (list) => {
    // จำปุ่มที่โฟกัสอยู่ เพราะการวาดใหม่จะทำให้โฟกัสหลุด
    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const key = focused && { id: focused.closest('li').dataset.id, action: focused.dataset.action };
    container.replaceChildren(...list.map((item, index) => row(item, index, list.length)));
    if (key) container.querySelector(`li[data-id="${key.id}"] [data-action="${key.action}"]`)?.focus();
  };
}
