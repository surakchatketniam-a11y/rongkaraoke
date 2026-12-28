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
  const songsPicked = [];
  const singers = new Map(); // ชื่อเพลง -> ศิลปินที่มีแล้ว
  const report = [];
  const artists = categories.flatMap((group) => group.artists);
  for (const { name, channel, limit, category, only, known, artistFirst } of channels) {
    log(`กำลังดึง ${name}`);
    const videos = await youtube.videos(await youtube.uploads(channel));
    const songs = videos.filter(playable)
      .map((video) => ({ video, song: parseTitle(video.snippet.title, { artistFirst, artists: known ? artists : [] }) }))
      .filter(({ song }) => song)
      // ช่องที่มีเพลงภาษาอื่นปน only เก็บเฉพาะศิลปินในหมวดนั้น known เก็บเฉพาะศิลปินที่มีหมวด
      .filter(({ song }) => {
        const found = only || known ? categoriesOf(song.artist, categories) : [];
        return only ? found.includes(only) : !known || found.length > 0;
      })
      .sort((a, b) => Number(b.video.statistics.viewCount ?? 0) - Number(a.video.statistics.viewCount ?? 0));
    let added = 0;
    for (const { video, song } of songs) {
      if (added >= limit) break;
      const title = normalize(song.title);
      const singer = normalize(song.artist);
      const taken = singers.get(title) ?? [];
      // ช่องที่ไม่ใช่ของค่ายสะกดชื่อศิลปินต่างกันบ่อย จึงเทียบแบบเป็นส่วนหนึ่งของกันด้วย
      if (taken.some((name) => name === singer || (known && (name.includes(singer) || singer.includes(name))))) continue;
      singers.set(title, [...taken, singer]);
      const found = only ? [only] : categoriesOf(song.artist, categories);
      if (!found.length && category) found.push(category);
      songsPicked.push({ videoId: video.id, ...song, categories: found });
      added += 1;
    }
    report.push({ name, videos: videos.length, songs: songs.length, added });
  }
  return {
    library: {
      builtAt: now.toISOString(),
      categories: categories.filter(({ key }) => songsPicked.some((song) => song.categories.includes(key)))
        .map(({ key, name }) => ({ key, name })),
      songs: songsPicked,
    },
    report,
  };
}
