// Parte em HTML: links de contato (js/config.js), botões magnéticos, aviso, barra de progresso e surgimento dos textos.
const $ = (s) => document.querySelector(s);

let toastTimer = 0;
export function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3200);
}

function contactLinks() {
  const cfg = window.SITE_CONFIG || {};
  const url = (v, base) => (/^https?:\/\//.test(v) ? v : base + v.replace(/^@/, ''));
  const make = {
    whatsapp: (v) => `https://wa.me/${v.replace(/\D/g, '')}?text=${encodeURIComponent(cfg.mensagemWhatsapp || '')}`,
    instagram: (v) => url(v, 'https://instagram.com/'),
    github: (v) => url(v, 'https://github.com/'),
    email: (v) => `mailto:${v}`
  };
  let missing = false;
  document.querySelectorAll('[data-key]').forEach((a) => {
    const v = (cfg[a.dataset.key] || '').trim();
    if (v) { a.href = make[a.dataset.key](v); return; }
    missing = true;
    a.classList.add('is-soon');
    a.removeAttribute('target');
    a.addEventListener('click', (e) => { e.preventDefault(); toast('Esse canal ainda não foi configurado.'); });
  });
  const note = $('#contactNote');
  if (note) note.hidden = !missing;
}

// cartões dos clientes (js/config.js → clientes) e os dados de "Como funciona"
function clientCards() {
  const cfg = window.SITE_CONFIG || {}, list = $('#cards'), first = list?.firstElementChild;
  (cfg.clientes || []).forEach((c) => {
    const li = document.createElement('li');
    li.className = 'card card--client';
    li.innerHTML = '<span class="card__num pixel">Cliente</span><h3></h3><p></p><ul class="tags"></ul><a class="btn-site" target="_blank" rel="noopener">Ver site <span aria-hidden="true">→</span></a>';
    if (c.foto) { const im = new Image(620, 800); im.className = 'card__img'; im.loading = 'lazy'; im.src = c.foto; im.alt = `Site de ${c.nome}`; li.prepend(im); }
    li.querySelector('h3').textContent = c.nome;
    li.querySelector('p').textContent = c.texto || '';
    (c.tags || []).forEach((t) => { const x = document.createElement('li'); x.textContent = t; li.querySelector('.tags').append(x); });
    li.querySelector('a').href = c.link;
    list.insertBefore(li, first);
  });
  if ((cfg.clientes || []).length) $('#demoNote').textContent = 'Primeiro os clientes. Os outros são demonstrações, com empresas fictícias.';
  const how = cfg.comoFunciona || {};
  if (how.prazo) { $('#howTime').hidden = false; $('#howTime b').textContent = how.prazo; }
  if (how.inclui?.length) { $('#howIncl').hidden = false; how.inclui.forEach((t) => { const x = document.createElement('li'); x.textContent = t; $('#howIncl ul').append(x); }); }
}

function magnetic() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.querySelectorAll('.mag').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) / r.width, y = (e.clientY - r.top - r.height / 2) / r.height;
      el.style.transform = `translate(${x * 14}px, ${y * 12}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

function reveal() {
  const items = document.querySelectorAll('[data-reveal]');
  if (!('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }), { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  items.forEach((i) => io.observe(i));
}

function navState() {
  const bar = $('#progress');
  const links = [...document.querySelectorAll('.nav__links a')];
  const secs = links.map((a) => document.querySelector(a.getAttribute('href')));
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    const mid = scrollY + innerHeight * 0.5;
    let cur = -1;
    secs.forEach((s, i) => { if (s && s.offsetTop <= mid) cur = i; });
    links.forEach((a, i) => a.classList.toggle('is-on', i === cur));
    document.body.classList.toggle('scrolled', scrollY > 40);
    document.body.classList.toggle('at-contact', secs[cur]?.id === 'contato');
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

export function initUI() {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('anim');
  clientCards();
  contactLinks();
  magnetic();
  reveal();
  navState();
  const y = $('#year');
  if (y) y.textContent = new Date().getFullYear();
  document.querySelectorAll('.btn-site.is-soon').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toast('Esse projeto entra no ar em breve.'); }));
}
