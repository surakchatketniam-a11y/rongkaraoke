// ค้นในคลังเพลง ไม่แตะหน้าเว็บและไม่เรียกเครือข่าย

/** ตัดช่องว่าง วรรคตอน วรรณยุกต์ และการันต์ พิมพ์ตกหล่นเล็กน้อยจึงยังเจอ */
export const normalize = (text) =>
  text.normalize('NFKC').toLowerCase().replace(/[\u0E47-\u0E4E]|[^\p{L}\p{N}\p{M}]/gu, '');

/** คืนฟังก์ชันค้น ทุกคำต้องพบในชื่อเพลงหรือศิลปิน ชื่อเพลงที่ตรงกว่าอยู่ก่อน */
export function createSearch(songs) {
  const index = songs.map((song) => {
    const title = normalize(song.title);
    return { song, title, all: [title, normalize(song.alt ?? ''), normalize(song.artist)].join('|') };
  });
  return (query) => {
    const words = query.split(/\s+/).map(normalize).filter(Boolean);
    if (!words.length) return [];
    const whole = words.join('');
    const rank = ({ title }) => (title === whole ? 0 : title.startsWith(whole) ? 1 : title.includes(whole) ? 2 : 3);
    return index.filter(({ all }) => all.includes(whole) || words.every((word) => all.includes(word)))
      .map((entry) => ({ song: entry.song, rank: rank(entry) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ song }) => song);
  };
}
