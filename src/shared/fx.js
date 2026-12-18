// Efeitos de interface usados nos dois projetos: cursor próprio, botões magnéticos,
// títulos com letras que reagem ao mouse, inclinação com brilho que segue o cursor e "voar até a sacola".
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function cursor(color = '#fff') {
  if (!fine || reduce) return;
  const dot = document.createElement('div'), ring = document.createElement('div');
  dot.className = 'cur-dot'; ring.className = 'cur-ring';
  document.body.append(dot, ring);
  const st = document.createElement('style');
  st.textContent = `
    .cur-dot,.cur-ring{position:fixed;left:0;top:0;pointer-events:none;z-index:9999;border-radius:50%;transform:translate(-50%,-50%)}
    .cur-dot{width:6px;height:6px;background:${color}}
    .cur-ring{width:34px;height:34px;border:1.5px solid ${color};opacity:.55;transition:width .25s,height .25s,opacity .25s,background .25s,border-color .25s}
    .cur-ring.big{width:64px;height:64px;opacity:.9;background:color-mix(in srgb, ${color} 14%, transparent)}
    .cur-ring.grab{width:76px;height:76px;opacity:.9;border-style:dashed}
    .cur-ring .lbl{position:absolute;inset:0;display:grid;place-items:center;font:600 10px/1 system-ui;color:${color};letter-spacing:.04em;text-transform:uppercase;opacity:0;transition:opacity .2s}
    .cur-ring.grab .lbl{opacity:1}
    html.has-cur, html.has-cur a, html.has-cur button, html.has-cur [data-cursor]{cursor:none}
    html.has-cur input, html.has-cur select{cursor:auto}
  `;
  document.head.appendChild(st);
  document.documentElement.classList.add('has-cur');
  const lbl = document.createElement('span'); lbl.className = 'lbl'; ring.appendChild(lbl);
  // só aparece no primeiro movimento, já no lugar do mouse (sem "voar" do meio da tela)
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, seen = false;
  dot.style.opacity = ring.style.opacity = '0';
  addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    if (!seen) { seen = true; rx = x; ry = y; dot.style.opacity = ring.style.opacity = ''; }
    const t = e.target.closest ? e.target.closest('a,button,[data-cursor],input[type=range],select,input') : null;
    const kind = t && t.dataset.cursor;
    ring.classList.toggle('grab', !!kind);
    ring.classList.toggle('big', !!t && !kind);
    lbl.textContent = kind || '';
  }, { passive: true });
  document.addEventListener('pointerleave', () => { dot.style.opacity = ring.style.opacity = '0'; });
  document.addEventListener('pointerenter', () => { if (seen) dot.style.opacity = ring.style.opacity = ''; });
  (function tick() {
    rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
    dot.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    ring.style.transform = `translate(${rx}px,${ry}px) translate(-50%,-50%)`;
    requestAnimationFrame(tick);
  })();
}

export function magnetic(sel, strength = 0.3) {
  if (!fine || reduce) return;
  document.querySelectorAll(sel).forEach((el) => {
    el.style.transition = (el.style.transition ? el.style.transition + ',' : '') + 'translate .35s cubic-bezier(.3,.7,.4,1.4)';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.translate = `${(e.clientX - r.left - r.width / 2) * strength}px ${(e.clientY - r.top - r.height / 2) * strength}px`;
    });
    el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  });
}

// quebra o título em letras; as letras perto do cursor sobem e giram de leve
export function liveTitle(el) {
  if (!el) return;
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((word) => {
          if (/^\s+$/.test(word)) { frag.appendChild(document.createTextNode(word)); return; }
          if (!word) return;
          const w = document.createElement('span');
          w.style.display = 'inline-block'; w.style.whiteSpace = 'nowrap';
          [...word].forEach((ch, i) => {
            const s = document.createElement('span');
            s.className = 'ch'; s.textContent = ch;
            s.style.cssText = `display:inline-block;transition:transform .5s cubic-bezier(.3,.7,.4,1.5);animation:chIn .9s cubic-bezier(.2,.7,.2,1) both;animation-delay:${(i * 0.025 + Math.random() * 0.15).toFixed(2)}s`;
            w.appendChild(s);
          });
          frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
  };
  el.setAttribute('aria-label', el.textContent.trim());
  walk(el);
  [...el.children].forEach((c) => c.setAttribute('aria-hidden', 'true'));
  if (!document.getElementById('chInKf')) {
    const st = document.createElement('style'); st.id = 'chInKf';
    st.textContent = '@keyframes chIn{from{opacity:0;transform:translateY(.5em) rotate(8deg)}}@media (prefers-reduced-motion:reduce){.ch{animation:none!important}}';
    document.head.appendChild(st);
  }
  if (!fine || reduce) return;
  const chars = [...el.querySelectorAll('.ch')];
  addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    if (e.clientY < r.top - 120 || e.clientY > r.bottom + 120) { chars.forEach((c) => { c.style.transform = ''; }); return; }
    chars.forEach((c) => {
      const b = c.getBoundingClientRect();
      const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
      const d = Math.hypot(dx, dy), k = Math.max(0, 1 - d / 140);
      c.style.transform = k ? `translateY(${-k * 14}px) rotate(${(dx / 140) * k * -10}deg)` : '';
    });
  }, { passive: true });
}

// cartões que inclinam em 3D com um brilho seguindo o cursor
export function tilt(sel, max = 8) {
  if (!fine || reduce) return;
  document.querySelectorAll(sel).forEach((el) => {
    el.style.transformStyle = 'preserve-3d';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max}deg) translateY(-4px)`;
      el.style.setProperty('--mx', px * 100 + '%');
      el.style.setProperty('--my', py * 100 + '%');
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

// um pontinho voa de um elemento até outro (ex.: item até a sacola)
export function flyTo(fromEl, toEl, color) {
  if (reduce || !fromEl || !toEl) return;
  const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px;width:18px;height:18px;margin:-9px;border-radius:50%;background:${color};z-index:9998;pointer-events:none;box-shadow:0 6px 20px rgba(0,0,0,.3)`;
  document.body.appendChild(d);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  d.animate([
    { transform: 'translate(0,0) scale(1)' },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 120}px) scale(1.3)`, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0.6 }
  ], { duration: 750, easing: 'cubic-bezier(.4,.1,.3,1)' }).onfinish = () => {
    d.remove();
    toEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(.3,.7,.4,1.6)' });
  };
}

// a velocidade da rolagem (para faixas e efeitos)
export function scrollVelocity() {
  const s = { v: 0 };
  let lastY = scrollY, lastT = performance.now();
  (function tick() {
    const now = performance.now(), dy = scrollY - lastY, dt = Math.max(1, now - lastT);
    s.v += (dy / dt - s.v) * 0.15;
    lastY = scrollY; lastT = now;
    requestAnimationFrame(tick);
  })();
  return s;
}

// imagens geradas por IA: se o arquivo ainda não existir, mostra um placeholder elegante
export function photos() {
  document.querySelectorAll('img[data-photo]').forEach((img) => {
    const fail = () => { img.closest('.ph')?.classList.add('ph--empty'); };
    if (img.complete && img.naturalWidth === 0) fail();
    img.addEventListener('error', fail);
    img.addEventListener('load', () => img.closest('.ph')?.classList.remove('ph--empty'));
  });
}

// arrastar para rolar um carrossel horizontal (além do scroll nativo)
export function dragScroll(el) {
  if (!el) return;
  let down = false, sx = 0, sl = 0, moved = 0;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; moved = 0; sx = e.clientX; sl = el.scrollLeft; el.classList.add('dragging'); });
  addEventListener('pointermove', (e) => { if (!down) return; moved += Math.abs(e.movementX); el.scrollLeft = sl - (e.clientX - sx); });
  addEventListener('pointerup', () => { down = false; el.classList.remove('dragging'); });
  el.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
}
