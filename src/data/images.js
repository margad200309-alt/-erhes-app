// Хоолны зургууд аппын дотор (assets/menu/<id>.jpg). Интернэтгүй үед ч харагдана.
// Supabase-д шинээр нэмсэн хоолны зураг энд байхгүй бол img талбарын URL-ийг ашиглана.
const IMG = {
  1: require('../../assets/menu/1.jpg'),
  2: require('../../assets/menu/2.jpg'),
  3: require('../../assets/menu/3.jpg'),
  4: require('../../assets/menu/4.jpg'),
  5: require('../../assets/menu/5.jpg'),
  6: require('../../assets/menu/6.jpg'),
  7: require('../../assets/menu/7.jpg'),
  8: require('../../assets/menu/8.jpg'),
  9: require('../../assets/menu/9.jpg'),
  10: require('../../assets/menu/10.jpg'),
  11: require('../../assets/menu/11.jpg'),
  12: require('../../assets/menu/12.jpg'),
  13: require('../../assets/menu/13.jpg'),
  14: require('../../assets/menu/14.jpg'),
  15: require('../../assets/menu/15.jpg'),
  16: require('../../assets/menu/16.jpg'),
  17: require('../../assets/menu/17.jpg'),
  18: require('../../assets/menu/18.jpg'),
  19: require('../../assets/menu/19.jpg'),
  20: require('../../assets/menu/20.jpg'),
  21: require('../../assets/menu/21.jpg'),
  22: require('../../assets/menu/22.jpg'),
  23: require('../../assets/menu/23.jpg'),
  24: require('../../assets/menu/24.jpg'),
  25: require('../../assets/menu/25.jpg'),
  26: require('../../assets/menu/26.jpg'),
  27: require('../../assets/menu/27.jpg'),
  28: require('../../assets/menu/28.jpg'),
  29: require('../../assets/menu/29.jpg'),
  30: require('../../assets/menu/30.jpg'),
  31: require('../../assets/menu/31.jpg'),
  32: require('../../assets/menu/32.jpg'),
  33: require('../../assets/menu/33.jpg'),
  34: require('../../assets/menu/34.jpg'),
  35: require('../../assets/menu/35.jpg'),
  36: require('../../assets/menu/36.jpg'),
  37: require('../../assets/menu/37.jpg'),
  38: require('../../assets/menu/38.jpg'),
  39: require('../../assets/menu/39.jpg'),
  40: require('../../assets/menu/40.jpg'),
  41: require('../../assets/menu/41.jpg'),
  42: require('../../assets/menu/42.jpg'),
  43: require('../../assets/menu/43.jpg'),
  44: require('../../assets/menu/44.jpg'),
  45: require('../../assets/menu/45.jpg'),
  46: require('../../assets/menu/46.jpg'),
  47: require('../../assets/menu/47.jpg'),
  48: require('../../assets/menu/48.jpg'),
  49: require('../../assets/menu/49.jpg'),
  50: require('../../assets/menu/50.jpg'),
  51: require('../../assets/menu/51.jpg'),
  52: require('../../assets/menu/52.jpg'),
};

export const BEAR = require('../../assets/brand/bear.png'); // хөх дэвсгэр дээр
export const BEAR_DISC = require('../../assets/brand/bear-disc.png'); // цагаан дэвсгэр дээр
export const LOGO = require('../../assets/brand/logo.png');
export const HALL = require('../../assets/brand/hall.jpg');

// Админ хуудаснаас шинээр оруулсан зураг (Supabase Storage эсвэл өөр https холбоос) апп доторх зургаас түрүүлнэ.
// Qmenu-гийн хуучин холбоосын оронд апп доторх (assets/menu) зургийг ашиглана.
const custom = (u) => typeof u === 'string' && /^(https:\/\/|data:image\/)/.test(u) && !/qmenu\.mn|qrms\.mn/.test(u);
export const dishImg = (item) => (custom(item?.img) ? { uri: item.img } : IMG[item?.id] || (item?.img ? { uri: item.img } : null));
