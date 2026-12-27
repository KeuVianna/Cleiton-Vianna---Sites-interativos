// Vitrine de vídeos: prévia muda ao passar o mouse (ou no cartão do meio, no celular) e janela com o vídeo inteiro.
// O arquivo grande só é baixado quando a pessoa abre o vídeo.
const $ = (s) => document.querySelector(s);

export function initVideos() {
  const cards = [...document.querySelectorAll('.vid')];
  const box = $('#player');
  if (!cards.length || !box || !box.showModal) return; // sem <dialog>, o link abre o arquivo
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const save = navigator.connection && navigator.connection.saveData;
  const film = $('#playerVideo'), title = $('#playerTitle'), text = $('#playerText'), want = $('#playerWant');

  let live = null;
  const tell = (name, detail) => dispatchEvent(new CustomEvent(name, { detail }));
  function stop() {
    if (!live) return;
    const v = live.querySelector('video');
    live.classList.remove('is-live');
    if (v) v.pause();
    live = null;
  }
  function preview(card) {
    if (card === live) return;
    stop();
    if (!card) return;
    tell('vitrine:destaque', cards.indexOf(card));
    if (calm || save) return;
    live = card;
    let v = card.querySelector('video');
    if (!v) {
      v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true;
      v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
      v.src = card.dataset.previa;
      v.addEventListener('playing', () => { if (live === card) card.classList.add('is-live'); });
      card.querySelector('.vid__img').appendChild(v);
    }
    v.play().then(() => { if (live === card) card.classList.add('is-live'); }).catch(() => {});
  }

  if (hover) {
    cards.forEach((c) => {
      c.addEventListener('pointerenter', () => preview(c));
      c.addEventListener('pointerleave', () => { if (live === c) stop(); });
    });
  } else {
    // no toque, a prévia roda só no cartão mais visível da fileira
    const seen = new Map();
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => seen.set(e.target, e.intersectionRatio));
      const best = cards.find((c) => (seen.get(c) || 0) > 0.95);
      preview(box.open ? null : best || null);
    }, { threshold: [0, 0.5, 0.96] });
    cards.forEach((c) => io.observe(c));
  }
  cards.forEach((c) => c.addEventListener('focus', () => preview(c)));

  function open(card) {
    stop();
    const name = card.querySelector('h3').textContent;
    title.textContent = name;
    text.textContent = card.dataset.sobre;
    film.poster = card.querySelector('img').getAttribute('src');
    film.src = card.getAttribute('href');
    const n = ((window.SITE_CONFIG || {}).whatsapp || '').replace(/\D/g, '');
    want.hidden = !n;
    want.href = `https://wa.me/${n}?text=${encodeURIComponent(`Olá, Cleiton! Vi o vídeo “${name}” no seu site e quero conversar sobre um vídeo pro meu negócio.`)}`;
    document.documentElement.style.overflow = 'hidden';
    box.showModal();
    tell('vitrine:abriu');
    film.play().catch(() => {});
  }
  cards.forEach((c) => c.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    open(c);
  }));
  box.addEventListener('close', () => {
    film.pause(); film.removeAttribute('src'); film.load();
    document.documentElement.style.overflow = '';
    tell('vitrine:fechou');
  });
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  $('#playerClose').addEventListener('click', () => box.close());
}
