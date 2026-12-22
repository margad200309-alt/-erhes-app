// Эрхэс — нэвтэрсэн захиалагчид мэдэгдэл илгээх Supabase Edge Function ("web-push").
// Нууц түлхүүр энд байхгүй: өгөгдлийн сан хадгалж, илгээх бүрд дамжуулна.
//   GET  ?gen=1  → шинэ түлхүүрийн хос үүсгэнэ (өгөгдлийн сан нэг л удаа дуудна)
//   POST { vapid:{publicKey,privateKey}, subs:[...], title, body, order }
import webpush from 'npm:web-push@3.6.7';

const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
// Зөвхөн хөтчүүдийн албан ёсны мэдэгдлийн сервер рүү илгээнэ
const ALLOWED = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|google\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;

Deno.serve(async (req) => {
  if (req.method === 'GET') {
    return new URL(req.url).searchParams.get('gen') ? json(webpush.generateVAPIDKeys()) : json({ ok: true });
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const { vapid, subs, title, body, order } = await req.json();
    if (!vapid?.publicKey || !vapid?.privateKey || !Array.isArray(subs)) return json({ error: 'bad request' }, 400);
    webpush.setVapidDetails('https://margad200309-alt.github.io/-erhes-app/web/', vapid.publicKey, vapid.privateKey);
    const payload = JSON.stringify({ title, body, order });
    const sent = await Promise.all(subs.slice(0, 5).filter((s) => ALLOWED.test(String(s?.endpoint))).map((s) =>
      webpush.sendNotification(s, payload, { TTL: 86400, urgency: 'high' })
        .then((r: { statusCode: number }) => r.statusCode)
        .catch((e: { statusCode?: number }) => e?.statusCode || 0)));
    return json({ sent });
  } catch (_) {
    return json({ error: 'failed' }, 500);
  }
});
