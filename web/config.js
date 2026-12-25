// Supabase холбох хүртэл хоосон үлдээвэл ДЕМО горимоор ажиллана.
// Жинхэнэ горимд цаг, байршил, бүсийн үнийг Supabase-ийн settings хүснэгтээс уншина.
const CONFIG={
  SUPABASE_URL:'https://swewuxxubpkuwhdifjtr.supabase.co', SUPABASE_ANON_KEY:'sb_publishable_s6kwnPH5wWpSNRXdEEjcyw_g_V_rbBz',
  NAME:'Эрхэс ресторан', PHONE:'77553608',
  ADDRESS:'Даланзадгад, Далан 3-р баг, Эрхэс буудал',
  TAGLINE:'Зоогийн газар · Даланзадгад',
  // Рестораны Qmenu дээрх өөрийн лого, танхимын зураг
  LOGO:'logo.png',
  HERO_IMG:'img/hall.jpg',
  // "Санал болгох хоол" хэсэгт гарах хоолны id (ЖИШЭЭ сонголт, ресторан өөрөө сонгоно)
  FEATURED:[18,16,9,28,33,26],
  // OSM дээрх "Restaurant ЭРХЭС Karaoke Hotel" цэг. Qmenu дээрх цэг (43.57866,104.43266) ~760 м хойд талд байсан тул ресторантай заавал тулгана.
  // Google Maps JavaScript API түлхүүр (README-д заавар бий). Хоосон бол өмнөх газрын зураг (OpenStreetMap) ажиллана.
  // Түлхүүрийг Google Cloud дээр "HTTP referrer" хязгаарлалттай (erkhesgobi.mn/*, *.erkhesgobi.mn/*) үүсгэнэ — нийтэд харагдах түлхүүр тул заавал хязгаарлана.
  GOOGLE_MAPS_KEY:'',
  // Заавал биш: Google Cloud дээр үүсгэсэн Map ID (хоосон бол туршилтын DEMO_MAP_ID)
  GOOGLE_MAP_ID:'',
  CENTER:[43.57203,104.43022],
  // Даланзадгад хотын хил: газрын зураг энэ хүрээнээс гарахгүй
  BOUNDS:[[43.535,104.37],[43.615,104.49]],
  OPEN:'11:00', CLOSE:'21:30',
  // Шулуун зайгаар бүсчилсэн тогтмол үнэ. Сүүлийн бүсээс цааш хүргэхгүй.
  ZONES:[{km:3,fee:3000},{km:6,fee:8000}],
  // Хоолны савны төлбөр: захиалга бүрд нэг удаа (очиж авахад ч)
  PACK_FEE:3000,
  // QPay холбоход {id:'qpay',label:'QPay'}-г нэмнэ (README-г үз)
  PAYMENTS:[{id:'transfer',label:'Дансаар шилжүүлэх'}],
  // Хүлээгдэх хугацааны тооцоо (ЖИШЭЭ, ресторан тохируулна): бэлтгэх минут, хүргэгчийн дундаж хурд км/ц
  // Буудлын утас. Хоосон бол рестораны PHONE дугаар гарна
  HOTEL_PHONE:'99538553',
  // Робот шалгагч: Cloudflare Turnstile-ийн Site Key (нийтийн түлхүүр). Хоосон бол унтраалттай. Secret Key-г ЭНД БҮҮ бич, зөвхөн Supabase-д
  TURNSTILE_KEY:'',
  PREP_MIN:25, SPEED_KMH:20,
// Шилжүүлэг хүлээн авах данс. Бүтэн IBAN = IBAN + ACCOUNT. null бол "ресторан утсаар өгнө" гэж харагдана
  BANK:{NAME:'Хаан банк',IBAN:'MN80000500',ACCOUNT:'5302506961',HOLDER:'Мөнхбат Жанчив'}
};
