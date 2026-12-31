const SB = "https://xpuscchljkbcmfmulyeg.supabase.co/rest/v1/app_settings?id=eq.1&select=data";
const KEY = "sb_publishable_l-Nvv017Uw-rzBl-0QkdtA_iroWJZtw";
export default async function handler(req, res) {
  try {
    const rows = await (await fetch(SB, { headers: { apikey: KEY } })).json();
    const ch = rows[0]?.data?.channel || "", key = process.env.YOUTUBE_API_KEY;
    if (!key || !/^UC[\w-]{22}$/.test(ch)) return res.status(400).json({ error: "setup" });
    const api = async (path, q) => {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...q, key })}`);
      if (!r.ok) throw new Error(r.status);
      return r.json();
    };
    let ids = [], pageToken = "";
    for (let i = 0; i < 60; i++) {
      const p = await api("playlistItems", { part: "contentDetails", playlistId: "UU" + ch.slice(2), maxResults: 50, pageToken });
      ids.push(...p.items.map(x => x.contentDetails.videoId));
      if (!(pageToken = p.nextPageToken || "")) break;
    }
    const chunks = [];
    for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
    const pages = await Promise.all(chunks.map(c => api("videos", { part: "snippet,contentDetails,liveStreamingDetails", id: c.join(",") })));
    const videos = pages.flatMap(p => p.items).map(v => ({
      id: v.id, title: v.snippet.title, date: v.snippet.publishedAt.slice(0, 10), live: v.snippet.liveBroadcastContent,
      start: v.liveStreamingDetails?.scheduledStartTime || "", dur: v.contentDetails.duration
    }));
    res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=900");
    res.json({ videos });
  } catch { res.status(502).json({ error: "youtube" }); }
}

