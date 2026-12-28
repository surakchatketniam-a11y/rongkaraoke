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

/** ศิลปินนี้มีชื่อตรงกับ names หรือไม่ ชื่อสั้นต้องตรงทั้งชื่อ ชื่อยาวเป็นส่วนหนึ่งของชื่อได้ */
function isOneOf(artist, names) {
  const whole = normalize(artist);
  const people = artist.replace(/\([^)]*\)/g, ' ').split(/\s+(?:feat\.?|ft\.?|x)\s*|[,&/+:]/i).map(normalize);
  return names.map(normalize).some((key) => key === whole || people.includes(key) || (key.length >= 6 && whole.includes(key)));
}

export const categoriesOf = (artist, categories) =>
  categories.filter(({ artists }) => isOneOf(artist, artists)).map(({ key }) => key);

/** ชื่ออื่นของศิลปิน ไทยหรืออังกฤษ เพื่อให้ค้นและจัดหมวดได้ทั้งสองภาษา */
export const otherNames = (artist, aliases) => aliases.filter((names) => isOneOf(artist, names)).flat()
  .filter((name) => !normalize(artist).includes(normalize(name)));

/** คืน { library, report } */
export async function buildLibrary({ youtube, channels, categories, aliases = [], now = new Date(), log = () => {} }) {
  const songsPicked = [];
  const singers = new Map(); // ชื่อเพลง -> ศิลปินที่มีแล้ว
  const report = [];
  const views = new Map(); // ใช้เรียงเท่านั้น ไม่เก็บลงไฟล์
  const artists = categories.flatMap((group) => group.artists);
  const sameArtist = (a, b) => a === b || (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a)));
  const groups = (artist) => categoriesOf([artist, ...otherNames(artist, aliases)].join(', '), categories);
  for (const { name, channel, limit = Infinity, category, only, known, thai, artistFirst, colon } of channels) {
    log(`กำลังดึง ${name}`);
    const videos = await youtube.videos(await youtube.uploads(channel));
    const songs = videos.filter(playable)
      .map((video) => ({ video, song: parseTitle(video.snippet.title, { artistFirst, colon, artists: known ? artists : [] }) }))
      .filter(({ song }) => song)
      // ช่องที่มีเพลงภาษาอื่นปน only เก็บเฉพาะศิลปินในหมวดนั้น known เก็บเฉพาะศิลปินที่มีหมวด
      .filter(({ song }) => {
        const found = only || known ? groups(song.artist) : [];
        return only ? found.includes(only) : !known || found.length > 0;
      })
      .sort((a, b) => Number(b.video.statistics.viewCount ?? 0) - Number(a.video.statistics.viewCount ?? 0));
    let added = 0;
    for (const { video, song } of songs) {
      if (added >= limit) break;
      const title = normalize(song.title);
      const others = otherNames(song.artist, aliases);
      const names = [song.artist, ...others].map(normalize);
      const taken = singers.get(title) ?? [];
      // แต่ละช่องสะกดชื่อศิลปินต่างกันบ่อย จึงเทียบชื่ออื่นและแบบเป็นส่วนหนึ่งของกันด้วย
      if (taken.some((a) => names.some((b) => sameArtist(a, b)))) continue;
      singers.set(title, [...taken, ...names]);
      // ช่องค่ายไทยมีชื่อพ้องกับศิลปินสากล เช่น Pink
      const found = only ? [only] : groups(song.artist).filter((key) => !thai || key !== 'inter');
      if (!found.length && category) found.push(category);
      const alt = [song.alt, ...others].filter(Boolean).join(' ');
      views.set(video.id, Number(video.statistics.viewCount ?? 0));
      songsPicked.push({ videoId: video.id, ...song, ...(alt ? { alt } : {}), categories: found });
      added += 1;
    }
    report.push({ name, videos: videos.length, songs: songs.length, added });
  }
  // เพลงไทยอยู่ก่อนเพลงสากล แล้วเรียงเพลงดังของทุกช่องไว้ก่อน
  const foreign = (song) => Number(song.categories.includes('inter'));
  songsPicked.sort((a, b) => foreign(a) - foreign(b) || views.get(b.videoId) - views.get(a.videoId));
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
