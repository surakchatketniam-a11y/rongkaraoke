const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);

/** คืน videoId จากลิงก์ YouTube หรือรหัสวิดีโอ ถ้าอ่านไม่ได้คืน null */
export function parseVideoId(text) {
  const input = text.trim();
  if (ID.test(input)) return input;

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }

  let id = null;
  if (url.hostname === 'youtu.be') {
    id = url.pathname.split('/')[1];
  } else if (HOSTS.has(url.hostname)) {
    const [, kind, value] = url.pathname.split('/');
    id = ['embed', 'live', 'shorts'].includes(kind) ? value : url.searchParams.get('v');
  }
  return ID.test(id ?? '') ? id : null;
}
