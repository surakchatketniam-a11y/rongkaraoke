// แยกชื่อเพลงกับศิลปินจากชื่อคลิปคาราโอเกะ
const KARAOKE = /คาราโอเกะ|karaoke/i;
const COLLECTION = /รวมเพลง|เมดเล่ย์|medley|non-?stop|ต่อเนื่อง|teaser|ตัวอย่าง|มีเสียงร้อง/i;
// คำกำกับของค่ายที่ไม่ใช่ชื่อเพลงหรือศิลปิน
const LABEL = /ลิขสิทธิ์.*$|\(ศิลปินแห่งชาติ\)|\([^)]*GMM GRAMMY\)|\(RS Unplugged\)|\(The Next\)|\s+(?:Original|Live Ver\.?)\s*$/gi;

const tidy = (text) => text.replace(/\s+/g, ' ').replace(/^[\s\-:|♬]+|[\s\-:|]+$/g, '');

/** คืน { title, artist, alt } หรือ null ถ้าไม่ใช่คาราโอเกะเพลงเดียวหรือแยกไม่ออก alt คือชื่อเพลงแบบอักษรโรมัน */
export function parseTitle(raw) {
  if (!KARAOKE.test(raw) || COLLECTION.test(raw)) return null;
  const text = raw.normalize('NFC')
    .replace(/[–—]/g, '-')
    .replace(/\[[^\]]*\]|【[^】]*】/g, ' ')
    .replace(/\s*\|.*$/, '')
    .replace(/#\S+/g, ' ')
    .replace(/\([^)]*(?:คาราโอเกะ|karaoke)[^)]*\)/gi, ' ')
    .replace(/คาราโอเกะ|karaoke/gi, ' ');

  const dash = text.lastIndexOf(' - ');
  const cut = dash >= 0 ? dash : text.lastIndexOf(' : ');
  if (cut < 0) return null;

  let alt = '';
  const title = tidy(text.slice(0, cut).replace(LABEL, ' ').replace(/\(([^)]*)\)/g, (whole, inner) => {
    if (!/[a-z]/i.test(inner) || /[ก-๙]/.test(inner)) return whole;
    alt = tidy(inner.replace(/-/g, ' '));
    return ' ';
  }));
  const artist = tidy(text.slice(cut + 3).replace(LABEL, ' '))
    .replace(/\s+([,:])\s+/g, (_, mark) => (mark === ',' ? ', ' : ' & '));
  if (!title || !artist || title.length > 200 || artist.length > 100) return null;
  return { title, artist, ...(alt ? { alt } : {}) };
}
