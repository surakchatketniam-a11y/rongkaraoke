// เรียก YouTube Data API เฉพาะคำสั่งที่ใช้ครั้งละ 1 หน่วย ไม่ใช้ search.list
const API = 'https://www.googleapis.com/youtube/v3/';
const PAGE = 50;

export class YouTube {
  units = 0;

  constructor(key, fetcher = fetch) {
    this.key = key;
    this.fetch = fetcher;
  }

  async #get(method, params) {
    this.units += 1;
    // ส่งคีย์ใน header เพื่อไม่ให้ติดไปกับ URL ในข้อความผิดพลาด
    const response = await this.fetch(`${API}${method}?${new URLSearchParams(params)}`, {
      headers: { 'X-Goog-Api-Key': this.key },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`YouTube ${method}: ${response.status} ${body.error?.message ?? ''}`);
    return body;
  }

  /** รหัสวิดีโอทั้งหมดที่ช่องลงไว้ name เป็น @ชื่อช่อง หรือรหัสช่อง UC... */
  async uploads(name) {
    const channel = (await this.#get('channels', { part: 'contentDetails', [name.startsWith('@') ? 'forHandle' : 'id']: name })).items?.[0];
    if (!channel) throw new Error(`ไม่พบช่อง ${name}`);
    const ids = [];
    let pageToken;
    do {
      const page = await this.#get('playlistItems', {
        part: 'contentDetails', playlistId: channel.contentDetails.relatedPlaylists.uploads,
        maxResults: PAGE, ...(pageToken ? { pageToken } : {}),
      });
      ids.push(...page.items.map((item) => item.contentDetails.videoId));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return [...new Set(ids)];
  }

  async videos(ids) {
    const found = [];
    for (let i = 0; i < ids.length; i += PAGE) {
      const page = await this.#get('videos', {
        part: 'snippet,contentDetails,status,statistics', id: ids.slice(i, i + PAGE).join(','), maxResults: PAGE,
      });
      found.push(...page.items);
    }
    return found;
  }
}
