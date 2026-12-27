'use strict';
// Савез: тема, мени, садржај депеше и PDF. Све странице се читају и без ове датотеке.
{
  const koren = document.documentElement, tamni = matchMedia('(prefers-color-scheme: dark)');
  const put = document.body.dataset.koren, verzija = '?v=' + document.body.dataset.verzija;

  /* Тема */
  const tamna = () => (koren.dataset.mode || koren.dataset.theme || (tamni.matches ? 'dark' : 'light')) === 'dark';
  const natpis = () => document.querySelectorAll('.tema').forEach((b) => { b.innerHTML = (tamna() ? 'Светла' : 'Тамна') + '<span>&nbsp;тема</span>'; });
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

  window.savezStrana = () => { gdeSam(); kalendar(); strelica(); };
  window.savezStrana();
}
