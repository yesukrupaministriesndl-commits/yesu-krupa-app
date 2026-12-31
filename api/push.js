import webpush from "web-push";

const URL = "https://xpuscchljkbmcfmulyeg.supabase.co/rest/v1/";
const PUB = "sb_publishable_1-Nvv017Uw-rzb1-OQKdtA_iroWJZtw";
const MEETS = [["0", "06:00", "మొదటి ఆరాధన", "1st Service"], ["0", "10:00", "రెండు ఆరాధన", "2nd Service"], ["0", "18:00", "మూడు ఆరాధన", "3rd Service"]];

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const secret = process.env.SUPABASE_SECRET_KEY;
  const db = (path, opt = {}) => fetch(URL + path, { ...opt, headers: { apikey: secret, ...opt.headers } }).then(r => r.ok ? r.json() : []);
  const settings = (await db("app_settings?id=eq.1&select=data"))[0]?.data || {};
  const cron = !process.env.CRON_SECRET || req.headers["x-cron-secret"] === process.env.CRON_SECRET;
  let messages = [];

  if (cron) {
    const now = new Date(Date.now() + 19800000);
    const minute = now.getUTCDay() * 1440 + now.getUTCHours() * 60 + now.getUTCMinutes();
    for (const m of settings.meets || MEETS) {
      const [day, time, te, en] = m;
      const [h, mil] = time.split(":").map(Number);
      const dayNum = Number(day);
      const wait = ((dayNum * 1440 + h * 60 + mil - minute) % 10080 + 10080) % 10080;
      for (const before of [60, 30, 5]) {
        if (wait <= before && wait > before - 5) {
          messages.push({ te: "[ " + te + " ]" + `${before} నిముషాల్లో`, en: "[ " + en + " ]" + ` Starts in ${before} minutes` });
        }
      }
    }
  } else {
    const r = await fetch(URL + "admins?select=user_id", { headers: { apikey: PUB, Authorization: req.headers.authorization } });
    const rows = r.ok ? await r.json() : [];
    if (!rows.length) return res.status(401).json({ error: "not admin" });
    const { title, body } = req.body || {};
    if (!title) return res.status(400).json({ error: "title" });
    messages.push({ te: title, body: body || "", en: title, body: body || "" });
  }

  const vapidPublic = process.env.VAPID_PUBLIC_KEY || settings.vapid_public;

  if (messages.length) {
    if (!vapidPublic || !process.env.VAPID_PRIVATE_KEY) {
      return res.status(500).json({ error: "Missing VAPID keys" });
    }
    webpush.setVapidDetails("mailto:yesukrupaministries1970@gmail.com", vapidPublic, process.env.VAPID_PRIVATE_KEY);
    const subs = await db("push_subs?select=endpoint,sub,lang");
    let sent = 0;
    await Promise.all(subs.flatMap(s => messages.map(async m => {
      const { title, body } = m.lang === "en" ? { title: m.en, body: m.body } : { title: m.te, body: m.body };
      try {
        await webpush.sendNotification(s.sub, JSON.stringify({ title, body }), { TTL: 3600 });
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await db("push_subs?endpoint=eq." + encodeURIComponent(s.endpoint), { method: "DELETE" });
      }
    })));
  }

  res.json({ sent });
}
