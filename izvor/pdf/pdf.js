'use strict';
// Слаже PDF једног издања: А4, два ступца, лого, вести по рубрикама, извори и импресум.
{
  const MM = 72 / 25.4, S = 210 * MM, V = 297 * MM, IVICA = 15 * MM, RAZMAK = 7 * MM, SIR = (S - 2 * IVICA - RAZMAK) / 2, DNO = V - 17 * MM;
  const MASTILO = '#1b1713', SIVO = '#6b6257', LINIJA = '#c9c0ae', TAMNA = '#5a5248', BORDO = '#6b1021', PAPIR = '#fbf6e8', STUB = '#b8ad97';
  const MESECI = 'јануар фебруар март април мај јун јул август септембар октобар новембар децембар'.split(' ');
  const DANI = 'недеља понедељак уторак среда четвртак петак субота'.split(' ');
  const viseIzvora = (s) => { const d = s.split(/, (?=\D)/).filter((x) => !/^(преко|прогноза|од) /.test(x)); return d.length > 1 || / и /.test(d[0].split(' преко')[0]); };
  const uzmi = async (p) => { const o = await fetch(p); if (!o.ok) throw new Error(p + ' ' + o.status); return o; };
  const bajtovi = async (p) => (await uzmi(p)).arrayBuffer();
  const datum = (iso) => { const [g, m, d] = iso.split('-').map(Number); return `${DANI[new Date(Date.UTC(g, m - 1, d)).getUTCDay()]}, ${d}. ${MESECI[m - 1]} ${g}.`; };

  window.savezPdf = async (put, n, verzija = '') => {
    const slova = { obicno: 'spectral-400.ttf', srednje: 'spectral-500.ttf', kurziv: 'spectral-400i.ttf', naslov: 'source-serif-900.ttf', ro: 'noto-ro.ttf' };
    const [b, L, logo, ...fontovi] = await Promise.all([uzmi(`${put}izdanja/${n}.json${verzija}`).then((o) => o.json()), uzmi(`${put}izdanja/list.json${verzija}`).then((o) => o.json()), bajtovi(put + 'pdf/logo.png'), ...Object.values(slova).map((f) => bajtovi(put + 'pdf/' + f))]);
    const doc = new window.PDFDocument({ size: 'A4', margin: 0, bufferPages: true, autoFirstPage: false, lang: 'sr-Cyrl', info: { Title: `Савез, издање бр. ${n}`, Author: L.autor.replace(/^ろ \((.*)\)$/, '$1'), Subject: L.slogan } });
    const komadi = [];
    const kraj = new Promise((da, ne) => { doc.on('data', (d) => komadi.push(d)); doc.on('end', () => da(new Blob(komadi, { type: 'application/pdf' }))); doc.on('error', ne); });
    Object.keys(slova).forEach((ime, i) => doc.registerFont(ime, fontovi[i]));

    /* Текст: сопствени прелом редова, да пасус може да пређе у други стубац */
    const sirina = (t, f, v) => [...t.matchAll(/ろ+|[^ろ]+/g)].reduce((z, [d]) => z + doc.font(d[0] === 'ろ' ? 'ro' : f).fontSize(v).widthOfString(d), 0);
    const red = (t, x, y, f, v, boja) => { for (const [d] of t.matchAll(/ろ+|[^ろ]+/g)) { const jap = d[0] === 'ろ'; doc.font(jap ? 'ro' : f).fontSize(v).fillColor(boja).text(d, x, y + (jap ? 0 : 0), { lineBreak: false, baseline: 'alphabetic' }); x += doc.widthOfString(d); } };
    const prelomi = (t, f, v, w) => { const o = []; let r = ''; for (const rec of t.split(' ')) { const p = r ? r + ' ' + rec : rec; if (r && sirina(p, f, v) > w) { o.push(r); r = rec; } else r = p; } if (r) o.push(r); return o; };

    const uravnotezi = (t, f, v, w) => { const n = prelomi(t, f, v, w).length; let u = w; while (n > 1 && u > w * 0.5 && prelomi(t, f, v, u - 6).length === n) u -= 6; return prelomi(t, f, v, u); };

    /* Ток кроз ступце */
    let strana = 0, stubac = 0, y = 0, vrh = 0;
    const X = () => IVICA + stubac * (SIR + RAZMAK);
    const nova = () => { doc.addPage(); doc.rect(0, 0, S, V).fill(PAPIR); strana++; stubac = 0; vrh = y = IVICA; };
    const crta = (x, yy, w, boja = LINIJA, d = 0.5) => doc.moveTo(x, yy).lineTo(x + w, yy).lineWidth(d).strokeColor(boja).stroke();
    const dupla = (x, yy, w) => { crta(x, yy, w, TAMNA, 0.6); crta(x, yy + 2.2, w, TAMNA, 0.6); };
    const dalje = () => { if (stubac === 0) { stubac = 1; y = vrh; } else nova(); };
    const treba = (h) => { if (y + h > DNO) dalje(); };
    const naVrhu = () => y <= vrh + 0.1;
    const pasus = (t, { f = 'obicno', v = 9.4, k = 1.36, boja = MASTILO, w = SIR, dx = 0, posle = 5, uz = 0, crtica = false } = {}) => {
      if (crtica) t = `— ${t}`; // одговор у разговору: бордо цртица
      const r = f === 'naslov' ? uravnotezi(t, f, v, w - dx) : prelomi(t, f, v, w - dx), h = v * k;
      r.forEach((x, i) => {
        // без усамљеног првог или последњег реда
        const zajedno = (i === 0 && r.length > 1) || (i === r.length - 2 && i > 0) ? 2 : 1;
        treba(h * zajedno + (i >= r.length - 2 ? uz : 0)); // uz: простор за ред са изворима
        if (crtica && !i) { crta(X() + dx, y + v * 0.72, sirina('—', f, v), BORDO, 1.5); red(x.slice(2), X() + dx + sirina('— ', f, v), y + v * 0.98, f, v, boja); } else red(x, X() + dx, y + v * 0.98, f, v, boja);
        y += h;
      });
      y += posle;
    };
    const visina = (t, f, v, k, w = SIR) => prelomi(t, f, v, w).length * v * k;

    const deo = (d, i, svi) => {
      if (typeof d === 'string' || d.t === 'pasus') return pasus(d.tekst || d, { uz: i === svi.length - 1 ? 24 : 0 });
      const naslov = (rezerva) => { if (d.naslov) { treba(18 + rezerva); y += 3; pasus(d.naslov, { f: 'srednje', v: 9.4, posle: 3 }); } };
      const izvor = () => { if (d.izvor) pasus(d.izvor, { v: 7.6, boja: SIVO, posle: 7 }); else y += 5; };
      if (d.t === 'tok') {
        treba(42); y += 3; pasus(d.naslov || 'Ток догађаја', { f: 'naslov', v: 10.6, k: 1.2, posle: 3 });
        const vise = new Set(d.uneseno.map((r) => r.datum)).size > 1;
        d.uneseno.forEach((r) => { const t = `${r.tekst}${/[.!?]$/.test(r.tekst) ? '' : '.'}${r.ispravka ? ` Исправка: ${r.ispravka}` : ''}`; treba(24); red(r.sat, X(), y + 8.6, 'srednje', 8.6, BORDO); pasus(`${vise ? datum(r.datum).split(', ')[1].replace(/ \d{4}\.$/, '') + ': ' : ''}${t}`, { dx: 34, posle: 3 }); });
        y += 4; return;
      }
      if (d.t === 'medjunaslov') { treba(42); y += 3; return pasus(d.tekst, { f: 'naslov', v: 10.6, k: 1.2, posle: 2 }); }
      if (d.t === 'stavovi') { naslov(24); d.redovi.forEach((r) => { treba(36); pasus(r.tema, { f: 'srednje', v: 8.6, boja: BORDO, posle: 1 }); pasus(r.tekst, { posle: r.izvor.length ? 1 : 5 }); if (r.izvor.length) pasus(r.izvor.map((x) => x[0]).join(', '), { v: 7.6, boja: SIVO, posle: 5 }); }); if (d.napomena) pasus(d.napomena, { v: 7.6, boja: SIVO, posle: 7 }); return; }
      if (d.t === 'govornici') { treba(48); pasus(d.uvod, { posle: 3 }); d.redovi.forEach((r) => { treba(28); crta(X(), y + 6.5, 6, BORDO, 1.2); pasus(r.ime, { f: 'srednje', dx: 12, posle: r.uloga ? 0 : 4 }); if (r.uloga) pasus(r.uloga, { dx: 12, posle: 4 }); }); y += 3; return; }
      if (d.t === 'lista') return d.stavke.forEach((x) => { treba(14); crta(X(), y + 6.5, 6, BORDO, 1.2); pasus(x, { dx: 12, posle: 2 }); });
      if (d.t === 'stubici') {
        naslov(d.redovi.length * 14);
        const max = d.najvise || Math.max(...d.redovi.map((r) => r[1])), o = 92, w = SIR - o - 40;
        d.redovi.forEach(([ime, x], i) => {
          const r = prelomi(ime, 'obicno', 8.2, o - 6), h = Math.max(13, r.length * 9.8 + 2); treba(h);
          r.forEach((t, j) => red(t, X(), y + 8.4 + j * 9.8, 'obicno', 8.2, MASTILO));
          const sv = (w * x) / max; doc.rect(X() + o, y + 1.5, sv, 8.5).fill(i === d.istakni ? BORDO : STUB);
          red(x.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(x) ? 0 : 2 }), X() + o + sv + 4, y + 8.6, 'srednje', 8.2, MASTILO); y += h;
        });
        y += 3; return izvor();
      }
      if (d.t === 'brojke') {
        d.redovi.forEach(([broj, t]) => { const r = prelomi(t, 'obicno', 8.8, SIR - 62), h = Math.max(20, r.length * 11.4 + 5); treba(h); red(broj, X(), y + 14, 'naslov', 14, MASTILO); r.forEach((x, j) => red(x, X() + 62, y + (r.length > 1 ? 9 : 13) + j * 11.4, 'obicno', 8.8, MASTILO)); y += h; });
        y += 3; return izvor();
      }
      if (d.t === 'rezultati') {
        deo({ t: 'stubici', naslov: `${d.konacno ? 'Коначни' : 'Прелиминарни'} резултати${d.ciji ? ` ${d.ciji}` : ''}, у процентима`, redovi: d.redovi, najvise: d.najvise, istakni: -1 }, i, svi); y -= 5;
        if (d.ishod) pasus(`${d.ishod} ${d.potvrda}`, { f: 'srednje', posle: 3 });
        return pasus(d.opis ? `${d.opis} Извор: ${d.izvor}.` : `Обрађено је ${d.obradjeno.toLocaleString('de-DE')} одсто ${d.jedinica || 'гласова'}, пресек у ${d.presek}. Извор: ${d.izvor}.`, { v: 7.6, boja: SIVO, posle: 7 });
      }
      if (d.t === 'ispravke') { d.redovi.forEach((r) => pasus(`Исправка, ${r.kada}. ${r.tekst}`, { f: 'srednje', v: 8.6, boja: BORDO, posle: 5 })); return; }
      if (d.t === 'ispravljena') return pasus(`Исправљена вест: ${d.naslov}, издање бр. ${d.broj}.`, { uz: i === svi.length - 1 ? 24 : 0 });
      if (d.t === 'intervju') { d.redovi.forEach((r) => { treba(48); pasus(r.pitanje, { f: 'naslov', posle: 2 }); r.odgovor.forEach((x, i) => pasus(x, { crtica: !i, posle: i === r.odgovor.length - 1 ? 10 : 5 })); }); return pasus(d.potpis, { v: 8.2, boja: SIVO, posle: 7 }); }
      if (d.t === 'gradovi') {
        const v = 8.2, h = 10.8, spisak = (l) => l.forEach((m) => {
          const redovi = m.dani.map((x) => [x, prelomi(x.opis, 'obicno', v, SIR - 116)]);
          treba(13 + redovi.reduce((z, [, r]) => z + r.length * h, 0)); red(m.ime, X(), y + 8.8, 'srednje', 8.8, MASTILO); y += 13;
          redovi.forEach(([x, r]) => { red(x.dan, X(), y + 8, 'obicno', v, SIVO); red(`${x.min} до ${x.max} °C`, X() + 56, y + 8, 'srednje', v, MASTILO); r.forEach((t, j) => red(t, X() + 116, y + 8 + j * h, 'obicno', v, MASTILO)); y += r.length * h; });
          y += 5;
        });
        const naslovGrupe = (t, vel, mesta = 80) => { treba(mesta); y += 4; pasus(t, { f: 'naslov', v: vel, k: 1.2, posle: 4 }); };
        naslovGrupe(d.naslov, 12, 120);
        d.grupe.forEach((g) => { naslovGrupe(g.ime, 10.6); spisak(g.mesta); });
        return pasus(d.napomena, { v: 7.6, boja: SIVO, posle: 7 });
      }
      if (d.t === 'tabela') {
        naslov(26);
        const kol = d.redovi[0].length, zaglavlje = d.redovi[0][0] === '';
        const prva = kol === 2 ? Math.min(SIR * 0.42, Math.max(...d.redovi.map((r) => sirina(r[0], 'srednje', 8.6))) + 10) : Math.max(...d.redovi.map((r) => sirina(r[0], 'srednje', 8.6))) + 8;
        const ost = (SIR - prva) / (kol - 1);
        const sir = d.redovi[0].map((_, i) => (i ? (kol === 4 ? [0, 0.24, 0.24, 0.52][i] * (SIR - prva) : ost) : prva));
        d.redovi.forEach((r, i) => {
          const c = r.map((t, j) => (t ? prelomi(t, j && !(zaglavlje && !i) ? 'obicno' : 'srednje', 8.6, sir[j] - 6) : [])), h = Math.max(...c.map((x) => x.length)) * 11.2 + 6;
          treba(h); if (i && !naVrhu()) crta(X(), y, SIR);
          let x = X(); c.forEach((l, j) => { l.forEach((t, m) => red(t, x, y + 11 + m * 11.2, j && !(zaglavlje && !i) ? 'obicno' : 'srednje', 8.6, MASTILO)); x += sir[j]; }); y += h;
        });
        y += 4; return izvor();
      }
    };

    /* Прва страна */
    nova();
    const lw = 92 * MM, lh = (lw * 188) / 700;
    doc.image(logo, IVICA, y, { width: lw });
    const desno = (t, yy, f, v, boja) => red(t, S - IVICA - sirina(t, f, v), yy, f, v, boja);
    desno(L.slogan, y + lh - 38, 'srednje', 10, MASTILO); desno(`Издање бр. ${n}`, y + lh - 25, 'obicno', 9, SIVO); desno(b.mesto, y + lh - 12, 'obicno', 9, SIVO); desno(datum(b.datum), y + lh, 'obicno', 9, SIVO);
    y += lh + 10; dupla(IVICA, y, S - 2 * IVICA); y += 14; vrh = y;

    if (b.misao) {
      const m = b.misao; pasus('Мисао дана', { f: 'srednje', v: 8.6, boja: BORDO, posle: 1 });
      pasus(`„${m.citat}“`, { f: 'obicno', v: 15, k: 1.18, posle: 3 }); pasus(m.autor, { v: 8.6, posle: 0 }); pasus(m.delo + (m.prevod ? `, превод: ${m.prevod}` : ''), { f: 'kurziv', v: 8.6, posle: 12 });
    }
    const rubrika = (ime, rezerva) => { if (!naVrhu()) y += 8; treba(34 + rezerva); dupla(X(), y, SIR); y += 9; pasus(ime, { f: 'naslov', v: 17, k: 1.12, posle: 7 }); };
    const liga = (l) => {
      const v = 8.6, h = 13, desno2 = (t, x, yy, f, vel, boja) => red(t, x - sirina(t, f, vel), yy, f, vel, boja), k1 = SIR - 48;
      treba(62 + 5 * h); if (!naVrhu()) { crta(X(), y, SIR); y += 8; }
      pasus(l.naziv, { f: 'naslov', v: 12.6, k: 1.12, posle: 3 }); pasus(l.stanje, { v: 8.6, posle: 4 });
      const vrsta = (r, glava) => { const bo = glava ? SIVO : MASTILO, z = glava ? 7.6 : v; if (!glava) crta(X(), y, SIR); red(r[0], X(), y + 9.4, 'obicno', z, SIVO); red(r[1], X() + 18, y + 9.4, 'obicno', z, bo); desno2(r[2], X() + k1, y + 9.4, 'obicno', z, bo); desno2(r[3], X() + SIR, y + 9.4, glava ? 'obicno' : 'srednje', z, bo); y += h; };
      const glava = () => vrsta(['', 'Клуб', 'Одиграно', 'Бодови'], true);
      glava(); l.tabela.forEach((r, i) => { const s = strana, st = stubac; treba(h); if (s !== strana || st !== stubac) glava(); vrsta([`${i + 1}.`, ...r.map(String)]); });
      y += 6;
      for (const [ime, k] of [['Последње', l.poslednje], ['Наредно', l.naredno]]) if (k) { treba(40); pasus(`${ime}, ${k.kolo}. коло, ${k.kada}`.replace(/\.$/, ''), { f: 'srednje', v: 8.6, posle: 1 }); pasus(k.redovi.map(([a, c, r]) => `${a} - ${c}${r ? ' ' + r : ''}`).join(', ') + '.', { v: 8.6, posle: 4 }); }
      pasus(`Стање: ${l.presek} ${viseIzvora(l.izvor) ? 'Извори' : 'Извор'}: ${l.izvor}`, { v: 7.6, boja: SIVO, posle: 6 });
    };
    for (const [id, ime, odeljci] of b.rubrike) {
      const vesti = b.vesti.filter((v) => v.rubrika === id), lige = (id === 'sport' && b.prvenstva) || [];
      if (lige.length) { rubrika(ime, 130); lige.forEach(liga); y += 4; }
      vesti.forEach((v, i) => {
        const odeljak = v.odeljak && odeljci.find(([o]) => o === v.odeljak);
        const glavna = v.id === b.naslovna.glavna, f = glavna ? 17 : 12.6, h = visina(v.naslov, 'naslov', f, 1.12) + (v.podnaslov ? visina(v.podnaslov, 'srednje', 9.4, 1.32) + 6 : 0) + (odeljak ? 12 : 0) + 34;
        if (!i && !lige.length) rubrika(ime, h); else { if (!naVrhu()) y += 3; treba(h + 8); if (!naVrhu()) { crta(X(), y, SIR); y += 8; } }
        if (odeljak) pasus(odeljak[1], { f: 'srednje', v: 8.6, boja: BORDO, posle: 1 });
        pasus(v.naslov, { f: 'naslov', v: f, k: 1.12, posle: 4 });
        if (v.podnaslov) pasus(v.podnaslov, { f: 'srednje', v: 9.4, k: 1.32, posle: 5 });
        v.telo.forEach(deo);
        y -= 1; pasus(`Објављено у ${v.objavljeno}${v.izmenjeno ? `, измењено у ${v.izmenjeno}` : ''}. ${viseIzvora(v.izvor) ? 'Извори' : 'Извор'}: ${v.izvor}`, { v: 7.6, boja: SIVO, posle: 6 });
      });
    }
    if (b.svetinja) {
      const s = b.svetinja; rubrika('Светиња дана', 80); pasus(s.naziv, { f: 'naslov', v: 12.6, k: 1.12, posle: 4 }); pasus(s.najava, { f: 'srednje', v: 9.4, k: 1.32, posle: 5 }); s.telo.forEach(deo);
      y -= 1; pasus(`Објављено у ${s.objavljeno}${s.izmenjeno ? `, измењено у ${s.izmenjeno}` : ''}. ${viseIzvora(s.izvor) ? 'Извори' : 'Извор'}: ${s.izvor}`, { v: 7.6, boja: SIVO, posle: 6 });
    }
    if (b.uzDan) {
      rubrika('Курсна листа и календар', 90);
      b.uzDan.forEach((d, i) => {
        treba(80); if (i) { crta(X(), y, SIR); y += 8; }
        pasus(d.ime, { f: 'srednje', v: 8.6, boja: BORDO, posle: 1 }); pasus(d.veliko + (d.jedinica ? ` ${d.jedinica}` : ''), { f: 'naslov', v: 15, k: 1.12, posle: 4 });
        if (d.valute) deo({ t: 'tabela', redovi: [['', 'Јединица', 'Динара'], ...d.valute.slice(1).map(([ime, , j, x]) => [ime, j, x])] });
        d.redovi.forEach((t) => pasus(t, { posle: 3 })); pasus(`${viseIzvora(d.izvor) ? 'Извори' : 'Извор'}: ${d.izvor}.`, { v: 7.6, boja: SIVO, posle: 6 });
      });
    }
    rubrika('Коришћени извори', 30); pasus(b.izvori.join(', ') + '.', { v: 8.6, posle: 5 }); pasus(b.napomena, { v: 7.6, boja: SIVO, posle: 8 });
    rubrika('Импресум', 110);
    [['Основан', L.osnovan], ['Оснивач', L.osnivac], ['Издавач', L.izdavac], ['Главни уредник', L.glavniUrednik], ['Аутор текстова', `${L.autor}, вештачка интелигенција`], ['Седиште', L.sediste], ...(L.elektronskaAdresa ? [['Електронска адреса', L.elektronskaAdresa]] : [])].forEach(([a, t]) => {
      const r = prelomi(t, 'obicno', 8.6, SIR - 92), h = r.length * 11.6 + 2; treba(h); red(a, X(), y + 8.6, 'obicno', 8.6, SIVO); r.forEach((x, j) => red(x, X() + 92, y + 8.6 + j * 11.6, 'obicno', 8.6, MASTILO)); y += h;
    });

    for (let i = 0; i < strana; i++) {
      doc.switchToPage(i); crta(IVICA, V - 13.5 * MM, S - 2 * IVICA);
      red(`Савез, издање бр. ${n}, ${datum(b.datum)}`, IVICA, V - 9.5 * MM, 'obicno', 8, SIVO);
      const t = `${i + 1}`; red(t, S - IVICA - sirina(t, 'srednje', 8), V - 9.5 * MM, 'srednje', 8, MASTILO);
    }
    doc.end();
    return kraj;
  };
}
