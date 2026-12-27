'use strict';
// Само за приватан преглед у једној страници: странице се мењају преко знака #. На GitHub Pages се не користи.
{
  const main = document.getElementById('sadrzaj'), mesta = new Map();
  let strane, sada = 'naslovna', klik = false, visina = 0;
  history.scrollRestoration = 'manual';
  document.addEventListener('click', (d) => {
    const a = d.target.closest?.('a[href^="#"]');
    if (!a) return;
    klik = true;
    if (a.hash === (location.hash || '#naslovna')) { klik = false; const m = document.getElementById(a.hash.slice(1)); if (m && m !== main) m.scrollIntoView(); else scrollTo(0, 0); }
  });
  addEventListener('scroll', () => { visina = scrollY; }, { passive: true });
  const idi = async (prvi) => {
    let h = location.hash.slice(1) || 'naslovna', mesto = '';
    const nov = klik; klik = false;
    if (h === 'sadrzaj') return main.focus();
    if (/^[rv]-/.test(h)) { mesto = h; h = /^depesa/.test(sada) ? sada : 'depesa'; }
    if (/^liga-/.test(h)) { mesto = h; h = 'sport'; }
    if (h !== sada) {
      try { strane ??= await (await fetch('./strane.json?v=' + document.body.dataset.verzija)).json(); } catch { return; }
      if (!prvi) mesta.set(sada, visina);
      const s = strane[h] || strane['404'];
      sada = h;
      main.innerHTML = s.html + '<div class="kraj"></div>';
      document.body.dataset.strana = h === 'naslovna' ? 'naslovna' : 'unutra';
      document.title = s.naslov ? `${s.naslov} | Савез` : 'Савез';
      document.querySelectorAll('header a, footer a').forEach((a) => { if (a.hash === '#' + s.tek && !a.classList.contains('logo')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      if (!mesto) scrollTo(0, nov || prvi ? 0 : mesta.get(h) || 0);
      if (!prvi) main.focus({ preventScroll: true });
    }
    if (mesto) document.getElementById(mesto)?.scrollIntoView();
    window.savezStrana();
  };
  addEventListener('hashchange', () => idi(false));
  idi(true);
}
