// GitHub Pages-д зориулж app.json-ийг зөвхөн build хийх үед түр тохируулна (repo дахь файлыг өөрчлөхгүй).
// BASE_URL жишээ: /erhes-app  (https://<user>.github.io/erhes-app/)
const fs = require('fs');
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const base = (process.env.BASE_URL || '').replace(/\/$/, '');
j.expo.experiments = { ...(j.expo.experiments || {}), baseUrl: base };
j.expo.plugins = j.expo.plugins.map((p) => (p === 'expo-router' ? ['expo-router', { asyncRoutes: { web: false } }] : p));
fs.writeFileSync('app.json', JSON.stringify(j, null, 2));
console.log('baseUrl =', base || '/');
