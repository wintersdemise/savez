// Прави сајт Савеза од података у podaci/. Без зависности: node napravi.mjs
//   gotovo/   статичан сајт за GitHub Pages, свака страница са својом адресом
//   pregled/  исти сајт у једној страници, за приватан преглед (node napravi.mjs --pregled)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const K = path.dirname(fileURLToPath(import.meta.url));
const citaj = (p) => JSON.parse(fs.readFileSync(path.join(K, 'podaci', p), 'utf8'));
const LIST = citaj('list.json'), STRANICE = citaj('stranice.json');
const IZDANJA = fs.readdirSync(path.join(K, 'podaci/izdanja')).filter((f) => /^\d+\.json$/.test(f)).map((f) => citaj('izdanja/' + f)).sort((a, b) => b.broj - a.broj);
const MESTA = citaj('mesta.json'); // места за прогнозу: групе и координате
const PUTANJA = process.env.PUTANJA || LIST.putanja;
const SVETINJE = citaj('svetinje.json'); // Светиња дана: објављене, по једна за сваки број, и план за празнике
const NAJNOVIJE = IZDANJA[0];

const SAT = /^([01]?\d|2[0-3])\.[0-5]\d$/, STIM = /^https:\/\/shared\.akamai\.steamstatic\.com\/store_item_assets\/steam\/apps\/\d+\//;
const RUBRIKE = [
  ['srbija', 'Србија', 'Домаћа политика, институције и друштво.'], ['srpske-zemlje', 'Српске земље', 'Вести из Републике Српске и Црне Горе и о Србима у суседству.'], ['region', 'Регион', 'Земље у окружењу.'],
  ['svet', 'Свет', 'Међународни догађаји.'], ['ekonomija', 'Економија', 'Привреда, тржиште и финансије.'], ['bezbednost', 'Безбедност', 'Одбрана и геополитика.'],
  ['tehnologija', 'Технологија', 'ИТ, наука и вештачка интелигенција.'], ['sport', 'Спорт', 'Домаћи и светски спорт.'], ['igrice', 'Игрице', 'Видео-игре, распродаје и најаве.'], ['animanga', 'Аниманга', 'Аниме и манга: премијере, најаве и издања.'], ['analize', 'Анализе', 'Детаљнији прегледи и политички коментари, одвојени од вести.'],
  ['vreme', 'Време', '', '', true],
].map(([id, ime, opis, put, vanMenija]) => ({ id, ime, opis, put: put || id, vanMenija, odeljci: [] }));
const R = Object.fromEntries(RUBRIKE.map((r) => [r.id, r]));
R.svetinja = { id: 'svetinja', ime: 'Светиња дана', put: 'svetinje', vanMenija: true, odeljci: [] }; // није рубрика вести, има свој спис и стране
const MENI = RUBRIKE.filter((r) => !r.vanMenija);
/* Одељци рубрике, овим редом: [id, име, адреса ако није исто што и id]. Вести рубрике иду заједно, у једном току, са ознаком одељка, а сваки одељак има и своју страну, која се види и кад нема вести. */
const ODELJCI = {
  srbija: [['kim', 'Косово и Метохија', 'kosovo-i-metohija'], ['beograd', 'Београд'], ['vojvodina', 'Војводина'], ['centralna-srbija', 'Централна Србија']],
  'srpske-zemlje': [['republika-srpska', 'Република Српска'], ['crna-gora', 'Црна Гора'], ['srbi-u-susedstvu', 'Срби у суседству']],
};
const OBAVEZAN_ODELJAK = ['srpske-zemlje']; // овде свака вест мора да има одељак
for (const [id, o] of Object.entries(ODELJCI)) R[id].odeljci = o.map(([oid, ime, put]) => ({ id: oid, ime, put: put || oid }));
const SVI_ODELJCI = Object.values(ODELJCI).flat().map(([id]) => id);
const uOdeljku = (v, id) => v.odeljak === id || !!v.kraj?.includes(id); // kraj: вест из друге рубрике која припада и неком крају, види се на обе стране
const SVE_STRANE_ODELJAKA = Object.fromEntries(RUBRIKE.flatMap((r) => r.odeljci.map((o) => [o.id, o])));
const odeljak = (v) => R[v.rubrika].odeljci.find((o) => o.id === v.odeljak);
const mestoVesti = (v) => odeljak(v) || R[v.rubrika]; // име и адреса за ознаку уз вест
/* Ознаке уз вест: рубрика и одељци као везе, без оних на чијој смо страни */
const oznake = (v, ...bez) => { const o = [R[v.rubrika], odeljak(v), ...(v.kraj || []).map((id) => SVE_STRANE_ODELJAKA[id])].filter((x) => x && !x.vanMenija && !bez.includes(x.id)); return o.length ? `<p class="oznake sitno">${o.map((x) => `<a href="${u(x.put)}">${x.ime}</a>`).join('')}</p>` : ''; };
/* Курсна листа: ове валуте свако издање мора да има, овим редом */
const VALUTE = { EUR: 'Евро', USD: 'Амерички долар', CHF: 'Швајцарски франак', GBP: 'Британска фунта', BAM: 'Конвертибилна марка', RUB: 'Руска рубља', CNY: 'Кинески јуан', JPY: 'Јапански јен' };

/* Православни календар: по један фајл за месец у podaci/kalendar, исти за све стране и сва издања */
const PRAZNICI = citaj('kalendar/praznici.json'), POSTOVI = { voda: 'на води', ulje: 'дозвољено је уље', riba: 'дозвољена је риба', post: '' };
const KALENDAR = Object.fromEntries(fs.readdirSync(path.join(K, 'podaci/kalendar')).filter((f) => /^\d{4}-\d\d\.json$/.test(f)).sort().map((f) => [f.slice(0, 7), citaj('kalendar/' + f)]));
const isoDan = (mesec, d) => `${mesec}-${String(d).padStart(2, '0')}`;
for (const [mesec, m] of Object.entries(KALENDAR)) {
  const [g, mm] = mesec.split('-').map(Number), n = new Date(Date.UTC(g, mm, 0)).getUTCDate(), gde = `Календар ${mesec}: `;
  if (!m.izvor || m.dani?.length !== n || m.dani.some((d, i) => d.dan !== i + 1)) throw new Error(gde + `мора да има izvor и свих ${n} дана, редом`);
  for (const d of m.dani) if (!d.kratko || !(d.naziv || d.sveti?.length) || (d.post && !(d.post in POSTOVI))) throw new Error(gde + `${d.dan}. мора да има kratko, naziv или sveti, а post сме да буде само ${Object.keys(POSTOVI).join(', ')}`);
}
for (const p of PRAZNICI.praznici) { const d = KALENDAR[p.datum.slice(0, 7)]?.dani[p.datum.slice(8) - 1]; if (d && d.kratko !== p.naziv) throw new Error(`Календар: ${p.naziv} (${p.datum}) не слаже се са даном у месецу`); }
const zaDan = (iso) => {
  const m = KALENDAR[iso.slice(0, 7)], d = m?.dani[iso.slice(8) - 1];
  if (!d) throw new Error(`Календар нема ${iso}: додај podaci/kalendar/${iso.slice(0, 7)}.json (упутство је у README.md)`);
  const veliki = PRAZNICI.praznici.find((p) => p.veliki && p.datum > iso), period = PRAZNICI.postovi.find((p) => p.od <= iso && iso <= p.do);
  if (!veliki) throw new Error(`Календар: praznici.json нема велики празник после ${iso}`);
  return { ...d, veliki, izvor: m.izvor, postTekst: d.post ? [period?.naziv || 'Пост', POSTOVI[d.post]].filter(Boolean).join(', ') : 'Нема поста' };
};
/* Терминологија о Косову и Метохији, по Уређивачкој политици. Наводи под знацима навода остају дословни. */
const TERMINI = [
  [/(?:(?:Основн|Апелацион|Врховн|Специјалн|Уставн)[а-яђјљњћџ]* )?[Сс]уд[а-яђјљњћџ]* у Приштини/, 'такозвани суд у Приштини'], [/[Пп]риштинск[а-яђјљњћџ]* суд|[Сс]уд[а-яђјљњћџ]* Косова/, 'такозвани суд у Приштини'],
  [/[Пп]риштинск[а-яђјљњћџ]* тужила|(?:[А-Яа-я]+ )?[Тт]ужила[а-яћ]* у Приштини/, 'такозвано тужилаштво у Приштини'], [/[Кк]осовск[а-яђјљњћџ]* полициј/, 'такозвана косовска полиција'],
  [/[Кк]осовск[а-яђјљњћџ]* безбедносн/, 'такозване Косовске безбедносне снаге'], [/Независн[а-яђјљњћџ]* комисиј[а-яђјљњћџ]* за медије/, 'такозвана Независна комисија за медије у Приштини'],
  [/[Пп]риштинск[а-яђјљњћџ]* (?:полициј|министар|скупштин|влад)|[Кк]осовск[а-яђјљњћџ]* (?:власт|влад|министар|скупштин|премијер|председни|суд|тужила)/, 'привремене институције у Приштини'],
  [/(?<!(?:Косовск|Сремск)[а-яђјљњћџ]* )Митровиц/, 'Косовска Митровица'],
  [/Косов(?:о|а|у|ом)(?! и Метохиј| Пољ| [Оо]нлајн)/, 'Косово и Метохија'],
];
/* Адреса извора: https, без utm и сличних додатака */
const cistaAdresa = (a) => { try { const x = new URL(a); return x.protocol === 'https:' && !/[?&](utm_|fbclid|gclid|mc_)/.test(a); } catch { return false; } };
const bezNavoda = (t) => t.replace(/„[^“”]*[“”]/g, '„“').replace(/(?:[Тт]акозван|[Пп]ривремен)[а-яђјљњћџ]*(?: [А-Яа-яЂ-џ]+){1,4}/g, ''); // без навода и без облика који већ имају „такозвани“
const sviTekstovi = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(sviTekstovi) : x && typeof x === 'object' ? Object.entries(x).filter(([k]) => !/^(id|adres|izvorVeza|licenca|autor)/.test(k)).flatMap(([, v]) => sviTekstovi(v)) : []);
/* Функције и звања иду у општем облику. „Председници“ је и множина, а „посланица“ и писмо цркве, па то двоје провера не хвата */
const ZVANJA = /(?<![а-яђјљњћџ])(?:(?:за|место|мест[оау]|функциј[аеу]|дужност|избор|кандидат за) (?:пот)?председниц[еу]|(?:градо)?начелниц[аеуо]|уредниц[аеуо]|наставниц[аеуо]|саветниц[аеуо]|заступниц[аеуо]|повереница|научниц[аеуо]|судиниц|адвокатиц|(?:премијер|министар|директор|професор|лекар|доктор|гувернер|новинар|аутор|секретар|портпарол|судиј|амбасадор|канцелар|тренер|координатор|менаџер|инспектор|редитељ|инжењер)к(?:а|е|у|ом|ама)(?![а-яђјљњћџ])|посланикињ|првакињ|војникињ|(?!спортисткињ|атлеткињ)[а-яђјљњћџ]*(?:лошк|тк)ињ)[а-яђјљњћџ]*/i;
const proveriZvanja = (gde, x) => { for (const t of sviTekstovi(x)) { const n = t.replace(/„[^“”]*[“”]/g, '„“').match(ZVANJA); if (n && !/^[А-ЯЂЈЉЊЋЏ].*тк?ињ/.test(n[0])) throw new Error(`${gde}пише „${n[0]}“, а функције и звања иду у општем облику: ${t.slice(0, 90)}`); } };
const proveriTermine = (gde, x) => { for (const t of sviTekstovi(x)) for (const [oblik, treba] of TERMINI) { const n = bezNavoda(t).match(oblik); if (n) throw new Error(`${gde}пише „${n[0]}“, а треба „${treba}“ (терминологија из Уређивачке политике): ${t.slice(0, 90)}`); } };

/* Установе на Косову и Метохији: у вестима из одељка kim и у свакој реченици која помиње тамошње место, свака установа мора да има „такозвани“ или „привремени“ испред себе,
   и у наслову. Установа Србије или међународна, која није у списку SRPSKE, потврђује се ручно у самој вести: "potvrdjeno": [["речи из текста", "разлог"]] */
const MESTA_KIM = /Приштин|Косовск|Косов[оау]|Гњилан|Призрен|Пећ(?!ин)|Звечан|Лепосавић|Зубин|Грачаниц|Штрпц|Ђаковиц|Урошевац|Урошевц|Вучитрн|Подујев|Ораховац|Ораховц|Велик[а-яђјљњћџ]* Хоч|Новобрд|Ранилуг|Партеш|Косовск[а-яђјљњћџ]* Каменица|Јариње|Брњак|Трепч|Курти/;
const USTANOVE = /(?<![а-яђјљњћџ])(?:општин|скупштин|суд(?:а|у|ом|ови|ова|овима)?(?![а-яђјљњћџ])|судиј|влад(?:а|е|и|у|ом)(?![а-яђјљњћџ])|власт(?!ел|ит)|полициј|полицајц|полицајац|тужила|министар|министр|премијер|градоначелни|председни(?!чк)|посланик|посланиц|одборник|комисиј|агенциј|инспекциј|царин)[а-яђјљњћџ]*/gi;
const SRPSKE = /Републичк[а-яђјљњћџ]* изборн[а-яђјљњћџ]* комисиј[а-яђјљњћџ]*|(?:[Вв]лад|[Сс]купштин|[Пп]редседник|[Пп]редседниц|[Мм]инистар|[Мм]инистр|[Пп]ремијер|[Пп]осланик|[Уу]ставн[а-яђјљњћџ]* суд)[а-яђјљњћџ]*(?: Републике)? Србиј[а-яђјљњћџ]*|српск[а-яђјљњћџ]* (?:полициј|општин|посланик|министр|влад)[а-яђјљњћџ]*|[Сс]купштинск[а-яђјљњћџ]* [Оо]дбор[а-яђјљњћџ]* за Косово и Метохију/g;
/* Општине на северу: при првом помену у телу „општина Звечан (по систему привремених власти у Приштини)“, даље „општина“ и „градоначелник“ без додатка.
   У наслову „општина“ не сме, а у уводу само са истом одредницом */
const SEVER = /[Оо]пштин[а-яђјљњћџ]* (?:Звечан|Зубин Поток|Лепосавић|[^()]{0,25}Косовск[а-я]* Митровиц[а-я]*) \(по систему привремених власти у Приштини\)/;
const severnaVest = (x) => { const t = sviTekstovi(x.telo || []).join(' '), m = t.match(SEVER); return !!m && t.search(/[Оо]пштин/) === m.index; };
const proveriUstanove = (gde, x, kim) => {
  const telo = new Set(sviTekstovi(x.telo || []));
  const potvrdjeno = (x.potvrdjeno || []).map(([t, razlog]) => { if (!t || !/Србиј/.test(razlog)) throw new Error(`${gde}potvrdjeno тражи речи из текста и разлог: само установа коју је основала Србија`); return t; }), svi = sviTekstovi({ ...x, potvrdjeno: undefined }), nadjeno = [];
  for (const t of potvrdjeno) if (!svi.some((s) => s.includes(t))) nadjeno.push(`potvrdjeno „${t}“ не постоји у тексту`);
  for (const ceo of svi) {
    if (/^https?:/.test(ceo)) continue;
    let t = ceo; for (const p of potvrdjeno) t = t.replaceAll(p, ' ');
    t = t.replace(/„[^“”]*[“”]/g, '„“').replace(SRPSKE, ' ');
    for (const r of t.split(/(?<=[.!?:;]) (?=[А-ЯЂЈЉЊЋЏ„])/)) if (kim || MESTA_KIM.test(r)) for (const n of r.matchAll(USTANOVE)) {
      const pre = r.slice(0, n.index).split(/\s+/).filter(Boolean).slice(-6).join(' '), posle = /^(?:премијер|мини|одборник|посланик|посланиц|градоначелни|председни)/i.test(n[0]) ? r.slice(n.index).split(/\s+/).slice(1, 8).join(' ') : '';
      const op = /^општин/i.test(n[0]), sever = /^(?:општин|градоначелни|одборник)/i.test(n[0]) && severnaVest(x) && !/^\S+ (?:општине )?(?:Гњилан|Призрен|Пећ|Ђаков|Урошев|Вучитрн|Подујев|Приштин|Косовск[а-я]* Каменица|Грачаниц|Штрпц|Орахов|Новобрд|Ново[а-я]* Брд|Ранилуг|Партеш|Липљан|Клокот)/.test(r.slice(n.index));
      if (sever && (telo.has(ceo) || (op ? ceo !== x.naslov && SEVER.test(ceo) : true))) continue;
      if (!/(?:такозван|привремен)[а-яђјљњћџ]*(?:\s+\S+){0,5}$/i.test(pre) && !/(?:^|\s)(?:т[аеиоу]|тај|тог|том|тих|тим)$/i.test(pre) && !/(?:такозван|привремен)/i.test(posle)) nadjeno.push(`„${n[0]}“ у: ${r.slice(0, 160)}`);
    }
  }
  return nadjeno.map((n) => gde + n);
};

proveriZvanja('Стране: ', [STRANICE, LIST]);

/* Прогноза по местима (блок gradovi): у издању су само бројеви и ознаке неба са yr.no, [најниже, највише, ноћ, пре подне, после подне, вече], а речи се праве овде */
const NEBO = { clearsky: 'сунчано', fair: 'претежно сунчано', partlycloudy: 'делимично облачно', cloudy: 'облачно', fog: 'магла' };
const PADAVINE = { rain: ['слаба киша', 'киша', 'јака киша'], sleet: ['слаба суснежица', 'суснежица', 'јака суснежица'], snow: ['слаб снег', 'снег', 'јак снег'], rainshowers: ['слаби пљускови', 'пљускови', 'јаки пљускови'], sleetshowers: ['слаба суснежица', 'суснежица', 'јака суснежица'], snowshowers: ['слаб снег', 'снег', 'јак снег'] };
const nebo = (x) => { // једна ознака у реч; w је врста падавина, j јачина
  if (NEBO[x]) return { rec: NEBO[x] };
  const [, j, w, grom] = /^(light|heavy)?(rainshowers|sleetshowers|snowshowers|rain|sleet|snow)(andthunder)?$/.exec(x) || [];
  if (!w) throw new Error('Непозната ознака неба: ' + x);
  const k = j === 'light' ? 0 : j === 'heavy' ? 2 : 1;
  return { rec: PADAVINE[w][k] + (grom ? ' и грмљавина' : ''), w, j: k };
};
const opisDana = (oznake) => {
  const [noc, pre, posle, vece] = oznake.map((x) => (x ? nebo(x) : null)), dan = [pre, posle, vece].filter(Boolean);
  if (dan.length > 1 && dan.every((x) => x.w)) { // падавине цео дан
    const vrste = new Set(dan.map((x) => PADAVINE[x.w][1])), j = Math.max(...dan.map((x) => x.j)), sve = dan.every((x) => x.j === j);
    return vrste.size > 1 ? `${[...vrste].join(' и ')} цео дан` : j === 2 && !sve ? `${[...vrste][0]} цео дан, повремено јака` : `${PADAVINE[dan[0].w][sve ? j : 1]} цео дан`;
  }
  const vedro = (x) => x.rec === NEBO.clearsky || x.rec === NEBO.fair;
  let t = !pre || !posle ? (posle || pre || vece).rec : pre.rec === posle.rec ? pre.rec : vedro(pre) && vedro(posle) ? NEBO.fair : `${pre.rec}, после подне ${posle.rec}`;
  if (noc && (noc.w || noc.rec === NEBO.fog) && !pre?.w) t = `пред зору ${noc.rec}, затим ${t}`;
  if (vece?.w && posle && !posle.w) t += `, увече ${vece.rec}`;
  return t;
};
const stepen = (x) => String(Math.round(x) || 0).replace('-', '−');
for (const b of IZDANJA) for (const v of b.vesti) for (const [i, d] of (v.telo || []).entries()) if (d?.t === 'gradovi') {
  const gde = `Издање ${b.broj}: прогноза: `, [g, m, dan] = b.datum.split('-').map(Number), svi = MESTA.grupe.flatMap((x) => x.mesta).map((x) => x[0]);
  const dani = [0, 1, 2, 3].map((k) => { const t = ['недеља', 'понедељак', 'уторак', 'среда', 'четвртак', 'петак', 'субота'][new Date(Date.UTC(g, m - 1, dan + k)).getUTCDay()]; return t[0].toUpperCase() + t.slice(1); });
  if (!d.stanje) throw new Error(gde + 'мора да има stanje, сат прогнозе');
  for (const id of Object.keys(d.prognoza)) if (!svi.includes(id)) throw new Error(gde + id + ' није у podaci/mesta.json');
  if (b === NAJNOVIJE) for (const id of svi) if (!d.prognoza[id]) throw new Error(gde + 'фали место ' + id);
  const mesta = (l) => l.filter(([id]) => d.prognoza[id]).map(([id, ime]) => {
    const r = d.prognoza[id];
    if (r.length !== 4 || r.some((x) => x.length !== 6 || !(x[0] <= x[1]) || x[0] < -40 || x[1] > 50) || r.slice(1).some((x) => x.includes(''))) throw new Error(gde + id + ' мора да има четири дана, сваки [најниже, највише, ноћ, пре подне, после подне, вече]');
    return { id, ime, dani: r.map(([a, z, ...o], k) => ({ dan: dani[k], min: stepen(a), max: stepen(z), opis: opisDana(o) })) };
  });
  v.telo[i] = { t: 'gradovi', naslov: 'Прогноза по местима', naslovna: MESTA.naslovna, grupe: MESTA.grupe.map((x) => ({ id: x.id, ime: x.ime, mesta: mesta(x.mesta) })),
    napomena: `Прогноза је за координате сваког места, стање ${d.stanje}. ${d.od ? `За ${{ недеља: 'недељу', среда: 'среду', субота: 'суботу' }[dani[0].toLowerCase()] || dani[0].toLowerCase()} важи од ${d.od} часова до поноћи. ` : ''}Извор: Норвешки метеоролошки институт (Yr).` };
}
const svaMesta = (d) => d.grupe.flatMap((g) => g.mesta);

/* Ток догађаја (блок tok): за вест која траје. Уноси иду најновији горе, по дану и сату; без datum важи дан издања. */
const tokVesti = (b, v) => { const t = v.telo.find((d) => d?.t === 'tok'); return t ? t.redovi.map((r) => ({ ...r, datum: r.datum || b.datum })).sort((x, y) => (y.datum + y.sat.padStart(5, '0')).localeCompare(x.datum + x.sat.padStart(5, '0'))) : []; };
/* Вест о победнику избора носи његов портрет на свакој страни: једна вест, једна слика */
const portretIshoda = (v) => { const p = v.telo.find((d) => d?.t === 'rezultati' && d.pobednici)?.pobednici; return p?.length === 1 && p[0].slika ? p[0].slika : null; };
/* Вест о његовој победи (честитке и слично) сме да понесе исти портрет: "portretPobednika": true */
const portret = (b, v) => portretIshoda(v) || (v.portretPobednika ? b.vesti.map(portretIshoda).find(Boolean) : null);
/* Провера издања: боље да градња стане него да изађе покварена страна */
const neoznacene = [];
for (const b of IZDANJA) {
  const ids = b.vesti.map((v) => v.id), gde = `Издање ${b.broj}: `;
  proveriTermine(gde, [b.vesti, b.naslovna]);
  proveriZvanja(gde, b);
  neoznacene.push(...b.vesti.flatMap((v) => proveriUstanove(`${gde}${v.id}: `, v, v.odeljak === 'kim')));
  if (new Set(ids).size !== ids.length) throw new Error(gde + 'две вести имају исти id');
  if (/re[-_]?kaze[\w.-]*[./]/i.test(JSON.stringify(b))) throw new Error(gde + 'о платформи RE:Казе пише се без икакве адресе или везе');
  for (const v of b.vesti) {
    if (!R[v.rubrika]) throw new Error(gde + v.id + ' има непознату рубрику ' + v.rubrika);
    if (v.odeljak && !odeljak(v)) throw new Error(gde + v.id + `: рубрика ${v.rubrika} нема одељак ${v.odeljak}`);
    if (v.kraj && (!Array.isArray(v.kraj) || v.kraj.some((o) => !SVI_ODELJCI.includes(o) || o === v.odeljak))) throw new Error(gde + v.id + ': kraj је низ одељака, без оног у ком вест већ стоји');
    if (v.adrese?.some(([ime, a]) => !cistaAdresa(a) || v.izvor.split(ime).length !== 2)) throw new Error(gde + v.id + ': adrese су [[име, адреса]], име стоји тачно једном у izvor, а адреса је https, без utm и сличног');
    if (!v.adrese?.length && !v.izjave && !(b.broj === 1 && v.bezAdrese)) throw new Error(gde + v.id + ': вест мора да има adrese, бар једну везу ка чланку из ког је податак');
    if (v.dopune) throw new Error(gde + v.id + ': уместо dopune иде блок tok у телу вести');
    for (const d of v.telo) if (d.t === 'tok') for (const r of d.redovi) {
      if (!SAT.test(r.sat) || !r.tekst || !r.izvor?.length || r.izvor.some(([ime, a]) => !ime || !cistaAdresa(a))) throw new Error(gde + v.id + ': сваки унос у току мора да има sat, tekst и izvor [[име, адреса]] без додатака за праћење');
      if (r.datum && !/^\d{4}-\d\d-\d\d$/.test(r.datum)) throw new Error(gde + v.id + ': datum у току је ГГГГ-ММ-ДД');
    }
    if (!v.odeljak && OBAVEZAN_ODELJAK.includes(v.rubrika)) throw new Error(gde + v.id + `: вест у рубрици ${v.rubrika} мора да има одељак`);
    if (!v.naslov || !v.telo?.length || !v.izvor) throw new Error(gde + v.id + ' нема наслов, текст или извор');
    for (const p of ['objavljeno', 'izmenjeno']) if (p === 'objavljeno' ? !SAT.test(v[p]) : v[p] && !SAT.test(v[p])) throw new Error(gde + v.id + `: ${p} мора да буде сат по београдском времену, на пример 14.05`);
    if (portret(b, v)) { if (v.slika || v.grafika) throw new Error(gde + v.id + ': вест о победнику нема поље slika, свуда иде портрет из блока rezultati'); }
    else if (v.portretPobednika) throw new Error(gde + v.id + ': portretPobednika, а у издању нема портрета победника');
    else if (v.slika ? v.grafika || v.bezSlike : !(v.grafika && v.bezSlike)) throw new Error(gde + v.id + ' нема праву слику. Ако слике догађаја нема, иде место, зграда или особа из вести. grafika сме само уз bezSlike: где је слика тражена и зашто је нема');
    if (!/^[a-z0-9-]+$/.test(v.id)) throw new Error(gde + v.id + ': id сме да има само мала латинична слова, цифре и цртицу');
  }
  for (const { id, rubrika, slika: s } of b.vesti) if (s) {
    if (STIM.test(s.adresa)) { // насловна слика игре: само у Игрицама, уз вест баш о тој игри, са везом на њену страну
      if (rubrika !== 'igrice' || !s.izdavac || !s.izvorVeza?.startsWith('https://store.steampowered.com/app/')) throw new Error(gde + id + ': слика са Стима иде само у Игрице, уз издавача и везу на страну игре');
      continue;
    }
    if (!s.opis || !s.autor || !s.licenca || !s.izvorVeza || !s.licencaVeza) throw new Error(gde + id + ': слика мора да има опис, аутора, лиценцу и везе');
    if (!(s.isecak && /^slike\/[a-z0-9-]+\.jpg$/.test(s.adresa)) && !/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//.test(s.adresa) || !s.izvorVeza.startsWith('https://commons.wikimedia.org/wiki/File:')) throw new Error(gde + id + ': слика сме да буде само са Викимедијине оставе');
  }
  // Наставак вести не понавља слику из ранијих бројева. Изузеци: портрет победника и исправка, која носи слику вести коју исправља
  for (const { id, slika: s, ispravlja } of b.vesti) if (s) for (const x of IZDANJA) if (x.broj < b.broj) for (const v of x.vesti) if (v.slika?.adresa === s.adresa && ispravlja !== `${String(x.broj).padStart(3, '0')}/${v.id}`) throw new Error(gde + `${id} има исту слику као ${x.broj}/${v.id}. Нађи другу`);
  for (const l of b.prvenstva || []) {
    if (!l.id || !l.naziv || !l.stanje || !l.izvor || !l.presek) throw new Error(gde + 'првенство мора да има id, назив, стање, извор и пресек');
    if (l.tabela.some((r, i) => r.length !== 3 || (i && r[2] > l.tabela[i - 1][2]))) throw new Error(gde + l.naziv + ': табела није поређана по бодовима');
  }
  const D = /^\d{4}-\d\d-\d\d$/, k = b.kurs;
  if (!k || !k.izvor || !(k.broj > 0) || !D.test(k.od) || k.od > b.datum) throw new Error(gde + 'курсна листа мора да има broj, od (дан од ког важи, најкасније датум издања) и izvor');
  for (const x of Object.keys(VALUTE)) { const v = k.valute?.[x]; if (!Array.isArray(v) || ![1, 10, 100, 1000].includes(v[0]) || !(v[1] > 0)) throw new Error(gde + `курсна листа мора да има ${x}: [јединица, динара]`); }
  if (k.sledeci && (!(k.sledeci.vrednost > 0) || !D.test(k.sledeci.od) || k.sledeci.od <= b.datum)) throw new Error(gde + 'следећи курс мора да важи од неког дана после издања');
  zaDan(b.datum); // календар мора да има тај дан
  for (const d of b.vesti.flatMap((v) => v.telo)) if (d?.t === 'stavovi') for (const r of d.redovi) if (!r.tema || !r.tekst || r.izvor.some(([ime, a]) => !ime || !cistaAdresa(a)) || (!r.izvor.length && !/нисмо нашли/.test(r.tekst))) throw new Error(gde + 'сваки став мора да има тему, текст и извор: ' + r.tema);
  for (const d of [b.naslovna.prikaz, ...b.vesti.flatMap((v) => v.telo)]) if (d?.t === 'rezultati') {
    if ((!d.opis && (d.obradjeno == null || !d.presek)) || !d.izvor) throw new Error(gde + 'резултати избора морају да имају обрађено, пресек и извор');
    if (d.ishod && !d.potvrda) throw new Error(gde + 'исход избора не иде без поља potvrda (ко га је потврдио)');
    if (d.pobednici) {
      if (!d.ishod || ![1, 2].includes(d.pobednici.length)) throw new Error(gde + 'pobednici (један или двојица) иду само уз ishod и potvrda');
      for (const x of d.pobednici) { if (!d.redovi.some(([ime, br]) => ime === x.ime && br === x.procenat)) throw new Error(gde + 'победник и проценат морају да буду исти као у резултатима: ' + x.ime);
        if (x.slika && !((cistaAdresa(x.slika.adresa) || (/^slike\/[a-z0-9-]+\.jpg$/.test(x.slika.adresa) && x.slika.opis)) && x.slika.snimljeno && x.slika.autor && x.slika.licenca && x.slika.licencaVeza && x.slika.izvorVeza)) throw new Error(gde + 'слика победника мора да има адресу, годину, аутора и лиценцу: ' + x.ime); }
    }
  }
  for (const id of [b.naslovna.glavna, ...b.naslovna.istaknute]) if (!ids.includes(id)) throw new Error(gde + 'насловна тражи вест које нема: ' + id);
}
if (neoznacene.length) throw new Error(`Установе без „такозвани“ или „привремени“ (${neoznacene.length}). Исправи текст или потврди у вести, са разлогом (README.md, „Провера пре објаве“):\n${neoznacene.join('\n')}`);

/* Светиња дана: од броја 4 сваки број носи један манастир или храм, никад исти двапут */
for (const s of SVETINJE.objavljene) {
  const gde = `Светиња ${s.id}: `, b = IZDANJA.find((x) => x.datum === s.datum), l = s.slika, plan = SVETINJE.plan.find((x) => x.dan === s.datum.slice(5));
  s.rubrika = 'svetinja';
  if (!b) throw new Error(gde + 'нема издања за ' + s.datum + '. Текст се не уписује унапред, него кад се број отвара');
  if (!/^[a-z0-9-]+$/.test(s.id) || !['манастир', 'храм'].includes(s.vrsta) || !s.naziv || !s.najava || !s.telo?.length || !s.ukratko?.length || !SAT.test(s.objavljeno) || (s.izmenjeno && !SAT.test(s.izmenjeno))) throw new Error(gde + 'мора да има id, vrsta (манастир или храм), naziv, najava, ukratko, telo и objavljeno');
  if (SVETINJE.objavljene.some((x) => x !== s && (x.id === s.id || x.naziv === s.naziv || x.datum === s.datum || x.slika.adresa === l?.adresa))) throw new Error(gde + 'већ је објављена, или је тај дан или та слика већ заузета');
  if (plan && plan.naziv !== s.naziv) throw new Error(gde + `за тај дан је у плану ${plan.naziv}`);
  if (!(s.adrese?.length > 1) || s.adrese.some(([ime, a]) => !cistaAdresa(a) || s.izvor.split(ime).length !== 2)) throw new Error(gde + 'потребна су бар два извора у adrese, [[име, адреса]], а име стоји тачно једном у izvor');
  if (!l?.opis || !l.snimljeno || !l.autor || !l.licenca || !l.licencaVeza || !/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//.test(l.adresa) || !l.izvorVeza?.startsWith('https://commons.wikimedia.org/wiki/File:')) throw new Error(gde + 'слика мора да буде са Викимедијине оставе, уз опис, датум, аутора, лиценцу и везе');
  proveriTermine(gde, s); proveriZvanja(gde, s);
  const u = proveriUstanove(gde, s, false); if (u.length) throw new Error(u.join('\n'));
  if (/(?<![а-яђјљњћџ])Албан/.test([s.naslov, s.najava].join(' '))) throw new Error(gde + 'у наслову и уводу светиње пише се „људи других националности“, без навођења које');
  b.svetinja = s;
}
for (const b of IZDANJA) if (b.broj >= 4 && !b.svetinja) throw new Error(`Издање ${b.broj}: фали Светиња дана за ${b.datum}, упиши је у podaci/svetinje.json`);

/* Ознака верзије уз CSS и скрипте, да прегледач после сваке објаве не споји нову страну са старим изгледом */
const VERZIJA = (() => { const h = createHash('sha256');
  const idi = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = path.join(d, f.name); if (f.isDirectory()) idi(p); else h.update(f.name).update(fs.readFileSync(p)); } };
  idi(path.join(K, 'izvor')); idi(path.join(K, 'podaci')); return h.digest('hex').slice(0, 10); })();
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Наслов: „РТС-а“ и слично не сме да се преломи на цртици.
const en = (s) => e(s).replace(/[\p{L}\d]+-(?:а|у|ом|е|ови|има)(?!\p{L})/gu, '<span class="nb">$&</span>');
/* Адреса листа у тексту постаје веза. {posta} у podaci/stranice.json је адреса из list.json */
const saPostom = (s) => { const m = LIST.elektronskaAdresa, t = e(s).replaceAll('{posta}', m); return m ? t.replaceAll(m, `<a href="mailto:${m}">${m}</a>`) : t; };
const MESECI = 'јануар фебруар март април мај јун јул август септембар октобар новембар децембар'.split(' ');
const DANI = 'недеља понедељак уторак среда четвртак петак субота'.split(' ');
/* Вест са више саговорника: пре првог разговора стоји списак ко је дао изјаве, свако са везом ка свом разговору. Прави се сам, из поља govori и potpis */
for (const b of IZDANJA) for (const v of b.vesti) {
  const i = v.telo.findIndex((d) => d?.t === 'intervju'), svi = v.telo.filter((d) => d?.t === 'intervju');
  if (svi.length < 2) continue;
  const redovi = svi.map((d, k) => {
    const m = v.telo[v.telo.indexOf(d) - 1], sidro = `${v.id}-izjava-${k + 1}`;
    if (m?.t !== 'medjunaslov' || !d.govori || !(d.potpis === d.govori || d.potpis.startsWith(d.govori + ', '))) throw new Error(`Издање ${b.broj}: ${v.id}: разговор мора да има међунаслов испред, а potpis да буде име из govori, само или са зарезом и улогом`);
    m.sidro = sidro;
    return { ime: d.govori, uloga: d.potpis.slice(d.govori.length + 2), sidro };
  });
  v.telo.splice(i - 1, 0, { t: 'govornici', uvod: 'Изјаве за САВЕЗ дали су:', redovi });
}
for (const b of IZDANJA) for (const v of b.vesti) { const p = portret(b, v); if (p) v.slika = { ...p, portret: true }; }
for (const b of IZDANJA) b.vesti.sort((x, y) => RUBRIKE.indexOf(R[x.rubrika]) - RUBRIKE.indexOf(R[y.rubrika])); // редослед рубрика, унутра како је у подацима

for (const b of IZDANJA) for (const v of b.vesti) for (const d of v.telo) if (d?.t === 'tok') d.uneseno = tokVesti(b, v);

const deoDatuma = (iso) => iso.split('-').map(Number);
const datum = (iso, saDanom = true) => { const [g, m, d] = deoDatuma(iso); return `${saDanom ? DANI[new Date(Date.UTC(g, m - 1, d)).getUTCDay()] + ', ' : ''}${d}. ${MESECI[m - 1]} ${g}.`; };
/* Курсна листа и православни календар: стални део сваког издања. Реченице се слажу овде, исте за сајт и PDF */
const DANA = 'недеље понедељка уторка среде четвртка петка суботе'.split(' ');
const MESECA = 'јануара фебруара марта априла маја јуна јула августа септембра октобра новембра децембра'.split(' ');
const uDatum = (iso) => { const [g, m, d] = deoDatuma(iso); return new Date(Date.UTC(g, m - 1, d)); };
const odDana = (iso) => { const x = uDatum(iso); return `${DANA[x.getUTCDay()]}, ${x.getUTCDate()}.\u00a0${MESECA[x.getUTCMonth()]}`; };
const julijanski = (iso) => { const j = uDatum(iso); j.setUTCDate(j.getUTCDate() - 13); return `${j.getUTCDate()}.\u00a0${MESECI[j.getUTCMonth()]}`; }; // јулијански календар касни 13 дана до 2100.
const uzDan = (b) => {
  const k = b.kurs, c = zaDan(b.datum), cetiri = (x) => x.toLocaleString('de-DE', { minimumFractionDigits: 4 }), p = uDatum(c.veliki.datum), sveti = c.sveti?.join('. ');
  return [
    { ime: 'Курсна листа', veliko: cetiri(k.valute.EUR[1]), jedinica: 'динара за евро', valute: Object.entries(VALUTE).map(([x, ime]) => [ime, x, String(k.valute[x][0]), cetiri(k.valute[x][1])]), redovi: [
      `Званични средњи курс Народне банке Србије, листа бр. ${k.broj}, важи ${k.od === b.datum ? 'од данас' : `од ${odDana(k.od)}`}.`,
      ...(k.sledeci ? [`Од ${odDana(k.sledeci.od)}, евро ће вредети ${cetiri(k.sledeci.vrednost)} динара. Нова листа за остале валуте још није објављена.`] : [])], izvor: k.izvor },
    { ime: 'Православни календар', veliko: c.naziv || c.kratko, crveno: !!c.crveno, redovi: [
      `${veliko(datum(b.datum).replace(/ \d{4}\.$/, ''))}, по јулијанском календару ${julijanski(b.datum)}.${c.crveno ? ' Црвено слово.' : ''}`,
      ...(c.nedelja || sveti ? [[c.nedelja, sveti].filter(Boolean).join('. ') + '.'] : []),
      `${c.postTekst}.`, `Следећи велики празник: ${c.veliki.naziv}, ${DANI[p.getUTCDay()]}, ${p.getUTCDate()}.\u00a0${MESECI[p.getUTCMonth()]}.`], izvor: c.izvor }];
};
const kursevi = (d, bezEvra) => `<table class="kursevi"><caption class="visually-hidden">${bezEvra ? 'Остале валуте' : 'Званични средњи курс'}</caption><thead><tr><th scope="col">Валута</th><th scope="col">Јединица</th><th scope="col">Динара</th></tr></thead><tbody>${d.valute.slice(bezEvra ? 1 : 0).map(([ime, x, j, v]) => `<tr><th scope="row">${ime} <span>${x}</span></th><td>${j}</td><td>${v}</td></tr>`).join('')}</tbody></table>`;
const uzDanHtml = (b, n) => `<div class="uz-dan">${uzDan(b).map((d) => `<div><h${n}>${d.ime}</h${n}><p class="vece${d.crveno ? ' crveno' : ''}">${e(d.veliko)}${d.jedinica ? ` <span>${d.jedinica}</span>` : ''}</p>${d.valute ? kursevi(d, true) : ''}${d.redovi.map((r) => `<p>${e(r)}</p>`).join('')}<p class="sitno">${viseIzvora(d.izvor) ? 'Извори' : 'Извор'}: ${e(d.izvor)}.</p></div>`).join('')}</div>`;
const veliko = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const br = (b) => String(b.broj ?? b).padStart(3, '0');

/* Битна исправка је посебна вест (наслов „Исправка: …“, поље ispravlja), а исправљена вест има ispravke: напомену на врху, са везом ка њој */
const nadjiVest = (put) => { const [n, id] = String(put).split('/'), b = IZDANJA.find((x) => br(x) === n), v = b?.vesti.find((x) => x.id === id); return v ? { b, v } : null; };
for (const b of IZDANJA) for (const v of b.vesti) {
  const gde = `Издање ${b.broj}: ${v.id}: `, ja = `${br(b)}/${v.id}`;
  if (/^Исправка:/.test(v.naslov) !== !!v.ispravlja) throw new Error(gde + 'вест чији наслов почиње са „Исправка:“ мора да има ispravlja (број/ознака исправљене вести), и обрнуто');
  if (v.ispravlja) {
    const x = nadjiVest(v.ispravlja);
    if (!x?.v.ispravke?.some((r) => r.vest === ja)) throw new Error(gde + 'исправљена вест не постоји или нема напомену у ispravke');
    v.telo.push({ t: 'ispravljena', put: v.ispravlja, naslov: x.v.naslov, broj: br(x.b), datum: x.b.datum });
  }
  if (v.ispravke) {
    for (const r of v.ispravke) if (!SAT.test(r.sat) || !/^\d{4}-\d\d-\d\d$/.test(r.datum) || !r.tekst || (r.vest && nadjiVest(r.vest)?.v.ispravlja !== ja)) throw new Error(gde + 'свака исправка мора да има datum, sat, tekst и vest (број/ознака вести о исправци)');
    v.telo.unshift({ t: 'ispravke', redovi: v.ispravke.map((r) => ({ ...r, kada: `${Number(r.datum.slice(8))}. ${MESECI[r.datum.slice(5, 7) - 1]} у ${r.sat}` })) });
  }
}

const u = (put) => { const [a, sidro] = put.split('#'); return `@@${a}@@${sidro ? '#' + sidro : ''}`; }; // адреса странице, замењује се при писању
const vestPut = (b, v) => `${br(b)}/${v.id}`;
/* Ко је писао: поље autor уз вест, а без њега аутор из list.json, са везом ка импресуму где пише да је вештачка интелигенција */
const potpis = (v) => (v.autor && v.autor !== LIST.autor ? `<span>Пише ${e(v.autor)}</span>` : `<a href="${u('impresum')}">Пише ${e(LIST.autor)}</a>`);
const najava = (v) => v.najava || v.podnaslov || '';

/* Делови текста */
const broj = (x) => x.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(x) ? 0 : 2 });
const stubici = (b) => { const max = b.najvise || Math.max(...b.redovi.map((r) => r[1])); return `<ul class="stubici">${b.redovi.map((r, i) => `<li${i === b.istakni ? ' class="jak"' : ''}><span>${e(r[0])}</span><span class="put"><i style="--w:${(r[1] / max).toFixed(4)}"></i><span class="vred">${broj(r[1])}</span></span></li>`).join('')}</ul>`; };
const omot = (b, sadrzaj, klasa = '') => `<figure${klasa ? ` class="${klasa}"` : ''}>${b.naslov ? `<figcaption class="naslov-prikaza">${e(b.naslov)}</figcaption>` : ''}${sadrzaj}${b.izvor ? `<p class="sitno">${e(b.izvor)}</p>` : ''}</figure>`;
const tabela = (b) => {
  const [z, ...ostalo] = b.redovi[0][0] === '' ? b.redovi : [null, ...b.redovi];
  return `<table${b.mesta ? ' class="zbijena"' : z ? ' class="slozi"' : ''}>${z ? `<thead><tr>${z.map((c) => (c ? `<th scope="col">${e(c)}</th>` : '<td></td>')).join('')}</tr></thead>` : ''}<tbody>${ostalo.map((r) => `<tr><th scope="row">${e(r[0])}</th>${r.slice(1).map((c, i) => `<td${z ? ` data-l="${e(z[i + 1])}"` : ''}>${saPostom(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
};
const impresum = () => ({ t: 'tabela', siroko: true, redovi: [['Назив', 'САВЕЗ, дневни информативни лист'], ['Основан', LIST.osnovan], ['Оснивач', LIST.osnivac], ['Издавач', LIST.izdavac], ['Главни уредник', LIST.glavniUrednik], ['Аутор текстова', `${LIST.autor}, вештачка интелигенција`], ['Седиште', LIST.sediste], ...(LIST.elektronskaAdresa ? [['Електронска адреса', LIST.elektronskaAdresa]] : []), ['Језик издања', 'српски'], ['Писмо', 'ћирилица'], ['Периодика', 'дневна'], ['Формат', 'дигитално издање'], ['Области извештавања', 'политика, економија, технологија, међународни односи и друштво']] });
const kontakt = () => ({ t: 'tabela', siroko: true, redovi: [['Издавач', LIST.izdavac], ['Седиште', LIST.sediste], ['Електронска адреса', LIST.elektronskaAdresa || 'још није објављена']] });
/* Резултати избора: без потврде стоји „Прелиминарни резултати“, а исход само уз навод ко га је потврдио */
const rezNaslov = (b) => (b.konacno ? 'Коначни резултати' : 'Прелиминарни резултати') + (b.ciji ? ` ${b.ciji}` : '');
const rezOpis = (b) => b.opis || `Обрађено је ${b.obradjeno.toLocaleString('de-DE')} одсто ${b.jedinica || 'гласова'}, пресек у ${b.presek}.`;
const rezIshod = (b) => (b.ishod ? `<p class="ishod">${e(b.ishod)} ${e(b.potvrda)}</p>` : '');
const tokSat = (r) => `<time datetime="${r.datum}T${r.sat.padStart(5, '0').replace('.', ':')}">${r.sat}</time>`;
const tokHtml = (redovi, n) => { const dani = [...new Set(redovi.map((r) => r.datum))]; return dani.map((d) => `${dani.length > 1 ? `<h${n}>${veliko(datum(d, false))}</h${n}>` : ''}<ol class="tok">${redovi.filter((r) => r.datum === d).map((r) => `<li>${tokSat(r)}<div><p>${e(r.tekst)}</p>${r.ispravka ? `<p class="ispravka">Исправка: ${e(r.ispravka)}</p>` : ''}<p class="sitno">${r.izvor.map(([ime, a]) => `<a href="${e(a)}">${e(ime)}</a>`).join(', ')}</p></div></li>`).join('')}</ol>`).join(''); };
const daniMesta = (m) => `<table class="dani-mesta"><thead><tr><td></td><th scope="col">Најниже</th><th scope="col">Највише</th><td></td></tr></thead><tbody>${m.dani.map((d) => `<tr><th scope="row">${d.dan}</th><td>${d.min} °C</td><td>${d.max} °C</td><td>${d.opis}</td></tr>`).join('')}</tbody></table>`;
const gradovi = (b, n) => {
  const spisak = (l) => l.map((m) => `<details id="mesto-${m.id}"${m === b.grupe[0].mesta[0] ? ' open' : ''}><summary><span class="ime">${m.ime}</span><span class="sitno">${m.dani[0].min} до ${m.dani[0].max} °C, ${m.dani[0].opis}</span></summary>${daniMesta(m)}</details>`).join('');
  return `<section class="gradovi"><h${n}>${b.naslov}</h${n}><p>Уз свако место је прогноза за ${{ среда: 'среду', субота: 'суботу', недеља: 'недељу' }[svaMesta(b)[0].dani[0].dan.toLowerCase()] || svaMesta(b)[0].dani[0].dan.toLowerCase()}. Додирни место за сва четири дана.</p><p class="skok">${b.grupe.map((g) => `<a href="#mesta-${g.id}">${g.ime}</a>`).join('')}</p>${b.grupe.map((g) => `<h${n + 1} id="mesta-${g.id}">${g.ime}</h${n + 1}>${spisak(g.mesta)}`).join('')}<p class="sitno">${b.napomena}</p></section>`;
};
const deo = (b, n = 2) => {
  if (typeof b === 'string') return `<p>${saPostom(b)}</p>`;
  if (b.t === 'impresum') return deo(impresum());
  if (b.t === 'kontakt') return deo(kontakt());
  if (b.t === 'pasus') return `<p>${b.veze.reduce((t, [ime, a]) => { const nasa = /^\d{3}\/[a-z0-9-]+$/.test(a); if (b.tekst.split(ime).length !== 2 || !(nasa ? IZDANJA.some((x) => x.vesti.some((v) => `${br(x)}/${v.id}` === a)) : cistaAdresa(a))) throw new Error('Пасус: „' + ime + '“ мора да стоји тачно једном, уз чисту адресу или ознаку наше вести (002/kijev)'); return t.replace(e(ime), () => `<a href="${nasa ? u(a) : e(a)}">${e(ime)}</a>`); }, e(b.tekst))}</p>`;
  if (b.t === 'medjunaslov') return `<h${n}${b.sidro ? ` id="${b.sidro}"` : ''}>${e(b.tekst)}</h${n}>`;
  if (b.t === 'govornici') return `<p>${e(b.uvod)}</p><ul class="lista govornici">${b.redovi.map((r) => `<li><a href="#${r.sidro}"><b>${e(r.ime)}</b></a>${r.uloga ? `, ${e(r.uloga)}` : ''}</li>`).join('')}</ul>`;
  if (b.t === 'lista') return `<ul class="lista">${b.stavke.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`;
  if (b.t === 'tok') return `<section class="tok-dana"${n === 2 ? ' id="tok"' : ''}><h${n}>${e(b.naslov || 'Ток догађаја')}</h${n}>${tokHtml(b.uneseno, n + 1)}</section>`;
  if (b.t === 'stavovi') return `<section class="stavovi"><h${n + 1}>${e(b.naslov)}</h${n + 1}><dl>${b.redovi.map((r) => `<div><dt>${e(r.tema)}</dt><dd>${e(r.tekst)}${r.izvor.length ? ` <span class="sitno">${r.izvor.map(([ime, a]) => `<a href="${e(a)}">${e(ime)}</a>`).join(', ')}</span>` : ''}</dd></div>`).join('')}</dl>${b.napomena ? `<p class="sitno">${e(b.napomena)}</p>` : ''}</section>`;
  if (b.t === 'gradovi') return gradovi(b, n);
  if (b.t === 'intervju' && !b.govori) throw new Error('intervju: недостаје govori, ко одговара');
  if (b.t === 'intervju') return b.redovi.map((r) => `<p class="pitanje"><span class="za-citac">Питање: </span>${e(r.pitanje)}</p>${r.odgovor.map((x, i) => `<p${i ? '' : ' class="odgovor"'}>${i ? '' : `<span class="za-citac">${e(b.govori)}: </span>`}${e(x)}</p>`).join('')}`).join('') + `<p class="sitno">${e(b.potpis)}</p>`;
  if (b.t === 'ispravke') return `<aside class="ispravke-vesti" aria-label="Исправка">${b.redovi.map((r) => `<p><b>Исправка, ${r.kada}.</b> ${e(r.tekst)}${r.vest ? ` <a href="${u(r.vest)}">Више о исправци</a>` : ''}</p>`).join('')}</aside>`;
  if (b.t === 'ispravljena') return `<p>Исправљена вест: <a href="${u(b.put)}">${e(b.naslov)}</a>, издање бр. ${b.broj}.</p>`;
  if (b.t === 'tabela') return omot(b, tabela(b), b.siroko ? 'pojmovi' : '');
  if (b.t === 'stubici') return omot(b, stubici(b));
  if (b.t === 'rezultati') return `<figure class="rezultati"><figcaption class="naslov-prikaza"><b>${rezNaslov(b)}</b>, у процентима</figcaption>${stubici({ ...b, istakni: -1 })}${rezIshod(b)}<p class="sitno">${e(rezOpis(b))} Извор: ${e(b.izvor)}.</p></figure>`;
  if (b.t === 'brojke') return omot(b, `<ul>${b.redovi.map((r) => `<li><b>${e(r[0])}</b>${e(r[1])}</li>`).join('')}</ul>`, 'brojke');
  throw new Error('Непознат део текста: ' + JSON.stringify(b).slice(0, 80));
};
const viseIzvora = (s) => { const d = s.split(/, (?=\D)/).filter((x) => !/^(преко|прогноза|од) /.test(x)); return d.length > 1 || / и /.test(d[0].split(' преко')[0]); };
/* Извори уз вест: имена као текст, а где постоји адреса чланка (adrese: [[име како пише у izvor, адреса]]) име је веза баш ка њему */
const izvorHtml = (v) => (v.adrese || []).reduce((t, [ime, a]) => t.replace(e(ime), () => `<a href="${e(a)}">${e(ime)}</a>`), e(v.izvor));
const napomenaIzdanja = (b) => (b.vesti.some((v) => v.izjave) ? LIST.napomenaIzdanje.replace('. Коначан', ', осим изјава датих САВЕЗУ, где то и пише. Коначан') : LIST.napomenaIzdanje);
const izvor = (v, sat = '') => `<p class="izvor sitno">${sat}${viseIzvora(v.izvor) ? 'Извори' : 'Извор'}: ${izvorHtml(v)}</p>`;
const ulaz = (b) => `<a class="dugme puno" href="${u('depesa/' + br(b))}"><b>Отвори дневни лист</b><span>${veliko(datum(b.datum, true).replace(/ \d{4}\.$/, ''))}</span></a>`;
/* Време објаве: сат по београдском времену, датум је датум издања */
const vremeTag = (b, v, tekst) => `<time datetime="${b.datum}T${v.objavljeno.replace(/^(\d)\./, '0$1.').replace('.', ':')}">${tekst}</time>`;
const danMesec = (b) => { const [, m, d] = deoDatuma(b.datum); return `${d}. ${MESECI[m - 1]}`; };
const kad = (b, v, saDatumom = true) => `<p class="kad sitno">${vremeTag(b, v, `${saDatumom ? danMesec(b) + ' у ' : ''}${v.objavljeno}`)}${v.izmenjeno ? `, измењено у ${v.izmenjeno}` : ''}</p>`;
const minuti = (s) => { const [h, m] = s.split('.').map(Number); return h * 60 + m; };
/* „Најновије“: док главна вест има ток (велики догађај), њене допуне стоје уз тему дана, овде иду остале вести по последњој измени, а забавне рубрике чекају. Иначе по сату објаве. */
const ZABAVA = ['igrice', 'animanga'], NAJNOVIJIH = 6, UZ_TEMU = 3;
const najnovije = (b) => {
  const glavna = b.vesti.find((v) => v.id === b.naslovna.glavna), traje = tokVesti(b, glavna).length > 0, sat = (v) => (traje && v.izmenjeno) || v.objavljeno;
  return b.vesti.filter((v) => v.rubrika !== 'vreme' && !(traje && (v === glavna || ZABAVA.includes(v.rubrika)))).sort((x, y) => minuti(sat(y)) - minuti(sat(x))).slice(0, NAJNOVIJIH).map((v) => ({ v, sat: sat(v) }));
};
const napomena = (b) => { const p = [...b.vesti.flatMap((v) => [v.objavljeno, v.izmenjeno]), b.svetinja?.objavljeno, b.svetinja?.izmenjeno, b.naslovna.prikaz?.izmenjeno].filter(Boolean).sort((x, y) => minuti(y) - minuti(x))[0]; return `${b === NAJNOVIJE ? 'Издање се допуњава током дана, последња' : 'Последња'} измена у ${p}.`; };
const veza = (b, v, n) => `<h${n}><a href="${u(vestPut(b, v))}">${en(v.naslov)}</a></h${n}>`;
/* Фотографије се не чувају у репоу: адреса води на Викимедијину оставу. Ако се слика не учита, на њено место долази графика у боји листа.
   Аутор и лиценца стоје испод сваке, а ко није са самог догађаја носи ознаку архивске */
const grafika = (v) => { const t = v.grafika || mestoVesti(v).ime; return `<div class="grafika${t.length > 8 ? ' duga' : t.length > 3 ? ' srednja' : ''}" aria-hidden="true"><b>${e(t)}</b>${v.grafika ? `<span>${mestoVesti(v).ime}</span>` : ''}</div>`; };
const slika = (v, { sizes, prva, put, opis } = {}) => { const s = v.slika, uVezu = (x) => (put ? `<a href="${put}" tabindex="-1" aria-hidden="true">${x}</a>` : x);
  if (!s) return `<figure class="slika bez">${uVezu(grafika(v))}</figure>`;
  if (s.portret) return `<figure class="slika portretna">${uVezu(`<img src="${s.adresa.startsWith('slike/') ? '%%' + s.adresa : e(s.adresa)}" width="400" height="500" alt="${put ? '' : e(s.opis)}"${s.polozaj ? ` style="object-position: ${e(s.polozaj)}"` : ''}${prva ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" onerror="this.closest('figure').classList.add('bez')">${grafika({ rubrika: v.rubrika, odeljak: v.odeljak })}`)}<figcaption>${e(s.opis || 'Архивска фотографија')}, ${e(s.snimljeno)}. <a href="${e(s.izvorVeza)}">Фото: ${e(s.autor)}</a>, <a href="${e(s.licencaVeza)}">${e(s.licenca)}</a></figcaption></figure>`;
  const stim = STIM.test(s.adresa);
  const mala = s.adresa.includes('/960px-') ? ` srcset="${e(s.adresa.replace('/960px-', '/500px-'))} 500w, ${e(s.adresa)} 960w" sizes="${sizes || '(max-width: 60rem) 100vw, 55vw'}"` : '';
  const img = `<img src="${s.isecak ? '%%' : ''}${e(s.adresa)}"${mala} ${stim ? 'width="460" height="215"' : 'width="960" height="640"'} alt="${put ? '' : e(s.opis)}"${s.polozaj ? ` style="object-position: ${e(s.polozaj)}"` : ''}${prva ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" onerror="this.closest('figure').classList.add('bez')">`;
  if (stim) return `<figure class="slika cela">${uVezu(img + grafika({ rubrika: v.rubrika, odeljak: v.odeljak }))}<figcaption>${e(s.opis)}. <a href="${e(s.izvorVeza)}">Слика: Steam / ${e(s.izdavac)}</a></figcaption></figure>`;
  return `<figure class="slika">${uVezu(img + grafika({ rubrika: v.rubrika, odeljak: v.odeljak }))}<figcaption>${opis === false ? '' : `${e(s.opis)}, `}${s.arhivska ? `${opis === false ? 'Архивска' : 'архивска'} фотографија, ` : ''}${s.isecak ? 'исечак, ' : ''}${s.ilustracija ? `${opis === false ? s.ilustracija[0].toUpperCase() + s.ilustracija.slice(1) : e(s.ilustracija)}, ` : ''}${e(s.snimljeno)}. <a href="${e(s.izvorVeza)}">Фото: ${e(s.autor)}</a>, <a href="${e(s.licencaVeza)}">${e(s.licenca)}</a></figcaption></figure>`; };
/* Исход избора на месту главне слике: исти изглед за свакога, а кад једном нема слике, слику не добија нико */
const saIshodom = (b, v) => v.id === b.naslovna.glavna && [b.naslovna.prikaz, ...v.telo].find((d) => d?.t === 'rezultati' && d.pobednici);
const pobednici = (p) => { const dvoje = p.pobednici.length === 2, slike = p.pobednici.every((x) => x.slika), mali = slike && p.pobednici.some((x) => x.slika.mala);
  return `<div class="pobednici${dvoje ? ' dvojica' : ''}${mali ? ' mali' : ''}"><p class="tema-dana">${dvoje ? 'У други круг иду' : p.konacno ? 'Нови председник Србије' : 'Победник, по прелиминарним резултатима'}</p><div class="portreti">${p.pobednici.map((x) => `<figure class="portret">${slike ? `<img src="${x.slika.adresa.startsWith('slike/') ? '%%' + x.slika.adresa : e(x.slika.adresa)}" width="400" height="500" alt="${e(x.ime)}"${x.slika.polozaj ? ` style="object-position: ${e(x.slika.polozaj)}"` : ''} decoding="async">` : ''}<figcaption><b>${e(x.ime)}</b><span class="udeo">${x.procenat.toLocaleString('de-DE')}%</span>${slike ? `<small>${e(x.slika.opis || 'Архивска фотографија')}, ${e(x.slika.snimljeno)}. <a href="${e(x.slika.izvorVeza)}">Фото: ${e(x.slika.autor)}</a>, <a href="${e(x.slika.licencaVeza)}">${e(x.slika.licenca)}</a></small>` : ''}</figcaption></figure>`).join('')}</div><p class="sitno">${e(p.potvrda)}</p></div>`; };
const linija = '<hr class="dupla">';
const misao = (b) => { const m = b.misao; if (!m) return ''; const [, mes, d] = deoDatuma(b.datum);
  return `<figure class="misao"><figcaption><span class="tema-dana">Мисао дана</span><time datetime="${b.datum}">${d}. ${MESECI[mes - 1]}</time></figcaption><blockquote>„${e(m.citat)}“</blockquote><p>${e(m.autor)}<br><cite>${e(m.delo)}</cite>${m.prevod ? `, превод: ${e(m.prevod)}` : ''}</p></figure>`; };
/* Светиња дана: на насловној са сликом, испод Мисли дана, а на врху депеше само име, са везом на цео текст ниже */
const svetinjaPut = (s) => 'svetinje/' + s.id;
const oznakaDana = (ime, b) => { const [, m, d] = deoDatuma(b.datum); return `<p class="oznaka-dana"><span class="tema-dana">${ime}</span><time datetime="${b.datum}">${d}. ${MESECI[m - 1]}</time></p>`; };
const svetinja = (b) => { const s = b.svetinja; return s ? `<article class="svetinja">${slika(s, { put: u(svetinjaPut(s)), sizes: '(max-width: 60rem) 100vw, 740px' })}<div>${oznakaDana('Светиња дана', b)}<h2><a href="${u(svetinjaPut(s))}">${e(s.naziv)}</a></h2><p>${e(s.najava)}</p><a class="veza" href="${u(svetinjaPut(s))}">Прочитај причу</a></div></article>` : ''; };
const svetinjaKratko = (b) => (b.svetinja ? `<div class="svetinja-kratko">${oznakaDana('Светиња дана', b)}<h2><a href="#r-svetinja">${e(b.svetinja.naziv)}</a></h2><p>${e(b.svetinja.najava)}</p></div>` : '');
const pdf = (b) => `<button class="dugme" type="button" data-pdf="${br(b)}">Преузми PDF</button>`;

/* Првенства: стални део рубрике Спорт, подаци су у издању у пољу prvenstva */
const parovi = (k, ime) => `<h4>${ime}, ${k.kolo}. коло</h4><p class="sitno">${e(veliko(k.kada))}</p><ul class="parovi">${k.redovi.map(([a, b, r]) => `<li><span>${e(a)} - ${e(b)}</span>${r ? `<b>${e(r)}</b>` : ''}</li>`).join('')}</ul>`;
const liga = (l, { n, sidro, skupljeno }) => { const kola = (l.poslednje ? parovi(l.poslednje, 'Последње') : '') + (l.naredno ? parovi(l.naredno, 'Наредно') : '');
  return `<article class="liga"${sidro ? ` id="${sidro}${l.id}"` : ''}><h${n}>${e(l.naziv)}</h${n}><p class="sitno stanje">${e(l.stanje)}</p>
<table class="lista-klubova"><thead><tr><td><span class="visually-hidden">Место</span></td><th scope="col">Клуб</th><th scope="col">Одиграно</th><th scope="col">Бодови</th></tr></thead><tbody>${l.tabela.map((r, i) => `<tr><td>${i + 1}.</td><th scope="row">${e(r[0])}</th><td>${e(r[1])}</td><td>${e(r[2])}</td></tr>`).join('')}</tbody></table>
${kola && (skupljeno ? `<details><summary>Резултати и парови</summary>${kola}</details>` : kola)}<p class="sitno izvor-lige">Стање: ${e(l.presek)} ${viseIzvora(l.izvor) ? 'Извори' : 'Извор'}: ${e(l.izvor)}.</p></article>`; };
const prvenstva = (b, o) => `<div class="prvenstva">${b.prvenstva.map((l) => liga(l, o)).join('')}</div>`;
const imaPrvenstva = (b) => !!b.prvenstva?.length;

/* Странице: svaka враћа { put, naslov, opis, tek, html } */
const strane = [];
/* Свака веза ван Савеза отвара се у новој картици, а читачу екрана се то каже. Унутрашње везе остају у истој */
const spoljne = (html) => html.replace(/<a ([^>]*?)href="(https?:\/\/[^"]+)"([^>]*)>([\s\S]*?)<\/a>/g, (cela, pre, adresa, posle, tekst) => (adresa.startsWith(LIST.adresa + '/') || adresa === LIST.adresa ? cela : `<a ${pre}href="${adresa}"${posle} target="_blank" rel="noopener" aria-describedby="nova-kartica">${tekst}</a>`));
const dodaj = (put, naslov, opis, html, tek = put, jos = {}) => strane.push({ put, naslov, opis, html: spoljne(html), tek, ...jos });

{ // Насловна
  const b = NAJNOVIJE, po = (id) => b.vesti.find((v) => v.id === id), g = po(b.naslovna.glavna), p = b.naslovna.prikaz;
  const tri = b.naslovna.istaknute.map(po), gore = new Set([g, ...tri]);
  const vreme = b.vesti.find((v) => v.rubrika === 'vreme'), dani = vreme?.telo.find((x) => x.t === 'tabela'), mesta = vreme?.telo.find((x) => x.mesta), grad = vreme?.telo.find((x) => x.t === 'gradovi');
  dodaj('', '', LIST.opis, `
<section class="container glavna${g.slika ? '' : ' sama'}">
  <div class="glavna-tekst"><p class="tema-dana">Тема дана</p><h1><a href="${u(vestPut(b, g))}">${e(g.naslov)}</a></h1><p class="podnaslov">${e(najava(g))}</p>${tokVesti(b, g).length ? `<ol class="tok kratak">${tokVesti(b, g).slice(0, UZ_TEMU).map((r) => `<li>${tokSat(r)}<p>${e(r.tekst)}</p></li>`).join('')}</ol><a class="veza" href="${u(vestPut(b, g) + '#tok')}">Цео ток догађаја</a>` : `<a class="veza" href="${u(vestPut(b, g))}">Прочитај вест</a>`}</div>
  ${saIshodom(b, g) ? pobednici(saIshodom(b, g)) : slika(g, { prva: true, put: u(vestPut(b, g)), sizes: '(max-width: 60rem) 100vw, 740px' })}
</section>
${p ? `<section class="container uz-liniju">${linija}<div class="prikaz">${p.t === 'rezultati' ? `<div><h2>${rezNaslov(p)}</h2><p>${e(rezOpis(p))}</p>${rezIshod(p)}</div><div>${stubici({ ...p, istakni: -1 })}<p class="sitno">Извор: ${e(p.izvor)}.${p.izmenjeno ? ` Измењено у ${e(p.izmenjeno)}.` : ''}</p></div>` : `<div><p class="velika">${e(p.brojka)}</p><p>${e(p.opis)}</p></div><div>${p.redovi ? stubici(p) : ''}<p class="sitno">${e(p.izvor)}${p.izmenjeno ? ` Измењено у ${e(p.izmenjeno)}.` : ''}</p></div>`}</div></section>` : ''}
<section class="container uz-liniju">${linija}<div class="najnovije"><h2>Најновије</h2><ul>${najnovije(b).map(({ v, sat }) => `<li>${vremeTag(b, { objavljeno: sat }, sat)}<div>${veza(b, v, 3)}<p class="sitno">${mestoVesti(v).ime}</p></div></li>`).join('')}</ul></div></section>
<section class="container uz-liniju">${linija}<div class="tri">${tri.map((v) => `<article>${slika(v, { put: u(vestPut(b, v)), sizes: '(max-width: 60rem) 100vw, 420px', opis: false })}${veza(b, v, 2)}<p>${e(najava(v))}</p><p class="sitno uz-rubriku"><a class="tiha" href="${u(mestoVesti(v).put)}">${mestoVesti(v).ime}</a>${vremeTag(b, v, v.objavljeno)}</p></article>`).join('')}</div></section>
<section class="container depesa-najava">${linija}<div><div><h2><a href="${u('depesa')}">Дневна депеша</a></h2><p class="podnaslov">Преглед најважнијих вести дана.</p><p class="ulaz">${ulaz(b)}</p></div>${misao(b)}</div>${svetinja(b)}</section>
<section class="container" aria-label="Преглед по рубрикама">${MENI.map((r) => {
    const v = b.vesti.filter((x) => x.rubrika === r.id && !gore.has(x)), prve = v.slice(0, 3);
    for (const o of r.odeljci) { const x = v.find((y) => y.odeljak === o.id); if (x && !prve.some((y) => y.odeljak === o.id)) prve.push(x); } // сваки одељак са вестима бар једном
    return v.length || r.odeljci.length ? `<div class="rub"><h2><a href="${u(r.put)}">${r.ime}</a></h2><div>${prve.length ? `<ul>${prve.map((x) => `<li>${vremeTag(b, x, x.objavljeno)}<div>${veza(b, x, 3)}${oznake(x, r.id)}</div></li>`).join('')}</ul>` : ''}${r.odeljci.length ? `<p class="sitno jos-odeljci">Одељци: ${r.odeljci.map((o) => `<a href="${u(o.put)}">${o.ime}</a>`).join(', ')}</p>` : ''}</div></div>` : '';
  }).join('')}</section>
${dani ? `<section class="traka-vreme"><div class="container"><h2><a href="${u(vestPut(b, vreme))}">${e(vreme.naslov)}</a></h2><ul class="dani">${dani.redovi.slice(1, 5).map((d) => `<li><p>${e(d[0])}</p><b>${e(d[2])} °C</b><p class="sitno">Јутро ${e(d[1])} °C. ${e(veliko(d[3]))}.</p></li>`).join('')}</ul>${mesta ? `<p class="mesta"><b>${e(mesta.mesta)}, највише данас:</b> ${mesta.redovi.slice(1).map((r) => `<span>${e(r[0])} ${e(r[1].split(' до ')[1])} °C</span>`).join(', ')}.</p>` : ''}${grad ? `<div class="dva-mesta">${grad.naslovna.map((id) => svaMesta(grad).find((m) => m.id === id)).map((m) => `<div><h3><a href="${u(vestPut(b, vreme) + '#mesto-' + m.id)}">${m.ime}</a></h3>${daniMesta(m)}</div>`).join('')}</div><p class="sva-mesta"><a class="veza" href="${u(vestPut(b, vreme) + '#mesta-srbija')}">Прогноза за свих ${svaMesta(grad).length} места</a></p>` : ''}${uzDanHtml(b, 2)}</div></section>` : `<section class="traka-vreme"><div class="container">${uzDanHtml(b, 2)}</div></section>`}`);
}

IZDANJA.forEach((b, i) => { // Дневна депеша: цело издање на једној страни, са садржајем
  const nov = IZDANJA[i - 1], star = IZDANJA[i + 1], opis = `Издање бр. ${br(b)}, ${b.mesto}, ${datum(b.datum)}`;
  const rub = RUBRIKE.map((r) => ({ r, v: b.vesti.filter((x) => x.rubrika === r.id) })).filter((x) => x.v.length || (x.r.id === 'sport' && imaPrvenstva(b)));
  const susedi = nov || star ? `<p class="brojevi-veze">${star ? `<a class="veza" href="${u('depesa/' + br(star))}">Претходно издање</a>` : ''}${nov ? `<a class="veza" href="${u(i === 1 ? 'depesa' : 'depesa/' + br(nov))}">Следеће издање</a>` : ''}</p>` : '';
  const html = `
<section class="container vrh-strane"><h1>Дневна депеша</h1><p class="podnaslov">${opis}</p>
  <p class="sitno">${napomena(b)}</p><p class="brojevi-veze">${pdf(b)}<span class="sitno" role="status" data-pdf-poruka></span></p>${susedi}${b.svetinja ? `<div class="misao-i-svetinja">${misao(b)}${svetinjaKratko(b)}</div>` : misao(b)}</section>
<div class="container"><div class="depesa">
<nav class="sadrzaj" aria-label="Садржај издања"><button type="button" class="sadrzaj-dugme" aria-expanded="false" aria-controls="sadrzaj-spisak"><span>Садржај</span><span class="gde">${rub[0].r.ime}</span></button>
  <ol id="sadrzaj-spisak">${rub.map(({ r, v }) => `<li data-r="r-${r.id}"><a href="#r-${r.id}">${r.ime}</a><ol>${r.id === 'sport' && imaPrvenstva(b) ? '<li><a href="#v-prvenstva">Три првенства</a></li>' : ''}${v.map((x) => `<li><a href="#v-${x.id}">${e(x.naslov)}</a></li>`).join('')}</ol></li>`).join('')}${b.svetinja ? '<li data-r="r-svetinja"><a href="#r-svetinja">Светиња дана</a></li>' : ''}<li data-r="r-dan"><a href="#r-dan">Курсна листа и календар</a></li><li data-r="r-izvori"><a href="#r-izvori">Коришћени извори</a></li></ol></nav>
<div class="izdanje-tekst">${rub.map(({ r, v }) => `<section class="grupa" id="r-${r.id}">${linija}<h2>${r.vanMenija ? r.ime : `<a href="${u(r.put)}">${r.ime}</a>`}</h2>${r.id === 'sport' && imaPrvenstva(b) ? `<article id="v-prvenstva"><h3>Три првенства</h3>${prvenstva(b, { n: 4, skupljeno: true })}</article>` : ''}${v.map((x) => `<article id="v-${x.id}">${oznake(x, r.id)}${veza(b, x, 3)}${x.podnaslov ? `<p class="podnaslov">${e(x.podnaslov)}</p>` : ''}${slika(x)}<div class="tekst">${x.telo.map((d) => deo(d, 4)).join('')}</div>${izvor(x, `Објављено у ${x.objavljeno}${x.izmenjeno ? `, измењено у ${x.izmenjeno}` : ''}. `)}</article>`).join('')}</section>`).join('')}
${b.svetinja ? `<section class="grupa" id="r-svetinja">${linija}<h2><a href="${u('svetinje')}">Светиња дана</a></h2><article id="v-svetinja-${b.svetinja.id}"><h3><a href="${u(svetinjaPut(b.svetinja))}">${e(b.svetinja.naziv)}</a></h3><p class="podnaslov">${e(b.svetinja.najava)}</p>${slika(b.svetinja)}<div class="tekst">${b.svetinja.telo.map((d) => deo(d, 4)).join('')}</div>${izvor(b.svetinja, `Објављено у ${b.svetinja.objavljeno}${b.svetinja.izmenjeno ? `, измењено у ${b.svetinja.izmenjeno}` : ''}. `)}</article></section>` : ''}
<section class="grupa" id="r-dan">${linija}<h2>Курсна листа и календар</h2>${uzDanHtml(b, 3)}</section>
<section class="grupa" id="r-izvori">${linija}<h2>Коришћени извори</h2><ul class="izvori">${b.izvori.map((x) => `<li>${e(x)}</li>`).join('')}</ul><p class="bez-terena sitno">${e(napomenaIzdanja(b))}</p></section></div>
</div></div>`;
  const meta = `Дневна депеша листа Савез: преглед најважнијих вести дана. Издање бр. ${br(b)}, ${datum(b.datum, false)}`;
  if (!i) dodaj('depesa', 'Дневна депеша', meta, html, 'depesa', { glavna: 'depesa/' + br(b) }); // иста страна има своју сталну адресу
  dodaj('depesa/' + br(b), `Дневна депеша бр. ${br(b)}`, meta, html, 'depesa');

  b.vesti.forEach((v, j) => { // Свака вест
    const r = R[v.rubrika], sl = b.vesti[(j + 1) % b.vesti.length], od = odeljak(v), uRubrici = b.vesti.filter((x) => x.rubrika === v.rubrika && x !== v && x !== sl);
    const jos = [...uRubrici.filter((x) => x.odeljak === v.odeljak), ...uRubrici.filter((x) => x.odeljak !== v.odeljak)].slice(0, 6); // прво из истог одељка
    dodaj(vestPut(b, v), v.naslov, najava(v), `
<div class="container clanak">
  <article><h1>${en(v.naslov)}</h1>${v.podnaslov ? `<p class="podnaslov">${e(v.podnaslov)}</p>` : ''}
    <p class="potpis sitno">${r.vanMenija ? '' : `<a href="${u(r.put)}">${r.ime}</a>`}${[od, ...(v.kraj || []).map((id) => SVE_STRANE_ODELJAKA[id])].filter(Boolean).map((o) => `<a href="${u(o.put)}">${o.ime}</a>`).join('')}<a href="${u('depesa/' + br(b))}">Издање бр. ${br(b)}</a>${vremeTag(b, v, `${datum(b.datum, false)} у ${v.objavljeno}`)}${v.izmenjeno ? `<span>Измењено у ${v.izmenjeno}</span>` : ''}${potpis(v)}</p>
    ${saIshodom(b, v) ? pobednici(saIshodom(b, v)) : slika(v, { prva: true })}
    <div class="tekst">${v.telo.map((d) => deo(d)).join('')}</div>${izvor(v)}${v.rubrika === 'vreme' ? '' : `<p class="bez-terena sitno">${e(v.izjave ? LIST.napomenaIzjave : LIST.napomenaVest)}</p>`}</article>
  ${jos.length ? `<aside class="uz"><h2>Још у рубрици</h2><ul>${jos.map((x) => `<li>${veza(b, x, 3)}</li>`).join('')}</ul></aside>` : ''}
</div>
<section class="container dalje">${linija}<a href="${u(vestPut(b, sl))}"><span class="sitno">Следећа вест</span><strong>${e(sl.naslov)}</strong></a></section>`, r.vanMenija ? '' : r.put, { clanak: true });
  });
});

const sPrvom = (b, v, ovde) => { const x = v.find((y) => y.slika); return x ? `<article class="sa-slikom">${slika(x, { put: u(vestPut(b, x)), sizes: '(max-width: 60rem) 100vw, 640px', opis: false })}<div>${veza(b, x, 3)}<p>${e(najava(x))}</p>${kad(b, x)}${oznake(x, ovde)}</div></article>` : ''; };
const redVesti = (b, v, ovde) => { const ostale = v.filter((x) => x !== v.find((y) => y.slika)); return `${sPrvom(b, v, ovde)}${ostale.length ? `<ul class="redovi">${ostale.map((x) => `<li>${veza(b, x, 3)}<div><p>${e(najava(x))}</p>${kad(b, x)}${oznake(x, ovde)}</div></li>`).join('')}</ul>` : ''}`; };
const sPrv = IZDANJA.find(imaPrvenstva);
const STRANE_RUBRIKA = MENI.flatMap((r) => [r, ...r.odeljci.map((o) => ({ ...o, uRubrici: r, odeljci: [], opis: '' }))]);
/* Ред са везама: рубрика и сви њени одељци, исти на свакој од тих страна */
const redOdeljaka = (r, ovde) => `<nav class="odeljci-red" aria-label="Одељци рубрике ${r.ime}"><ul>${[{ ...r, ime: 'Све' }, ...r.odeljci].map((o) => `<li><a href="${u(o.put)}"${o.put === ovde ? ' aria-current="page"' : ''}>${o.ime}</a></li>`).join('')}</ul></nav>`;
/* Рубрике и одељци по данима. Главна адреса увек показује последњи дан који у тој рубрици има вести, а сваки дан има и своју сталну страну (/igrice/2026-12-27/).
   Дани без вести се прескачу, па празних страна нема. Једино одељак који још нема ниједну вест има главну страну са напоменом */
for (const r of STRANE_RUBRIKA) {
  const matica = r.uRubrici || r, jeste = (x) => (r.uRubrici ? uOdeljku(x, r.id) : x.rubrika === r.id || r.odeljci.some((o) => uOdeljku(x, o.id)));
  const dani = IZDANJA.map((b) => ({ b, v: b.vesti.filter(jeste) })).filter((x) => x.v.length);
  const vrh = `<h1>${r.ime}</h1>${r.opis ? `<p class="podnaslov">${r.opis}</p>` : ''}${matica.odeljci.length ? redOdeljaka(matica, r.put) : ''}`;
  const uvod = r.opis ? r.opis.replace(/^.(?=[а-яђјљњћџ])/, (x) => x.toLowerCase()) : 'најважније вести дана.';
  const liga = (b) => (r.id === 'sport' && b ? `<section class="container dan">${linija}<div class="dan-vrh"><h2>Три првенства</h2><p class="skok">${b.prvenstva.map((l) => `<a class="veza" href="#liga-${l.id}">${e(l.kratko)}</a>`).join('')}<a class="veza" href="#liga-vesti">Вести</a></p></div>${prvenstva(b, { n: 3, sidro: 'liga-' })}</section>` : '');
  const danPut = (i) => (i ? `${r.put}/${dani[i].b.datum}` : r.put); // најновији дан живи на главној адреси, па веза ка њему никад не застарева
  const strana = (i, glavna) => { const { b, v } = dani[i], star = dani[i + 1], nov = dani[i - 1];
    const veze = star || nov ? `<nav class="container drugi-dani" aria-label="${r.ime}, други дани">${linija}<ul>${star ? `<li><a href="${u(danPut(i + 1))}" rel="prev"><span class="sitno">Старији дан</span><strong>${veliko(datum(star.b.datum))}</strong></a></li>` : ''}${nov ? `<li class="noviji"><a href="${u(danPut(i - 1))}" rel="next"><span class="sitno">Новији дан</span><strong>${veliko(datum(nov.b.datum))}</strong></a></li>` : ''}</ul></nav>` : '';
    return `
<section class="container vrh-strane">${vrh}</section>
${liga(glavna ? sPrv : imaPrvenstva(b) && b)}
<section class="container dan"${r.id === 'sport' ? ' id="liga-vesti"' : ''}>${linija}<div class="dan-vrh"><h2>${veliko(datum(b.datum))}</h2><a class="veza" href="${u('depesa/' + br(b))}">Отвори цео дневни лист</a></div>${redVesti(b, v, r.id)}</section>
${veze}`; };
  dodaj(r.put, r.ime, `${r.ime} у листу Савез: ${uvod}`, dani.length ? strana(0, true) : `
<section class="container vrh-strane">${vrh}</section>
${liga(sPrv)}<section class="container"${r.id === 'sport' ? ' id="liga-vesti"' : ''}>${linija}<div class="prazno"><p class="podnaslov">${r.id === 'analize' ? 'Анализа још нема. Тумачења ће стајати овде, јасно означена и одвојена од вести.' : `Данас нема вести из ${r.uRubrici ? 'овог одељка' : 'ове рубрике'}.`}</p><a class="veza" href="${u('depesa')}">Отвори Дневну депешу</a></div></section>`, matica.put);
  dani.forEach(({ b }, i) => dodaj(`${r.put}/${b.datum}`, `${r.ime}, ${datum(b.datum, false)}`, `${r.ime} у листу Савез, ${datum(b.datum)}: ${uvod}`, strana(i), matica.put));
}

/* Светиње: свака има своју сталну страну, а /svetinje/ је архива свих, најновија прва */
const SA_SVETINJOM = IZDANJA.filter((b) => b.svetinja);
SA_SVETINJOM.forEach((b, i) => { const s = b.svetinja, sused = SA_SVETINJOM[i + 1] || SA_SVETINJOM[i - 1], jos = SA_SVETINJOM.filter((x) => x !== b && x !== sused).slice(0, 4);
  dodaj(svetinjaPut(s), s.naziv, s.najava, `
<div class="container clanak">
  <article><h1>${e(s.naziv)}</h1><p class="podnaslov">${e(s.najava)}</p>
    <p class="potpis sitno"><a href="${u('svetinje')}">Светиња дана</a><a href="${u('depesa/' + br(b))}">Издање бр. ${br(b)}</a>${vremeTag(b, s, `${datum(b.datum, false)} у ${s.objavljeno}`)}${s.izmenjeno ? `<span>Измењено у ${s.izmenjeno}</span>` : ''}${potpis(s)}</p>
    ${slika(s, { prva: true })}
    <div class="tekst">${s.telo.map((d) => deo(d)).join('')}</div>${izvor(s)}</article>
  <aside class="uz"><h2>Укратко</h2><ul>${s.ukratko.map(([ime, t]) => `<li><span class="sitno">${e(ime)}</span><br>${e(t)}</li>`).join('')}</ul>${jos.length ? `<h2 class="uz-jos">Још светиња</h2><ul>${jos.map((x) => `<li><h3><a href="${u(svetinjaPut(x.svetinja))}">${e(x.svetinja.naziv)}</a></h3></li>`).join('')}</ul>` : ''}</aside>
</div>
<section class="container dalje">${linija}<a href="${u(sused ? svetinjaPut(sused.svetinja) : 'svetinje')}"><span class="sitno">${sused ? (sused.datum < b.datum ? 'Претходна светиња' : 'Следећа светиња') : 'Архива'}</span><strong>${sused ? e(sused.svetinja.naziv) : 'Све светиње'}</strong></a></section>`, 'svetinje', { clanak: true });
});
{ const [prva, ...ostale] = SA_SVETINJOM;
  dodaj('svetinje', 'Светиња дана', 'Сваки дан прича о једном манастиру или храму: где је, ко га је подигао, по чему је познат и шта каже предање.', `
<section class="container vrh-strane"><h1>Светиња дана</h1><p class="podnaslov">Сваки дан прича о једном манастиру или храму.</p></section>
<section class="container">${linija}<article class="sa-slikom">${slika(prva.svetinja, { put: u(svetinjaPut(prva.svetinja)), sizes: '(max-width: 60rem) 100vw, 640px', opis: false })}<div>${oznakaDana(veliko(DANI[uDatum(prva.datum).getUTCDay()]), prva)}<h3><a href="${u(svetinjaPut(prva.svetinja))}">${e(prva.svetinja.naziv)}</a></h3><p>${e(prva.svetinja.najava)}</p></div></article>${ostale.length ? `<ul class="redovi">${ostale.map((b) => `<li><h3><a href="${u(svetinjaPut(b.svetinja))}">${e(b.svetinja.naziv)}</a></h3><div><p>${e(b.svetinja.najava)}</p><p class="kad sitno"><time datetime="${b.datum}">${veliko(datum(b.datum))}</time></p></div></li>`).join('')}</ul>` : ''}</section>`); }

/* Претрага: подаци су по месецима, да се у прегледач не вуче цела архива. Тражи savez.js, у самом прегледачу читаоца */
const tekstVesti = (v) => v.telo.flatMap((d) => { if (typeof d === 'string') return [d]; if (d.t === 'pasus') return [d.tekst]; if (d.t === 'stubici') return []; if (d.t === 'gradovi') return svaMesta(d).map((m) => m.ime); if (d.t === 'ispravke') return d.redovi.map((r) => r.tekst); if (d.t === 'ispravljena' || d.t === 'govornici') return []; if (d.t === 'intervju') return [...d.redovi.flatMap((r) => [r.pitanje, ...r.odgovor]), d.potpis]; if (d.t === 'stavovi') return d.redovi.flatMap((x) => [x.tema, x.tekst]); if (d.t === 'tok') return (d.uneseno || d.redovi).map((x) => x.tekst); return [d.naslov, ...[d.redovi || []].flat(3).filter((x) => typeof x === 'string'), d.ishod]; }).filter(Boolean).join(' ');
const PRETRAGA = {};
for (const b of IZDANJA) (PRETRAGA[b.datum.slice(0, 7)] ??= []).push(...b.vesti.map((v) => ({ p: vestPut(b, v), n: v.naslov, j: najava(v), t: [v.podnaslov !== najava(v) && v.podnaslov, tekstVesti(v)].filter(Boolean).join(' '), o: [R[v.rubrika], odeljak(v), ...(v.kraj || []).map((id) => SVE_STRANE_ODELJAKA[id])].filter(Boolean).map((x) => x.ime), d: b.datum, s: v.objavljeno })));
for (const { datum: d, svetinja: s } of SA_SVETINJOM) PRETRAGA[d.slice(0, 7)].push({ p: svetinjaPut(s), n: s.naziv, j: s.najava, t: [tekstVesti(s), ...s.ukratko.map((x) => x[1])].join(' '), o: ['Светиња дана'], d, s: s.objavljeno });
const MESECI_PRETRAGE = Object.keys(PRETRAGA).sort().reverse();
const ikona = (crtez, klasa = '') => `<svg${klasa ? ` class="${klasa}"` : ''} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${crtez}</svg>`;
const LUPA = ikona('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>');
const MESEC = ikona('<path d="M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2Z"/>', 'mesec-ik'), SUNCE = ikona('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>', 'sunce-ik');
const trazi = (jos = '') => `<form class="trazi" role="search" action="${u('pretraga')}"${jos}><label for="upit">Реч, име или место</label><div><input id="upit" name="q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button class="dugme puno" type="submit" aria-label="Тражи" title="Тражи">${LUPA}</button></div></form>`;
dodaj('pretraga', 'Претрага', 'Претрага вести у свим издањима листа Савез, ћирилицом или латиницом.', `
<section class="container vrh-strane"><h1>Претрага</h1>${trazi(` data-meseci="${MESECI_PRETRAGE.join(',')}"`)}<p class="nadjeno" id="nadjeno" role="status">Тражи по свим издањима, ћирилицом или латиницом.</p><noscript><p>Претрага ради само са укљученим Јаваскриптом. Сва издања су у <a href="${u('arhiva')}">Архиви</a>.</p></noscript></section>
<section class="container nalazi"><ul class="redovi" id="rezultati-pretrage"></ul><p class="jos-nadjenog"><button class="dugme" type="button" id="jos-pretrage" hidden>Прикажи још</button></p></section>`);

dodaj('arhiva', 'Архива издања', 'Сва издања Дневне депеше.', `
<section class="container vrh-strane"><h1>Архива издања</h1>${trazi()}</section>
<section class="container">${linija}<ul class="redovi">${IZDANJA.map((b) => `<li><h2><a href="${u('depesa/' + br(b))}">Издање бр. ${br(b)}</a></h2><p>${veliko(datum(b.datum))}<br>${e(b.vesti.find((v) => v.id === b.naslovna.glavna).naslov)}<br><a class="veza" href="${u('depesa/' + br(b))}">Отвори дневни лист</a></p></li>`).join('')}</ul></section>`);

for (const [put, s] of Object.entries(STRANICE)) dodaj(put, s.naslov, s.opis || `${s.naslov}. ${LIST.slogan}`, `
<section class="container vrh-strane"><h1>${e(s.naslov)}</h1></section>
<section class="container">${linija}<div class="tekst stranica">${s.telo.map((d) => deo(d)).join('')}${s.veze ? `<p class="brojevi-veze">${s.veze.map(([a, t]) => `<a class="veza" href="${u(a)}">${e(t)}</a>`).join('')}</p>` : ''}</div></section>`);

/* Курсна листа и календар дана имају своје стране, на које води заглавље. Подаци су из најновијег издања */
const DNEVNO = [['pravoslavni-kalendar', 'Православни календар'], ['kursna-lista', 'Курсна листа']];
const kursna = uzDan(NAJNOVIJE)[0];
dodaj('kursna-lista', kursna.ime, 'Званични средњи курс динара Народне банке Србије за осам валута.', `
<section class="container vrh-strane"><h1>${kursna.ime}</h1></section>
<section class="container">${linija}<div class="uz-dan sam">${kursevi(kursna)}<div>${kursna.redovi.map((r) => `<p>${e(r)}</p>`).join('')}<p class="sitno">Извор: ${e(kursna.izvor)}.</p></div></div></section>`);

{ // Православни календар: изабрани дан, месец у мрежи и следећи празници. Данашњи дан по београдском времену поставља savez.js, а без њега стоји дан издања.
  const danas = NAJNOVIJE.datum, DAN_MS = 864e5;
  const [g, m] = deoDatuma(danas), od = new Date(Date.UTC(g, m - 2, 1)).toISOString().slice(0, 7), meseci = Object.keys(KALENDAR).filter((x) => x >= od);
  const imeMeseca = (x) => { const [gg, mm] = x.split('-').map(Number); return `${veliko(MESECI[mm - 1])} ${gg}.`; };
  const OZNAKE = { voda: 'вода', ulje: 'уље', riba: 'риба', post: 'пост' };
  const opisDana = (iso) => { const c = zaDan(iso), x = uDatum(iso), sveti = c.sveti || [], glavni = c.naziv || c.kratko;
    return { broj: String(x.getUTCDate()), dan: veliko(DANI[x.getUTCDay()]), mesec: `${MESECI[x.getUTCMonth()]} ${x.getUTCFullYear()}.`, stari: `${julijanski(iso)} по јулијанском`, naziv: glavni, opis: [c.nedelja, ...sveti].filter((x) => x && x !== glavni).map((t) => t + '.').join(' '), post: c.postTekst + '.', slovo: c.crveno ? 'Црвено слово.' : '' }; };
  const doDana = (iso) => { const n = Math.round((uDatum(iso) - uDatum(danas)) / DAN_MS); return n === 0 ? 'данас' : n === 1 ? 'сутра' : `за ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'дан' : 'дана'}`; };
  const polja = Object.fromEntries(meseci.flatMap((x) => KALENDAR[x].dani.map((d) => [isoDan(x, d.dan), opisDana(isoDan(x, d.dan))]))), t = polja[danas];
  const slede = PRAZNICI.praznici.filter((p) => p.datum > danas);
  const celija = (x, d) => { const iso = isoDan(x, d.dan), o = polja[iso];
    return `<td><button type="button" class="${[d.crveno && 'slovo', d.naziv && 'praznik', iso === danas && 'danas'].filter(Boolean).join(' ')}" data-dan="${iso}" aria-label="${e(`${o.dan}, ${o.broj}. ${o.mesec.replace(/\.$/, '')}: ${o.naziv}. ${o.post}${o.slovo ? ' ' + o.slovo : ''}`)}"${iso === danas ? ' aria-current="date" aria-pressed="true"' : ' aria-pressed="false"'}><b>${d.dan}</b><i>${julijanski(iso).split('.')[0]}</i><span class="ime">${e(d.kratko)}</span>${d.post ? `<span class="post ${d.post}">${OZNAKE[d.post]}</span>` : ''}</button></td>`; };
  const mreza = (x) => { const dani = KALENDAR[x].dani, prazno = (uDatum(isoDan(x, 1)).getUTCDay() + 6) % 7, sve = [...Array(prazno).fill(null), ...dani]; while (sve.length % 7) sve.push(null);
    return Array.from({ length: sve.length / 7 }, (_, i) => `<tr>${sve.slice(i * 7, i * 7 + 7).map((d) => (d ? celija(x, d) : '<td class="prazan"></td>')).join('')}</tr>`).join(''); };
  dodaj('pravoslavni-kalendar', 'Православни календар', 'Православни календар Српске православне цркве: празници, светитељи и пост за сваки дан.', `
<section class="container vrh-strane kal-vrh"><h1>Православни календар</h1></section>
<section class="container"><div class="kal">
  <div class="kal-dan" id="kal-dan" aria-live="polite"><p class="kad-je"><span data-p="kad">Данас</span><button type="button" class="kal-danas" hidden>Назад на данас</button></p>
    <div class="kal-datum"><b data-p="broj">${t.broj}</b><p><span data-p="dan">${t.dan}</span><br><span data-p="mesec">${t.mesec}</span><br><small data-p="stari">${t.stari}</small></p></div>
    <h2 data-p="naziv">${e(t.naziv)}</h2><p data-p="opis">${e(t.opis)}</p><p class="kal-post"><span data-p="post">${t.post}</span> <span data-p="slovo">${t.slovo}</span></p></div>
  <div class="kal-slede"><h2>Следећи празници</h2><ul>${slede.map((p, i) => { const x = uDatum(p.datum); return `<li data-datum="${p.datum}"${i > 6 ? ' hidden' : ''}><b>${e(p.naziv)}</b><span>${x.getUTCDate()}. ${MESECI[x.getUTCMonth()]}</span><span class="jos">${doDana(p.datum)}</span></li>`; }).join('')}</ul></div>
  <div class="kal-meseci">${meseci.map((x, i) => `<section class="mesec${x === danas.slice(0, 7) ? ' vidi' : ''}" id="mesec-${x}"><div class="mesec-vrh"><h2 tabindex="-1">${imeMeseca(x)}</h2><p>${meseci[i - 1] ? `<a class="veza" href="#mesec-${meseci[i - 1]}"><span aria-hidden="true">←</span>${imeMeseca(meseci[i - 1])}</a>` : ''}${meseci[i + 1] ? `<a class="veza" href="#mesec-${meseci[i + 1]}">${imeMeseca(meseci[i + 1])}<span aria-hidden="true">→</span></a>` : ''}</p></div>
    <table class="mreza"><caption class="visually-hidden">${imeMeseca(x)}</caption><thead><tr>${[1, 2, 3, 4, 5, 6, 0].map((d) => `<th scope="col"><span class="visually-hidden">${DANI[d]}</span><span class="dugo" aria-hidden="true">${veliko(DANI[d])}</span><span class="kratko" aria-hidden="true">${veliko(DANI[d].slice(0, 3))}</span></th>`).join('')}</tr></thead><tbody>${mreza(x)}</tbody></table></section>`).join('')}
    <p class="kal-legenda sitno"><span class="post voda">пост на води</span><span class="post ulje">дозвољено уље</span><span class="post riba">дозвољена риба</span><span class="slovo">црвено слово</span><span>Мали број је датум по јулијанском календару.</span></p>
    <p class="sitno">Извори: ${e(KALENDAR[danas.slice(0, 7)].izvor)}. Крстовдан је посни дан, а врста поста се у изворима разликује.</p></div>
</div><script type="application/json" id="kal-podaci">${JSON.stringify(polja).replaceAll('<', '\\u003c')}</script></section>`);
}

const NEMA = { put: '404', naslov: 'Нема те стране', opis: 'Нема те стране.', tek: '404', html: `<section class="container vrh-strane"><h1>Нема те стране</h1><p class="podnaslov">Веза води на издање или вест које лист нема.</p><p><a class="veza" href="${u('depesa')}">Отвори Дневну депешу</a></p></section>` };

/* Омот стране */
const VEZE = [...MENI.map((r) => [r.put, r.ime]), ['depesa', 'Дневна депеша']];
const DODATNE = [['pretraga', 'Претрага'], ['svetinje', 'Светиња дана'], ['arhiva', 'Архива'], ['o-nama', 'О нама'], ['uredjivacka-politika', 'Уређивачка политика'], ['impresum', 'Импресум'], ['ispravke', 'Исправке'], ['kontakt', 'Контакт']];
const omotStrane = (s, koren, { glava = '', kraj = '' } = {}) => {
  const a = ([h, t], k = '') => `<li${k}><a href="${u(h)}"${h === s.tek ? ' aria-current="page"' : ''}>${t}</a></li>`;
  const dnevno = DNEVNO.map(([h, t]) => `<a href="${u(h)}"${h === s.tek ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  const naslov = s.naslov ? `${s.naslov} | Савез` : `Савез | ${LIST.vrsta}`;
  const put = s.glavna || s.put, adresa = `${LIST.adresa}/${put ? put + '/' : ''}`;
  return `<!DOCTYPE html>
<html lang="sr-Cyrl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(naslov)}</title>${glava}
<meta name="description" content="${e(s.opis)}">
<meta property="og:title" content="${e(naslov)}">
<meta property="og:description" content="${e(s.opis)}">
<meta property="og:locale" content="sr_RS">
<meta property="og:site_name" content="Савез">
<meta property="og:type" content="${s.clanak ? 'article' : 'website'}">
${s === NEMA ? '<meta name="robots" content="noindex">' : `<meta property="og:url" content="${adresa}">
<link rel="canonical" href="${adresa}">`}
<meta property="og:image" content="${LIST.adresa}/slike/logo-kvadrat.png">
<meta property="og:image:width" content="400">
<meta property="og:image:height" content="400">
<meta property="og:image:alt" content="Лого листа Савез">
<meta name="twitter:card" content="summary">
<link rel="icon" href="${koren}slike/ikona.png">
<script>document.documentElement.classList.add('js'); try { const m = localStorage.getItem('savez-tema'); if (m === 'light' || m === 'dark') document.documentElement.dataset.mode = m; } catch {}</script>
<link rel="stylesheet" href="${koren}savez.css?v=${VERZIJA}">
</head>
<body data-strana="${s.put ? 'unutra' : 'naslovna'}" data-koren="${koren}" data-verzija="${VERZIJA}">
<a class="preskoci" href="#sadrzaj">На садржај стране</a>
<header>
  <div class="container glava">
    <a class="logo" href="${u('')}" aria-label="Савез, насловна"><span></span></a>
    <div class="pomocni">
      ${dnevno}
      <a href="${u('arhiva')}"${s.tek === 'arhiva' ? ' aria-current="page"' : ''}>Архива</a>
      <a href="${u('o-nama')}"${s.tek === 'o-nama' ? ' aria-current="page"' : ''}>О нама</a>
      <span class="ikonice"><a class="lupa" href="${u('pretraga')}" aria-label="Претрага" title="Претрага"${s.tek === 'pretraga' ? ' aria-current="page"' : ''}>${LUPA}</a><button class="tema" type="button" aria-label="Тамна тема" title="Тамна тема">${MESEC}${SUNCE}</button></span>
      <button class="meni" type="button" aria-expanded="false" aria-controls="navigacija" aria-label="Мени"><span class="crtice" aria-hidden="true"><i></i><i></i><i></i></span></button>
    </div>
    <div class="izdanje"><p class="slogan">${e(LIST.slogan)}</p>${ulaz(NAJNOVIJE)}</div>
  </div>
  <div class="container"><hr class="dupla"></div>
  <div class="container"><div class="traka"><div class="dnevno">${dnevno}</div><nav id="navigacija" aria-label="Рубрике"><ul>${VEZE.map((v) => a(v, v[0] === 'depesa' ? ' class="depesa-veza"' : '')).join('')}${DODATNE.map((v) => a(v, ' class="samo-meni"')).join('')}</ul></nav></div></div>
</header>
<main id="sadrzaj" tabindex="-1">${s.html}<a class="na-vrh" href="#sadrzaj" aria-label="На врх стране"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M12 20V4.5M5 11.5l7-7 7 7"/></svg></a><div class="kraj"></div></main>
<footer class="podnozje"><div class="container">
  <div class="stubac">
    <div><a class="logo" href="${u('')}" aria-label="Савез, на насловну"><span></span></a><p class="slogan">${e(LIST.slogan)}</p></div>
    <div><h2>Рубрике</h2><ul class="dvoje">${VEZE.map((v) => a(v)).join('')}</ul></div>
    <div><h2>О листу</h2><ul>${DODATNE.map((v) => a(v)).join('')}</ul></div>
    <div class="izdavac"><h2>Издавач</h2><p>${e(LIST.izdavac)}, ${NAJNOVIJE.datum.slice(0, 4)}.<br>${e(LIST.sediste)}</p>${LIST.elektronskaAdresa ? `<p>${saPostom(LIST.elektronskaAdresa)}</p>` : ''}</div>
  </div>
</div></footer>
<script src="${koren}savez.js?v=${VERZIJA}"></script>${kraj}
<span id="nova-kartica" hidden>отвара се у новој картици</span>
</body>
</html>
`;
};

/* Писање */
const upisi = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const zajednicko = (kuda) => {
  fs.rmSync(kuda, { recursive: true, force: true });
  fs.cpSync(path.join(K, 'izvor'), kuda, { recursive: true });
  const css = path.join(kuda, 'savez.css');
  upisi(css, fs.readFileSync(css, 'utf8').replace(/(@import url\("[^"]+\.css)/g, `$1?v=${VERZIJA}`));
  for (const b of IZDANJA) upisi(path.join(kuda, 'izdanja', br(b) + '.json'), JSON.stringify({ ...b, napomena: napomenaIzdanja(b), uzDan: uzDan(b), rubrike: RUBRIKE.map((r) => [r.id, r.ime, r.odeljci.map((o) => [o.id, o.ime])]) }));
  for (const [m, v] of Object.entries(PRETRAGA)) upisi(path.join(kuda, 'pretraga', m + '.json'), JSON.stringify(v));
  upisi(path.join(kuda, 'izdanja/list.json'), JSON.stringify(LIST));
};

if (process.argv.includes('--pregled')) {
  const kuda = path.join(K, 'pregled'), k = (p) => (p ? p.replaceAll('/', '-') : 'naslovna');
  zajednicko(kuda);
  const h = (s) => s.replaceAll('%%', './').replace(/@@([^@]*)@@/g, (_, p) => '#' + k(p));
  upisi(path.join(kuda, 'strane.json'), '{\n' + [...strane, NEMA].map((s) => JSON.stringify(k(s.put)) + ':' + JSON.stringify({ naslov: s.naslov, tek: k(s.tek), html: h(s.html) })).join(',\n') + '\n}\n');
  const opis = '<meta name="claude:search" content="Сајт дневног листа Савез на српском, ћирилицом. Насловна са темом дана, рубрике, Дневна депеша са целим издањем, садржајем и изворима, архива, уређивачка политика и импресум. Новински изглед на белој подлози са великим логом, серифним насловима и бордо акцентом, у светлој и тамној теми. News site, daily newspaper.">';
  fs.copyFileSync(path.join(K, 'izvor/pregled.js'), path.join(kuda, 'pregled.js'));
  upisi(path.join(kuda, 'index.html'), h(omotStrane({ ...strane[0], naslov: '' }, './', { glava: '\n' + opis, kraj: `\n<script src="./pregled.js?v=${VERZIJA}"></script>` })));
  console.log('pregled:', strane.length, 'страна');
} else {
  const kuda = path.join(K, 'gotovo');
  zajednicko(kuda);
  fs.rmSync(path.join(kuda, 'pregled.js'), { force: true });
  for (const s of strane) {
    const koren = s.put ? '../'.repeat(s.put.split('/').length) : './';
    upisi(path.join(kuda, s.put, 'index.html'), omotStrane(s, koren).replaceAll('%%', koren).replace(/@@([^@]*)@@/g, (_, p) => koren + (p ? p + '/' : '')));
  }
  // Старе адресе које су већ биле јавне воде на нове
  for (const [stara, nova] of Object.entries({ 'kurs-evra': 'kursna-lista' })) upisi(path.join(kuda, stara, 'index.html'), `<!DOCTYPE html><html lang="sr-Cyrl"><meta charset="utf-8"><title>Савез</title><meta name="robots" content="noindex"><link rel="canonical" href="${LIST.adresa}/${nova}/"><meta http-equiv="refresh" content="0; url=../${nova}/"><p><a href="../${nova}/">Страна је премештена</a></p></html>\n`);
  // 404 се приказује на било којој дубини, па једина има пуне путање.
  upisi(path.join(kuda, '404.html'), omotStrane(NEMA, PUTANJA).replace(/@@([^@]*)@@/g, (_, p) => PUTANJA + (p ? p + '/' : '')));
  upisi(path.join(kuda, '.nojekyll'), '');
  console.log('gotovo:', strane.length + 1, 'страна, путања', PUTANJA);
}
