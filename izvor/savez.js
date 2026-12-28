'use strict';
// Савез: тема, мени, садржај депеше и PDF. Све странице се читају и без ове датотеке.
{
  const koren = document.documentElement, tamni = matchMedia('(prefers-color-scheme: dark)');
  const put = document.body.dataset.koren, verzija = '?v=' + document.body.dataset.verzija;

  /* Тема */
  const tamna = () => (koren.dataset.mode || koren.dataset.theme || (tamni.matches ? 'dark' : 'light')) === 'dark';
  const natpis = () => document.querySelectorAll('.tema').forEach((b) => { const t = tamna() ? 'Светла тема' : 'Тамна тема'; b.title = t; b.setAttribute('aria-label', t); b.classList.toggle('tamna', tamna()); });
  document.querySelectorAll('.tema').forEach((b) => b.addEventListener('click', () => {
    koren.dataset.mode = tamna() ? 'light' : 'dark';
    try { localStorage.setItem('savez-tema', koren.dataset.mode); } catch {}
    natpis();
  }));
  tamni.addEventListener('change', natpis);
  const pazi = new MutationObserver(natpis);
  pazi.observe(koren, { attributes: true, attributeFilter: ['data-theme'] });
  natpis();

  /* Мени на телефону */
  const traka = document.querySelector('.traka'), meni = document.querySelector('.meni');
  const otvori = (da) => { traka.classList.toggle('otvoren', da); meni.setAttribute('aria-expanded', da); meni.setAttribute('aria-label', da ? 'Затвори мени' : 'Мени'); };
  meni.addEventListener('click', () => otvori(meni.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (d) => {
    if (d.key !== 'Escape') return;
    if (meni.getAttribute('aria-expanded') === 'true') { otvori(false); meni.focus(); }
    const s = document.querySelector('.sadrzaj.otvoren');
    if (s) { spisak(s, false); s.querySelector('button').focus(); }
  });

  /* Садржај депеше: прати где си, на телефону се отвара из траке при врху */
  const spisak = (s, da) => { s.classList.toggle('otvoren', da); s.querySelector('.sadrzaj-dugme').setAttribute('aria-expanded', da); };
  let ceka = false;
  const gdeSam = () => {
    ceka = false;
    const s = document.querySelector('.sadrzaj');
    if (!s) return;
    const prag = innerHeight * 0.3;
    let g = null, v = null;
    document.querySelectorAll('.grupa').forEach((x) => { if (x.getBoundingClientRect().top <= prag) g = x.id; });
    document.querySelectorAll('.grupa article').forEach((x) => { if (x.getBoundingClientRect().top <= prag) v = x.id; });
    const li = s.querySelector(`[data-r="${g}"]`) || s.querySelector('[data-r]');
    if (!li.classList.contains('sada')) {
      s.querySelectorAll('.sada').forEach((x) => x.classList.remove('sada'));
      li.classList.add('sada');
      s.querySelector('.gde').textContent = li.querySelector('a').textContent;
    }
    s.querySelectorAll('ol ol a').forEach((a) => { if (a.hash === '#' + v) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  };
  addEventListener('scroll', () => { if (!ceka) { ceka = true; requestAnimationFrame(gdeSam); } }, { passive: true });
  addEventListener('resize', gdeSam);

  /* PDF се прави у прегледачу из истих података које чита сајт */
  const ucitaj = (src) => new Promise((da, ne) => { const s = document.createElement('script'); s.src = src; s.onload = da; s.onerror = () => ne(new Error(src)); document.head.append(s); });
  const domacin = window.claude?.use?.('downloads'); // само у приватном прегледу на claude.ai
  let lib;
  const preuzmi = async (dugme) => {
    const poruka = document.querySelector('[data-pdf-poruka]'), n = dugme.dataset.pdf;
    dugme.disabled = true; dugme.setAttribute('aria-busy', 'true'); poruka.textContent = 'Правим PDF…';
    try {
      lib ??= ucitaj(put + 'pdf/pdfkit.standalone.js').then(() => ucitaj(put + 'pdf/pdf.js' + verzija));
      await lib;
      const blob = await window.savezPdf(put, n, verzija), ime = `Савез-${n}.pdf`;
      const d = await domacin;
      if (d) await d.save({ filename: ime, data: blob });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ime; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
      poruka.textContent = 'PDF је спреман.';
    } catch (x) { console.error(x); lib = undefined; poruka.textContent = 'PDF није направљен. Покушај поново.'; }
    dugme.disabled = false; dugme.removeAttribute('aria-busy');
  };

  document.addEventListener('click', (d) => {
    const x = d.target.closest?.('a, button');
    if (!x) return;
    if (x.dataset.pdf) preuzmi(x);
    if (x.classList.contains('sadrzaj-dugme')) spisak(x.parentElement, x.getAttribute('aria-expanded') !== 'true');
    if (x.matches('a')) { otvori(false); const s = x.closest('.sadrzaj'); if (s) spisak(s, false); }
  });
  /* Стрелица за повратак на врх: види се тек кад се одмакне од врха */
  const strelica = () => document.querySelectorAll('.na-vrh').forEach((x) => x.classList.toggle('vidi', scrollY > innerHeight * 0.75));
  addEventListener('scroll', strelica, { passive: true });
  document.addEventListener('click', (d) => {
    if (!d.target.closest?.('.na-vrh')) return;
    d.preventDefault();
    document.querySelector('.glava .logo')?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  strelica();

  /* Православни календар: данашњи дан по београдском времену, изабрани дан и листање месеци */
  const danaDo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const uDana = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'дан' : 'дана'}`;
  const kadJe = (n) => ({ '-1': 'Јуче', 0: 'Данас', 1: 'Сутра' }[n] || (n > 0 ? `За ${uDana(n)}` : `Пре ${uDana(-n)}`));
  let danas = null, dani = null;
  const mesec = (id, fokus) => { const m = document.getElementById(id); if (!m) return; document.querySelectorAll('.mesec').forEach((x) => x.classList.toggle('vidi', x === m)); if (fokus) m.querySelector('h2').focus({ preventScroll: true }); };
  const izaberi = (iso, pomeri) => {
    const d = dani[iso], p = document.getElementById('kal-dan');
    p.querySelectorAll('[data-p]').forEach((x) => { const t = x.dataset.p === 'kad' ? kadJe(danaDo(danas, iso)) : d[x.dataset.p]; if (x.textContent !== t) x.textContent = t; });
    p.querySelector('.kal-danas').hidden = iso === danas || !dani[danas];
    document.querySelectorAll('[data-dan]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.dan === iso));
    if (pomeri && p.getBoundingClientRect().top < 0) p.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const kalendar = () => {
    const izvor = document.getElementById('kal-podaci');
    if (!izvor) return;
    dani = JSON.parse(izvor.textContent);
    danas = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    let ima = 0;
    document.querySelectorAll('.kal-slede li').forEach((x) => { const n = danaDo(danas, x.dataset.datum); x.hidden = n < 1 || ++ima > 7; x.querySelector('.jos').textContent = kadJe(n).toLowerCase(); });
    const stari = document.querySelector('.mreza .danas'), novi = document.querySelector(`[data-dan="${danas}"]`);
    if (stari !== novi) { stari?.classList.remove('danas'); stari?.removeAttribute('aria-current'); novi?.classList.add('danas'); novi?.setAttribute('aria-current', 'date'); }
    if (novi) mesec('mesec-' + danas.slice(0, 7));
    izaberi(novi ? danas : document.querySelector('[data-dan][aria-pressed="true"]').dataset.dan);
  };
  document.addEventListener('click', (d) => {
    const x = d.target.closest?.('[data-dan], .kal-danas, .mesec-vrh a');
    if (!x || !dani) return;
    if (x.dataset.dan) izaberi(x.dataset.dan, true);
    else if (x.matches('a')) { d.preventDefault(); mesec(x.hash.slice(1), true); }
    else { mesec('mesec-' + danas.slice(0, 7)); izaberi(danas); document.querySelector('.mreza .danas')?.focus({ preventScroll: true }); }
  });

  /* Претрага: ћирилица и латиница, са квачицама и без њих, своде се на исти облик („Дачић“, „Dačić“ и „dacic“ су исто) */
  const SLOVA = Object.fromEntries('а a б b в v г g д d ђ dj е e ж z з z и i ј j к k л l љ lj м m н n њ nj о o п p р r с s т t ћ c у u ф f х h ц c ч c џ dz ш s đ dj'.split(' ').reduce((n, x, i, a) => (i % 2 ? n : [...n, [x, a[i + 1]]]), []));
  const svedi = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[а-џđ]/g, (c) => SLOVA[c] ?? c);
  const RECI = /[\p{L}\p{N}]+/gu;
  const reci = (t) => [...t.matchAll(RECI)].map((m) => ({ r: svedi(m[0]), od: m.index, do: m.index + m[0].length }));
  // 3 иста реч, 2 почиње тако, 1 други падеж исте речи (Србија, Србије, Србијом)
  const slaze = (r, x) => (r === x.t ? 3 : r.startsWith(x.t) ? 2 : x.osnova && r.startsWith(x.osnova) && r.length - x.osnova.length <= 3 ? 1 : 0);
  // без наставка: „Београдом“ нађе и „Београд“, а „председник“ и „председничке“
  const osnova = (t) => { const o = (t.match(/^(.{4,})(?:ima|ama|om|em|og|eg|oj|ih|im)$/) || t.match(/^(.{3,})[aeiou]$/) || [])[1] || t, k = o.length > 6 ? o.replace(/[kc]+$/, '') : o; return k === t ? '' : k; };
  const upitReci = (q) => [...new Set((q.match(RECI) || []).map(svedi))].map((t) => ({ t, osnova: osnova(t) }));
  const oznaci = (el, t, upit, od = 0, kraj = t.length) => {
    let p = od;
    for (const w of reci(t)) if (w.od >= od && w.do <= kraj && upit.some((x) => slaze(w.r, x))) { const m = document.createElement('mark'); m.textContent = t.slice(w.od, w.do); el.append(t.slice(p, w.od), m); p = w.do; }
    el.append(t.slice(p, kraj));
    return el;
  };
  const isecak = (v, upit) => { // део текста око прве нађене речи, ако све речи већ нису у наслову или најави
    const ima = (l) => upit.every((x) => l.some((w) => slaze(w.r, x))), uNajavi = ima(v.w.n) || ima(v.w.j), prva = !uNajavi && v.w.t.find((w) => upit.some((x) => slaze(w.r, x)));
    if (!prva) return oznaci(document.createElement('p'), v.j, upit);
    let od = Math.max(0, prva.od - 70), kraj = Math.min(v.t.length, prva.do + 110);
    if (od) od = v.t.indexOf(' ', od) + 1;
    if (kraj < v.t.length) kraj = v.t.lastIndexOf(' ', kraj);
    const p = document.createElement('p');
    if (od) p.append('… ');
    oznaci(p, v.t, upit, od, Math.max(kraj, prva.do));
    if (kraj < v.t.length) p.append(' …');
    return p;
  };
  const uVestima = {}, NA_STRANI = 20;
  const ucitajMesec = (m) => (uVestima[m] ??= fetch(`${put}pretraga/${m}.json${verzija}`).then((o) => { if (!o.ok) throw new Error(m); return o.json(); }).then((l) => l.map((v) => ({ ...v, w: { n: reci(v.n), j: reci(v.j), t: reci(v.t), o: reci(v.o.join(' ')) } }))).catch((x) => { delete uVestima[m]; throw x; }));
  const TEZINA = { n: 10, j: 4, o: 3, t: 1 };
  const ocena = (v, upit) => { let zbir = 0; for (const x of upit) { let naj = 0; for (const polje in TEZINA) for (const w of v.w[polje]) { const s = slaze(w.r, x) * TEZINA[polje]; if (s > naj) naj = s; } if (!naj) return 0; zbir += naj; } return zbir; };
  const red = (v, upit) => {
    const li = document.createElement('li'), h = document.createElement('h2'), a = document.createElement('a'), d = document.createElement('div'), k = document.createElement('p');
    a.href = `${put}${v.p}/`; h.append(oznaci(a, v.n, upit));
    const [g, m, dan] = v.d.split('-').map(Number);
    k.className = 'sitno kad'; k.textContent = `${v.o.join(', ')} · ${dan}. ${m}. ${g}. у ${v.s}`;
    d.append(isecak(v, upit), k); li.append(h, d);
    return li;
  };
  let trazenje = 0;
  const trazi = async (q, koliko = NA_STRANI, mesecaZa = 3) => {
    const f = document.querySelector('.trazi[data-meseci]'), ul = document.getElementById('rezultati-pretrage'), poruka = document.getElementById('nadjeno'), jos = document.getElementById('jos-pretrage');
    const broj = ++trazenje, upit = upitReci(q), svi = f.dataset.meseci.split(','), sad = svi.slice(0, mesecaZa);
    if (!upit.length || q.trim().length < 2) { ul.replaceChildren(); jos.hidden = true; poruka.textContent = 'Тражи по свим издањима, ћирилицом или латиницом.'; return; }
    try {
      const vesti = (await Promise.all(sad.map(ucitajMesec))).flat();
      if (broj !== trazenje) return;
      const nadjene = vesti.map((v) => [ocena(v, upit), v]).filter(([o]) => o).sort((x, y) => y[0] - x[0] || y[1].d.localeCompare(x[1].d));
      ul.replaceChildren(...nadjene.slice(0, koliko).map(([, v]) => red(v, upit)));
      const n = nadjene.length, starije = svi.length > sad.length;
      poruka.textContent = (n ? `Нађено: ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'вест' : 'вести'}` : `Нема вести за „${q.trim()}“`) + (starije ? ' у новијим издањима.' : '.') + (n || starije ? '' : ' Пробај краћу реч или само име.');
      jos.hidden = !(n > koliko || starije);
      jos.textContent = n > koliko ? 'Прикажи још' : 'Тражи и у старијим издањима';
      jos.onclick = () => (n > koliko ? trazi(q, koliko + NA_STRANI, mesecaZa) : trazi(q, koliko, mesecaZa + 6));
    } catch (x) { if (broj === trazenje) { console.error(x); ul.replaceChildren(); jos.hidden = false; jos.textContent = 'Покушај поново'; jos.onclick = () => trazi(q, koliko, mesecaZa); poruka.textContent = 'Претрага се није учитала.'; } }
  };
  const pretraga = () => {
    const f = document.querySelector('.trazi[data-meseci]');
    if (!f) return;
    const polje = f.elements.q, q = new URLSearchParams(location.search).get('q') || '';
    let sat;
    const pamti = () => { try { history.replaceState(null, '', polje.value.trim() ? '?q=' + encodeURIComponent(polje.value.trim()) : location.pathname); } catch {} };
    polje.addEventListener('input', () => { clearTimeout(sat); sat = setTimeout(() => { trazi(polje.value); pamti(); }, 160); });
    f.addEventListener('submit', (d) => { d.preventDefault(); clearTimeout(sat); trazi(polje.value); pamti(); });
    if (q) { polje.value = q; trazi(q); } else if (matchMedia('(hover: hover)').matches) polje.focus({ preventScroll: true });
  };

  /* Прогноза: веза ка месту (#mesto-…) отвара баш то место */
  const mesto = () => { const x = /^#mesto-/.test(location.hash) && document.getElementById(location.hash.slice(1)); if (x) { x.open = true; x.scrollIntoView(); } };
  addEventListener('hashchange', mesto);

  window.savezStrana = () => { gdeSam(); mesto(); kalendar(); strelica(); pretraga(); };
  window.savezStrana();
}
