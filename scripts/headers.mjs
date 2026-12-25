// web/_headers файлыг үүсгэнэ (Cloudflare-ийн хамгаалалтын тохиргоо).
// HTML доторх <script> хэсэг өөрчлөгдвөл ЗААВАЛ дахин ажиллуулна: node scripts/headers.mjs
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const W=new URL('../web/',import.meta.url),h=s=>`'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const S=new Set(['this.remove()'].map(h)); // зураг ачаалагдаагүй үеийн onerror
for(const f of readdirSync(W).filter(f=>f.endsWith('.html')))
  for(const m of readFileSync(new URL(f,W),'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))S.add(h(m[1]));
const db=readFileSync(new URL('config.js',W),'utf8').match(/SUPABASE_URL:'https:\/\/([^']+)'/)[1];
const human='https://challenges.cloudflare.com',stat='https://static.cloudflareinsights.com';
const csp=[
  "default-src 'self'",
  `script-src 'self' 'unsafe-hashes' ${[...S].join(' ')} ${human} ${stat}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  `connect-src 'self' https://${db} wss://${db} https://cloudflareinsights.com`,
  `frame-src ${human}`,
  "object-src 'none'","base-uri 'self'","form-action 'self'","frame-ancestors 'none'"].join('; ');
const out=`# Хамгаалалтын тохиргоо. Гараар бүү зас: scripts/headers.mjs үүсгэнэ
/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=15552000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=()
`;
const long=out.split('\n').find(l=>l.length>2000);if(long)throw Error('Мөр 2000 тэмдэгтээс урт: Cloudflare хүлээж авахгүй');
writeFileSync(new URL('_headers',W),out);console.log('web/_headers бэлэн,',S.size,'hash, CSP',csp.length,'тэмдэгт');
