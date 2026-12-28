// อายุข้อมูล ข้อมูลจาก YouTube เก็บได้ไม่เกิน 30 วัน: คลัง 21 วัน + ห้อง 9 วัน (ครบ 8 วันแล้วรอจนสิ้นวันจึงลบ)
export const DAY = 86_400_000;

export const ROOM_DAYS = 7;
/** เข้าห้องได้ถึงเวลานี้ */
export const ROOM_OPEN_FOR = ROOM_DAYS * DAY;
/** หลังจากนี้อ่านหรือเขียนไม่ได้และถูกลบ เผื่อหนึ่งวันให้งานที่กำลังร้องอยู่ ค่านี้ต้องตรงกับ database.rules.json */
export const ROOM_DELETED_AFTER = (ROOM_DAYS + 1) * DAY;
export const LIBRARY_LASTS = 21 * DAY;
