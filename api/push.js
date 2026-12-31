import webpush from "web-push";
const URL_ = "https://xpuscchljkbcmfmulyeg.supabase.co/rest/v1/";
const PUB = "sb_publishable_l-Nvv017Uw-rzBl-0QkdtA_iroWJZtw";
const MEETS = [[0,"06:00","మొదటి ఆరాధన","1st Service"],[0,"10:00","రెండవ ఆరాధన","2nd Service"],[0,"18:00","మూడవ ఆరాధన","3rd Service"],[3,"10:00","స్త్రీల ప్రార్థన","Women's Prayer"],[5,"10:00","ఉపవాస ప్రార్థన","Fasting Prayer"],[6,"18:00","యవ్వనస్థుల కూడిక","Youth Meet"]].map(([day,time,te,en]) => ({ day, time, te, en }));

async function run(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const secret = process.env.SUPABASE_SECRET_KEY;
  const db = (path, opt = {}) => fetch(URL_ + path, { ...opt, headers: { apikey: secret, ...opt.headers } });
  const settings = (await (await db("app_settings?id=eq.1&select=data")).json())[0]?.data || {};
  const cron = !!process.env.CRON_SECRET && req.headers["x-cron-secret"] === process.env.CRON_SECRET;
  let messages = [];
  if (cron) {
    const now = new Date(Date.now() + 19800000);
    const minute = now.getUTCDay() * 1440 + now.getUTCHours() * 60 + now.getUTCMinutes();
    for (const m of settings.meets || MEETS) {
      const [h, mi] = m.time.split(":").map(Number);
      const wait = ((m.day * 1440 + h * 60 + mi - minute) % 10080 + 10080) % 10080;
      for (const before of [60, 30, 5]) if (wait <= before && wait > before - 5)
        messages.push({ te: ["🙏 " + m.te, `ఇంకా ${before} నిమిషాల్లో`], en: ["🙏 " + (m.en || m.te), `Starts in ${before} minutes`] });
    }
    const t = minute % 1440;
    if (t >= 540 && t < 545 && settings.verse_te)
      messages.push({ te: ["📖 నేటి వాక్యం", settings.verse_te], en: ["📖 Today's verse", settings.verse_en || settings.verse_te] });
  } else {
    const r = await fetch(URL_ + "admins?select=user_id", { headers: { apikey: PUB, Authorization: req.headers.authorization || "" } });
    const rows = r.ok ? await r.json() : [];
    if (!rows.length) return res.status(401).json({ error: "not admin" });
    const { title, body } = req.body || {};
    if (!title) return res.status(400).json({ error: "title" });
    messages.push({ te: [title, body || ""], en: [title, body || ""] });
  }
  if (!messages.length) return res.json({ sent: 0 });
  webpush.setVapidDetails("mailto:yesukrupaministries7@gmail.com", settings.vapid_public, process.env.VAPID_PRIVATE_KEY);
  const subs = await (await db("push_subs?select=endpoint,sub,lang")).json();
  if (!Array.isArray(subs)) throw new Error("push_subs: " + subs.message);
  let sent = 0, failed = "";
  await Promise.all(subs.flatMap(s => messages.map(async m => {
    const [title, body] = m[s.lang === "en" ? "en" : "te"];
    try { await webpush.sendNotification(s.sub, JSON.stringify({ title, body }), { TTL: 3600 }); sent++; }
    catch (e) { failed = e.statusCode || e.message; if (e.statusCode === 404 || e.statusCode === 410) await db("push_subs?endpoint=eq." + encodeURIComponent(s.endpoint), { method: "DELETE" }); }
  })));
  res.json({ sent, phones: subs.length, failed });
}

export default async function handler(req, res) {
  const missing = ["VAPID_PRIVATE_KEY", "SUPABASE_SECRET_KEY", "CRON_SECRET"].filter(k => !process.env[k]);
  if (missing.length) return res.status(500).json({ error: "missing " + missing.join(", ") });
  try { await run(req, res); } catch (e) { res.status(500).json({ error: String(e.body || e.message) }); }
}
