// Эрхэс — вэб апп (PWA) руу push мэдэгдэл илгээх Supabase Edge Function.
// Нууц түлхүүр энд байхгүй: VAPID түлхүүрийг өгөгдлийн сан хадгалж, илгээх бүрд дамжуулна.
//   GET  ?gen=1  → шинэ VAPID түлхүүр үүсгэж буцаана (өгөгдлийн сан нэг л удаа дуудна)
//   POST { vapid:{publicKey,privateKey}, subs:[subscription], title, body, url }
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') {
    if (new URL(req.url).searchParams.get('gen')) return json(webpush.generateVAPIDKeys());
    return json({ ok: true });
  }
  try {
    const { vapid, subs, title, body, url } = await req.json();
    if (!vapid?.publicKey || !vapid?.privateKey || !Array.isArray(subs)) return json({ error: 'bad request' }, 400);
    webpush.setVapidDetails('https://margad200309-alt.github.io/-erhes-app/', vapid.publicKey, vapid.privateKey);
    const payload = JSON.stringify({ title, body, url });
    const out = await Promise.all(subs.slice(0, 10).map((s: webpush.PushSubscription) =>
      webpush.sendNotification(s, payload, { TTL: 86400, urgency: 'high' })
        .then((r) => ({ endpoint: s.endpoint, status: r.statusCode }))
        .catch((e) => ({ endpoint: s?.endpoint, status: e?.statusCode || 0, error: String(e?.body || e?.message || e) }))));
    return json({ sent: out });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
