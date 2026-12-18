// Movimento de entrada ao rolar a página, com as regras do playbook de motion:
// entradas curtas com easing que desacelera, itens em cascata (40–80 ms), títulos que surgem
// palavra por palavra saindo do desfoque, números que contam e textos que "decodificam".
// Quem pede menos movimento no sistema (prefers-reduced-motion) vê tudo pronto, sem animação.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.16,1,.3,1)'; // easeOutExpo: chega rápido e assenta devagar

let styled = false;
function css() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = `
.mo-cas.mo-cas>*{opacity:0;transform:translate(var(--mo-x,0px),var(--mo-y,30px)) scale(.96);transition:opacity .6s ${EASE},transform .9s ${EASE};transition-delay:calc(var(--i)*var(--mo-step,60ms) + var(--mo-d,0ms))}
.mo-cas.mo-on>*{opacity:1;transform:none}
.mo-w{display:inline-block;opacity:0;filter:blur(16px);transform:translateY(.6em);transition:opacity .6s ${EASE},filter .7s ${EASE},transform .9s ${EASE};transition-delay:calc(var(--i)*75ms + var(--mo-d,0ms))}
.mo-on .mo-w,.mo-on.mo-w{opacity:1;filter:none;transform:none}
.mo-num{display:inline-block;font-variant-numeric:tabular-nums}`;
  document.head.appendChild(st);
}

// chama fn uma vez quando o elemento entra na tela
export function onView(el, fn, threshold = 0.25) {
  if (!('IntersectionObserver' in window)) { fn(); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { io.disconnect(); fn(); }
  }), { threshold, rootMargin: '0px 0px -6% 0px' });
  io.observe(el);
}

// os filhos diretos do bloco entram um depois do outro
export function cascade(sel, { step = 70, delay = 0, y = 30, x = 0 } = {}) {
  if (reduce) return;
  css();
  document.querySelectorAll(sel).forEach((box) => {
    const kids = [...box.children];
    if (!kids.length) return;
    kids.forEach((k, i) => k.style.setProperty('--i', i));
    box.style.setProperty('--mo-step', step + 'ms');
    box.style.setProperty('--mo-d', delay + 'ms');
    box.style.setProperty('--mo-y', y + 'px');
    box.style.setProperty('--mo-x', x + 'px');
    box.classList.add('mo-cas');
    onView(box, () => {
      box.classList.add('mo-on');
      // terminada a entrada, devolve os elementos aos próprios efeitos (hover, ímã, inclinação)
      setTimeout(() => {
        box.classList.remove('mo-cas', 'mo-on');
        kids.forEach((k) => k.style.removeProperty('--i'));
      }, delay + kids.length * step + 1100);
    }, 0.15);
  });
}

// título que surge palavra por palavra, do desfoque para o foco
export function words(sel, { delay = 0 } = {}) {
  if (reduce) return;
  css();
  document.querySelectorAll(sel).forEach((el) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            const s = document.createElement('span');
            s.className = 'mo-w'; s.textContent = w; s.style.setProperty('--i', i++);
            s.style.color = 'inherit'; // não herda estilos de "span" do título (ex.: a palavra em destaque)
            frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') {
          // palavra com estilo próprio (cor, degradê): entra inteira
          n.classList.add('mo-w'); n.style.setProperty('--i', i++);
        }
      });
    };
    walk(el);
    el.style.setProperty('--mo-d', delay + 'ms');
    onView(el, () => el.classList.add('mo-on'), 0.4);
  });
}

// "48h" conta de 0 até 48 quando aparece
export function countUp(sel, { duration = 1400 } = {}) {
  if (reduce) return;
  css();
  document.querySelectorAll(sel).forEach((el) => {
    const m = el.textContent.match(/^(\D*)(\d+)(.*)$/);
    if (!m) return;
    const [, pre, num, post] = m, end = +num;
    el.classList.add('mo-num');
    el.style.minWidth = el.getBoundingClientRect().width + 'px'; // largura fixa: nada pula ao lado
    el.setAttribute('aria-label', el.textContent);
    el.textContent = pre + '0' + post;
    onView(el, () => {
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        el.textContent = pre + Math.round(end * e) + post;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, 0.6);
  });
}

// texto que "decodifica": letras aleatórias assentam da esquerda para a direita
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/';
export function scramble(sel, { duration = 700, delay = 0 } = {}) {
  if (reduce) return;
  document.querySelectorAll(sel).forEach((el) => {
    // só o último texto solto do elemento (ex.: "<span>01</span> Sobre" → " Sobre")
    const node = [...el.childNodes].reverse().find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!node) return;
    const final = node.textContent;
    const box = document.createElement('span');
    box.textContent = final;
    node.replaceWith(box);
    // all:unset para não pegar o estilo de selo de ".eyebrow span"
    box.style.cssText = 'all:unset;display:inline-block;white-space:pre';
    box.style.minWidth = box.getBoundingClientRect().width + 'px';
    el.setAttribute('aria-label', el.textContent.trim());
    const run = () => {
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.max(0, Math.min(1, (now - t0 - delay) / duration));
        const fixed = Math.floor(p * final.length);
        let out = '';
        for (let i = 0; i < final.length; i++) {
          const c = final[i];
          out += i < fixed || /[\s·.,]/.test(c) ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        box.textContent = out;
        if (p < 1) requestAnimationFrame(tick); else box.textContent = final;
      };
      requestAnimationFrame(tick);
    };
    onView(el, run, 0.5);
  });
}
