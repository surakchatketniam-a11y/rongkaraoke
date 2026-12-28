// แยกชื่อเพลงกับศิลปินจากชื่อคลิปคาราโอเกะ
const KARAOKE = /คาราโอเกะ|karaoke|kamioke/i;
const COLLECTION = /รวมเพลง|เมดเล่ย์|medley|non-?stop|ต่อเนื่อง|teaser|ตัวอย่าง|มีเสียงร้อง/i;
const OTHER_KEY = /คีย์\s*(?:ผู้)?(?:หญิง|ชาย)|(?:ลด|เพิ่ม)คีย์/i;
// คำกำกับของค่ายที่ไม่ใช่ชื่อเพลงหรือศิลปิน
const LABEL = /ลิขสิทธิ์.*$|\(ศิลปินแห่งชาติ\)|\([^)]*GMM GRAMMY\)|\(RS Unplugged\)|\(The Next\)|\s+(?:Original|Live Ver\.?)\s*$/gi;

const tidy = (text) => text.replace(/\s+/g, ' ').replace(/^[\s\-:|♬]+|[\s\-:|]+$/g, '');

// ท้ายชื่อเพลงที่บอกรุ่นหรือคีย์ของคลิป
const SUFFIX = /[\s.]*(?:new|คีย์\s*[A-G][b#]?m?)\s*$/;

/** ชื่อคลิปที่ไม่มีขีดคั่น เช่น "ดาวเรืองดาวโรย พุ่มพวง ดวงจันทร์" แยกได้เมื่อลงท้ายด้วยศิลปินที่รู้จัก */
function splitByArtist(text, artists) {
  const plain = tidy(text.replace(/\(([^)]*)\)\s*$/, ' $1 '));
  const artist = artists.filter((name) => name.length >= 4 && plain.toLowerCase().endsWith(` ${name.toLowerCase()}`))
    .sort((a, b) => b.length - a.length)[0];
  return artist ? [plain.slice(0, -artist.length), artist] : null;
}

/** คืน { title, artist, alt } หรือ null ถ้าไม่ใช่คาราโอเกะเพลงเดียวหรือแยกไม่ออก alt คือชื่อเพลงแบบอักษรโรมัน
 * artistFirst ใช้กับช่องที่เขียนศิลปินก่อนชื่อเพลง colon กับช่องที่คั่นด้วย : artists คือศิลปินที่รู้จัก */
export function parseTitle(raw, { artistFirst = false, colon = false, artists = [] } = {}) {
  if (!KARAOKE.test(raw) || COLLECTION.test(raw) || OTHER_KEY.test(raw)) return null;
  const text = raw.normalize('NFC')
    .replace(/[–—]/g, '-')
    .replace(/\[[^\]]*\]|【[^】]*】/g, ' ')
    .replace(/(?:official)?\s*karaoke\s*\]/gi, ' ')
    .replace(/\s*\|.*$/, '')
    .replace(/#\S+|["“”]/g, ' ')
    .replace(/\([^)]*(?:คาราโอเกะ|karaoke)[^)]*\)/gi, ' ')
    .replace(/คาราโอเกะ|karaoke/gi, ' ')
    .replace(/\s+official\s*\]|\[[^\]]*$/gi, ' ');

  const dash = text.lastIndexOf(' - ');
  const cut = dash >= 0 ? dash : text.lastIndexOf(' : ');
  const parts = colon && text.includes(':') ? text.split(/:(.*)/, 2)
    : cut < 0 ? splitByArtist(text, artists) : [text.slice(0, cut), text.slice(cut + 3)];
  if (!parts) return null;
  if (artistFirst) parts.reverse();

  let alt = '';
  const title = tidy(parts[0].replace(LABEL, ' ').replace(SUFFIX, '').replace(/\(([^)]*)\)/g, (whole, inner) => {
    if (!/[a-z]/i.test(inner) || /[ก-๙]/.test(inner)) return whole;
    alt = tidy(inner.replace(/-/g, ' '));
    return ' ';
  }));
  const artist = tidy(parts[1].replace(LABEL, ' '))
    .replace(/\s+([,:])\s+/g, (_, mark) => (mark === ',' ? ', ' : ' & '));
  if (!title || !artist || artist.startsWith('คีย์') || title.length > 200 || artist.length > 100) return null;
  return { title, artist, ...(alt ? { alt } : {}) };
}
