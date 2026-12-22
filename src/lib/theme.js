// Өнгө: Эрхэсийн логоноос. Хөх (мазаалай), нарны алтан, цагаан.
export const C = {
  brand: '#1B4475', // холбоос, идэвхтэй төлөв
  brandDark: '#10294D', // логоны хөх: толгой, доод цэс, гарчиг
  brandSoft: '#E7EDF5',
  goldInk: '#10294D', // цайвар дэвсгэр дээрх икон
  canvas: '#E9EDF2', // хэсгүүдийн хоорондох зай
  sand: '#EEF2F7', // тодруулсан дэвсгэр
  sandLine: '#C9D4E2',
  star: '#D89A55', // нарны алтан: үндсэн товч, идэвхтэй
  bg: '#FFFFFF',
  soft: '#F1F4F7',
  card: '#FFFFFF',
  text: '#14181F',
  muted: '#566070',
  line: '#D5DBE3',
  ok: '#17773F',
  okSoft: '#E6F4EC',
  danger: '#C8372D',
  dangerSoft: '#FBEAE8',
};
// Фонт: assets/fonts (гарчиг, үнэ = head)
export const F = { head: 'ErhesHead', text: 'ErhesText', semi: 'ErhesTextSemi', bold: 'ErhesTextBold' };
export const R = { sm: 4, md: 4, lg: 4, pill: 4 };
// Зай: 4-ийн шкал
export const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };
// Текстийн шкал (хэмжээ/мөрийн өндөр/жин) — нэг үүрэгтэй текст нэг хэмжээтэй
export const T = {
  display: { fontFamily: F.head, fontSize: 32, lineHeight: 42 },
  title: { fontFamily: F.head, fontSize: 28, lineHeight: 38 },
  h2: { fontFamily: F.head, fontSize: 23, lineHeight: 32 },
  h3: { fontFamily: F.head, fontSize: 21, lineHeight: 30 },
  body: { fontSize: 16, lineHeight: 22 },
  callout: { fontSize: 15, lineHeight: 20 },
  sub: { fontSize: 14, lineHeight: 20 },
  foot: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
};
// Сүүдэр: үргэлж доош чиглэсэн зөөлөн, хөх өнгөтэй
export const SH = {
  card: { shadowColor: '#10294D', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  chip: { shadowColor: '#10294D', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  float: { shadowColor: '#10294D', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  pop: { shadowColor: '#10294D', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  bar: { shadowColor: '#10294D', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 8 },
};
