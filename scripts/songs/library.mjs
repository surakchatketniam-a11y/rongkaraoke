// คัดคลิปเป็นคลังเพลง: เล่นได้ในไทย เพลงเดียว ไม่ซ้ำ และจัดหมวดจากชื่อศิลปิน
import { normalize } from '../../public/js/song-search.js';
import { parseTitle } from './title.mjs';

const COUNTRY = 'TH';
const MIN_SECONDS = 90;
const MAX_SECONDS = 600;

function seconds(iso) {
  const [, h = 0, m = 0, s = 0] = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso) ?? [];
  return h * 3600 + m * 60 + Number(s);
}

function playable({ status, contentDetails }) {
  const { allowed, blocked } = contentDetails.regionRestriction ?? {};
  const length = seconds(contentDetails.duration);
  return status.embeddable && status.privacyStatus === 'public'
    && (!allowed || allowed.includes(COUNTRY)) && !blocked?.includes(COUNTRY)
    && length >= MIN_SECONDS && length <= MAX_SECONDS;
}

/** หมวดของศิลปิน ชื่อสั้นต้องตรงทั้งชื่อ ชื่อยาวเป็นส่วนหนึ่งของชื่อได้ */
export function categoriesOf(artist, categories) {
  const whole = normalize(artist);
  const people = artist.replace(/\([^)]*\)/g, ' ').split(/\s+(?:feat\.?|ft\.?|x)\s*|[,&/+:]/i).map(normalize);
  return categories.filter(({ artists }) => artists.some((name) => {
    const key = normalize(name);
    return people.includes(key) || (key.length >= 6 && whole.includes(key));
  })).map(({ key }) => key);
}

/** คืน { library, report } */
export async function buildLibrary({ youtube, channels, categories, now = new Date(), log = () => {} }) {
  const picked = new Map();
  const report = [];
  for (const { handle, limit, category, only } of channels) {
    log(`กำลังดึง ${handle}`);
    const videos = await youtube.videos(await youtube.uploads(handle));
    const songs = videos.filter(playable)
      .map((video) => ({ video, song: parseTitle(video.snippet.title) }))
      .filter(({ song }) => song)
      // ช่องที่มีเพลงภาษาอื่นปน เก็บเฉพาะศิลปินในหมวดที่กำหนด
      .filter(({ song }) => !only || categoriesOf(song.artist, categories).includes(only))
      .sort((a, b) => Number(b.video.statistics.viewCount ?? 0) - Number(a.video.statistics.viewCount ?? 0));
    let added = 0;
    for (const { video, song } of songs) {
      if (added >= limit) break;
      const same = `${normalize(song.title)}|${normalize(song.artist)}`;
      if (picked.has(same)) continue;
      const found = only ? [only] : categoriesOf(song.artist, categories);
      if (!found.length && category) found.push(category);
      picked.set(same, { videoId: video.id, ...song, categories: found });
      added += 1;
    }
    report.push({ handle, videos: videos.length, songs: songs.length, added });
  }
  const songs = [...picked.values()];
  return {
    library: {
      builtAt: now.toISOString(),
      categories: categories.filter(({ key }) => songs.some((song) => song.categories.includes(key)))
        .map(({ key, name }) => ({ key, name })),
      songs,
    },
    report,
  };
}
