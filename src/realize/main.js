// Realize Construtora: site real feito com as informações do Instagram @realizeconstrutora.vca.
// Sem Three.js: o "3D" aqui são sequências de quadros tiradas dos vídeos da própria construtora,
// desenhadas num canvas conforme a rolagem (a casa nasce) ou o arrasto (o ambiente se mobília).
import { words, cascade, countUp, onView } from '../shared/motion.js';
import { dragScroll } from '../shared/fx.js';

// Número do WhatsApp da Realize (só dígitos, com 55 e DDD). Vazio = a simulação usa o Instagram.
const WHATSAPP = '';
const INSTAGRAM = 'realizeconstrutora.vca';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---------- abertura ---------- */
const intro = $('#intro');
if (intro) {
  const go = () => { intro.classList.add('out'); setTimeout(() => intro.remove(), 1300); };
  setTimeout(go, reduce ? 0 : 1900);
}

/* ---------- topo ---------- */
const header = $('#top');
let lastY = scrollY;
addEventListener('scroll', () => {
  const y = scrollY;
  header.classList.toggle('solid', y > 30);
  header.classList.toggle('hide', y > lastY && y > innerHeight * 0.9);
  lastY = y;
}, { passive: true });

/* ---------- movimento de entrada ---------- */
words('.h-words');
cascade('.cascade', { step: 90, y: 24 });
countUp('.count');
$$('[data-reveal]').forEach((el) => onView(el, () => el.classList.add('in'), 0.15));
onView($('#values'), () => $('#values').classList.add('on'), 0.4);
onView($('#tl'), () => $('#tl').classList.add('on'), 0.3);
$('#ano').textContent = new Date().getFullYear();

/* ---------- sequência de quadros num canvas ---------- */
class Seq {
  constructor(canvas, dir, count) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    canvas._active ||= this;
    this.dir = dir; this.n = count; this.imgs = []; this.cur = -1; this.want = 0;
    new ResizeObserver(() => this.size()).observe(canvas);
  }
  load(first = 0) {
    if (this.loading) return this;
    this.loading = true;
    // carrega primeiro o quadro pedido, depois espalhado (1 a cada 8, 4, 2...) para o arrasto já ter algo para mostrar
    const order = [first];
    for (let s = 8; s >= 1; s = s >> 1) for (let i = 0; i < this.n; i += s) if (!order.includes(i)) order.push(i);
    order.forEach((i) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { if (Math.abs(i - this.want) <= 2 || this.cur < 0) this.draw(this.want, true); };
      im.src = `${this.dir}/${String(i + 1).padStart(2, '0')}.jpg`;
      this.imgs[i] = im;
    });
    return this;
  }
  size() {
    const r = this.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
    this.draw(this.want, true);
  }
  nearest(i) { // quadro carregado mais próximo do pedido
    for (let k = 0; k < this.n; k++) {
      for (const j of [i - k, i + k]) { const im = this.imgs[j]; if (im && im.complete && im.naturalWidth) return j; }
    }
    return -1;
  }
  draw(i, force) {
    this.want = i = Math.round(clamp(i, 0, this.n - 1));
    if (this.c._active !== this) return; // canvas dividido entre cômodos: só o cômodo ativo desenha
    const j = this.nearest(i);
    if (j < 0 || (j === this.cur && !force)) return;
    const im = this.imgs[j], { width: W, height: H } = this.c;
    const s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    const w = im.naturalWidth * s, h = im.naturalHeight * s;
    this.ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    this.cur = j;
  }
}

/* ---------- do terreno à chave: a rolagem constrói a casa ---------- */
const build = $('#obra');
const obra = new Seq($('#obraCanvas'), 'seq/obra', 48);
const steps = $$('.build .steps li'), bar = $('.build .steps .bar');
const pct = $('#obraPct'), cap = $('#obraCap'), hint = $('#obraHint');
// já começa a baixar quando a pessoa chega perto
new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { obra.load(0); io.disconnect(); } }, { rootMargin: '120% 0px' }).observe(build);
let obraP = 0, obraShown = 0;
function obraScroll() {
  const r = build.getBoundingClientRect();
  const total = r.height - innerHeight;
  // a casa termina de nascer um pouco antes do fim, para a pessoa ver o resultado parado
  obraP = clamp(-r.top / (total * 0.88));
}
addEventListener('scroll', obraScroll, { passive: true });
addEventListener('resize', obraScroll);
obraScroll();
(function tick() {
  obraShown += (obraP - obraShown) * (reduce ? 1 : 0.16);
  if (Math.abs(obraP - obraShown) < 0.0005) obraShown = obraP;
  obra.draw(obraShown * 47);
  const stage = Math.min(3, Math.floor(obraShown * 4 + 0.0001));
  steps.forEach((li, k) => li.classList.toggle('on', k === stage));
  bar.style.setProperty('--p', obraShown.toFixed(4));
  pct.textContent = Math.round(obraShown * 100) + '%';
  if (cap.dataset.s !== String(stage)) { cap.dataset.s = stage; cap.textContent = steps[stage].querySelector('h3').textContent; }
  hint.style.opacity = obraShown > 0.04 ? 0 : 1;
  requestAnimationFrame(tick);
})();

/* ---------- ambientes: arraste e mobilie ---------- */
const ROOMS = { sala: ['Sala', 24], quarto: ['Quarto', 24], suite: ['Suíte', 24], quintal: ['Área externa', 20] };
const roomCanvas = $('#roomCanvas'), range = $('#furn'), badge = $('#roomBadge'), hand = $('#roomHand');
const seqs = {};
let room = 'sala', auto = null;
const seqOf = (k) => (seqs[k] ||= new Seq(roomCanvas, `seq/${k}`, ROOMS[k][1]));
function setFurn(v) { // v de 0 a 1
  range.value = Math.round(v * 1000);
  range.style.setProperty('--v', v);
  const s = seqOf(room);
  s.draw(v * (s.n - 1));
}
function autoPlay(to = 1, ms = 2600, from = 0) {
  cancelAnimationFrame(auto);
  if (reduce) { setFurn(to); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = clamp((now - t0) / ms), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    setFurn(from + (to - from) * e);
    if (p < 1) auto = requestAnimationFrame(step);
  };
  auto = requestAnimationFrame(step);
}
function pickRoom(k, play = true) {
  room = k;
  $$('.rooms button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.room === k));
  badge.textContent = ROOMS[k][0];
  const s = seqOf(k).load(0);
  roomCanvas._active = s;
  s.cur = -1; s.draw(0, true);
  setFurn(0);
  if (play) setTimeout(() => autoPlay(1, 2600), 250);
}
$$('.rooms button').forEach((b) => b.addEventListener('click', () => pickRoom(b.dataset.room)));
range.addEventListener('input', () => { cancelAnimationFrame(auto); hand.style.opacity = 0; setFurn(range.value / 1000); });
// arrastar direto na foto: para a direita mobilia, para a esquerda esvazia
const drag = $('#roomDrag');
let dx0 = null, v0 = 0;
drag.addEventListener('pointerdown', (e) => { dx0 = e.clientX; v0 = range.value / 1000; cancelAnimationFrame(auto); drag.setPointerCapture(e.pointerId); });
drag.addEventListener('pointermove', (e) => {
  if (dx0 === null) return;
  hand.style.opacity = 0;
  setFurn(clamp(v0 + (e.clientX - dx0) / (drag.clientWidth * 0.8)));
});
const up = () => { dx0 = null; };
drag.addEventListener('pointerup', up); drag.addEventListener('pointercancel', up);
seqOf('sala').load(0);
onView($('.room-view'), () => { pickRoom('sala', true); ['quarto', 'suite', 'quintal'].forEach((k) => setTimeout(() => seqOf(k).load(0), 1500)); }, 0.45);

/* ---------- vídeos das obras tocam só quando aparecem ---------- */
const vio = new IntersectionObserver((es) => es.forEach((e) => {
  const v = e.target;
  if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
}), { threshold: 0.35 });
$$('.wcard video').forEach((v) => vio.observe(v));

/* ---------- capa: leve profundidade ---------- */
const frame = $('.hero-media .frame');
addEventListener('scroll', () => { if (scrollY < innerHeight * 1.2) frame.style.setProperty('--py', (scrollY * 0.12).toFixed(1)); }, { passive: true });

/* ---------- linha do tempo ---------- */
const tl = $('#tl');
dragScroll(tl);
const tlStep = () => tl.querySelector('.item').getBoundingClientRect().width;
$('#tlPrev').addEventListener('click', () => tl.scrollBy({ left: -tlStep(), behavior: 'smooth' }));
$('#tlNext').addEventListener('click', () => tl.scrollBy({ left: tlStep(), behavior: 'smooth' }));

/* ---------- simulação em 4 passos ---------- */
const quiz = $('#quiz');
const qs = $$('.q', quiz), bars = $$('.prog i', quiz), back = $('#back');
const ans = {};
let at = 0;
function show(i) {
  at = i;
  qs.forEach((q, k) => q.classList.toggle('on', k === i));
  bars.forEach((b, k) => b.classList.toggle('on', k <= i));
  back.hidden = i === 0;
  if (i === 3) setTimeout(() => $('#nome').focus({ preventScroll: true }), 300);
  if (i === 4) finish();
}
qs.forEach((q) => $$('.opts button', q).forEach((b) => b.addEventListener('click', () => {
  $$('.opts button', q).forEach((x) => x.setAttribute('aria-pressed', x === b));
  ans[q.dataset.key] = b.firstChild.textContent.trim();
  setTimeout(() => show(+q.dataset.step + 1), 260);
})));
back.addEventListener('click', () => show(Math.max(0, at - 1)));
$('#toEnd').addEventListener('click', () => show(4));
$('#nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') show(4); });

function message() {
  const nome = $('#nome').value.trim();
  return [
    `Olá, Realize! ${nome ? `Me chamo ${nome}. ` : ''}Vim pelo site e quero fazer minha simulação.`,
    '',
    `- Interesse: ${ans.interesse || 'quero conversar'}`,
    `- Renda familiar: ${ans.renda || 'prefiro falar depois'}`,
    `- Usar FGTS: ${ans.fgts || 'ainda não sei'}`,
  ].join('\n');
}
function finish() {
  const text = message();
  $('#msg').textContent = text;
  const box = $('#sendBox'), ok = $('#ok');
  ok.textContent = '';
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  if (WHATSAPP) {
    box.innerHTML = `<a class="btn btn--solid" target="_blank" rel="noopener" href="https://api.whatsapp.com/send?phone=${WHATSAPP}&text=${encodeURIComponent(text)}">Enviar no WhatsApp ${arrow}</a>`;
  } else {
    // o Instagram não aceita mensagem pronta no link: copia o texto e abre a conversa
    box.innerHTML = `<a class="btn btn--solid" id="ig" target="_blank" rel="noopener" href="https://ig.me/m/${INSTAGRAM}">Copiar e abrir o Instagram ${arrow}</a>`;
    $('#ig').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text); ok.textContent = 'Mensagem copiada. É só colar na conversa.'; } catch { ok.textContent = 'Copie a mensagem acima e cole na conversa.'; }
    });
  }
}
