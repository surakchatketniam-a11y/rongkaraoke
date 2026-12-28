// คำนวณลำดับคิว ไม่เรียก Firebase จึงทดสอบแยกได้
const STEP = 1000;

/** แปลงข้อมูลคิวเป็นรายการเรียงลำดับ ถ้า order เท่ากันเรียงตาม id */
export function sortQueue(items) {
  return Object.entries(items ?? {})
    .map(([id, item]) => ({ id, ...item }))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

export const orderForEnd = (list) => (list.length ? list.at(-1).order + STEP : STEP);
export const orderForNext = (list) => (list.length ? list[0].order - STEP : STEP);

/**
 * order ใหม่เมื่อย้ายเพลงไปตำแหน่ง toIndex
 * คืน null ถ้าไม่ต้องย้าย หรือช่องว่างระหว่างเพลงหมดแล้ว
 */
export function orderForMove(list, id, toIndex) {
  const from = list.findIndex((item) => item.id === id);
  if (from < 0 || toIndex < 0 || toIndex >= list.length || toIndex === from) return null;

  const others = list.filter((item) => item.id !== id);
  if (toIndex === 0) return orderForNext(others);
  if (toIndex === others.length) return orderForEnd(others);

  const before = others[toIndex - 1].order;
  const after = others[toIndex].order;
  const middle = (before + after) / 2;
  return middle > before && middle < after ? middle : null;
}

/** order ใหม่ของทั้งคิวตามลำดับที่ต้องการ ใช้เมื่อช่องว่างหมด */
export function respace(list, id, toIndex) {
  const moved = list.find((item) => item.id === id);
  const next = list.filter((item) => item.id !== id);
  next.splice(toIndex, 0, moved);
  return Object.fromEntries(next.map((item, index) => [item.id, (index + 1) * STEP]));
}
