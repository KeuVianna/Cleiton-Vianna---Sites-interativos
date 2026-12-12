/* ==========================================================
   Cleiton Viana — portfólio interativo
   JavaScript puro + GSAP/ScrollTrigger (arquivos locais em /vendor)
   ========================================================== */
(function () {
  "use strict";

  if (!window.gsap || !window.ScrollTrigger) {
    console.warn("GSAP não carregou: o site continua legível, só sem animações.");
    return;
  }
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = gsap.utils.clamp;

  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var cfg = window.SITE_CONFIG || {};

  /* ---------- utilidades ---------- */
  var toastEl = $("#toast"), toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2600);
  }

  // registra listeners dentro de um contexto e remove tudo quando o contexto acaba
  function bag() {
    var items = [];
    return {
      on: function (t, ev, fn, o) { t.addEventListener(ev, fn, o); items.push([t, ev, fn, o]); },
      clear: function () { items.forEach(function (i) { i[0].removeEventListener(i[1], i[2], i[3]); }); items = []; }
    };
  }

  /* ==========================================================
     Contato (links vêm de js/config.js)
     ========================================================== */
  (function contacts() {
    var digits = function (v) { return String(v || "").replace(/\D/g, ""); };
    var user = function (v) { return String(v || "").trim().replace(/^@/, ""); };
    var isUrl = function (v) { return /^https?:\/\//i.test(v); };
    var map = {
      whatsapp: function (v) { var d = digits(v); return d ? "https://wa.me/" + d + "?text=" + encodeURIComponent(cfg.mensagemWhatsapp || "") : ""; },
      instagram: function (v) { v = user(v); return !v ? "" : isUrl(v) ? v : "https://instagram.com/" + v; },
      github: function (v) { v = user(v); return !v ? "" : isUrl(v) ? v : "https://github.com/" + v; },
      email: function (v) { v = String(v || "").trim(); return v ? "mailto:" + v : ""; }
    };
    var missing = 0;
    $$(".mag").forEach(function (a) {
      var url = map[a.dataset.key](cfg[a.dataset.key]);
      if (url) { a.href = url; }
      else {
        missing++;
        a.classList.add("is-empty");
        a.removeAttribute("target");
        a.addEventListener("click", function (e) { e.preventDefault(); toast("Este canal será liberado em breve."); });
      }
    });
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:";
    if (missing && local) $("#contactNote").hidden = false;
    $("#year").textContent = new Date().getFullYear();

    // botões "Ver site" sem link ainda
    $$(".btn-site.is-soon").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); toast("Este projeto ainda não foi publicado."); });
    });
  })();

  /* ==========================================================
     Hero: estrelas e texto
     ========================================================== */
  (function stars() {
    var el = $(".sky__stars");
    var s = [], n = 90;
    for (var i = 0; i < n; i++) {
      var x = Math.random() * 100, y = Math.random() * 62, a = (0.25 + Math.random() * 0.7).toFixed(2);
      var r = Math.random() < 0.15 ? 1 : 0;
      s.push("calc(" + x.toFixed(2) + "vw) calc(" + y.toFixed(2) + "svh) 0 " + r + "px rgba(200,230,255," + a + ")");
    }
    el.style.boxShadow = s.join(",");
    el.style.background = "rgba(200,230,255,.8)";
  })();

  var title = $("#title [aria-hidden]");
  var chars = title.textContent.split("").map(function (c) {
    var sp = document.createElement("span");
    sp.className = "ch"; sp.textContent = c; return sp;
  });
  title.textContent = "";
  chars.forEach(function (c) { title.appendChild(c); });

  if (!finePointer) $("#hintText").textContent = "deslize para entrar na cidade";

  /* ==========================================================
     Scroll suave nos links internos (respeita ScrollTrigger/pin)
     ========================================================== */
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var pinStarts = {};
  $$('a[href^="#"]').forEach(function (a) {
    var id = a.getAttribute("href");
    if (id.length < 2) return;
    a.addEventListener("click", function (e) {
      var t = $(id); if (!t) return;
      e.preventDefault();
      var top = pinStarts[id.slice(1)];
      if (top == null) top = t.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top, behavior: reduce.matches ? "auto" : "smooth" });
      history.replaceState(null, "", id);
    });
  });

  /* ==========================================================
     Tudo que anima: só quando NÃO há "reduzir movimento"
     ========================================================== */
  var mm = gsap.matchMedia();

  mm.add("(prefers-reduced-motion: no-preference)", function () {
    var ev = bag();
    var cleanups = [];

    /* ==========================================================
       1. ABERTURA — câmera que avança + parallax
       ========================================================== */
    var layers = $$(".layer");
    var zooms = layers.map(function (l) { return $(".layer__zoom", l); });
    var veil = document.createElement("div");
    veil.className = "veil";
    $("#stage").appendChild(veil);

    // entrada
    var intro = gsap.timeline({ defaults: { ease: "power3.out" } });
    intro
      .from(".layer img", { opacity: 0, y: 50, duration: 1.6, stagger: 0.18 }, 0)
      .from(chars, { yPercent: 55, opacity: 0, scale: 1.08, duration: 1.3, stagger: 0.07, clearProps: "transform,opacity" }, 0.5)
      .from(".hero__role", { opacity: 0, y: 12, duration: 1.2 }, 1.3)
      .from(".hero__hint", { opacity: 0, duration: 1 }, 1.8);

    // a câmera: cada camada "se aproxima" com intensidade própria
    var cam = gsap.timeline({ defaults: { ease: "none" } });
    zooms.forEach(function (z, i) {
      var k = parseFloat(layers[i].dataset.zoom) || 1;
      cam.to(z, { scale: k, ease: "power2.in" }, 0);
    });
    cam
      .to(".hero__tag", { opacity: 0, y: -30, duration: 0.14 }, 0)
      .to(".title", { opacity: 0, duration: 0.2, ease: "power1.in" }, 0.62)
      .to(".fog", { opacity: 0.5, duration: 0.5 }, 0.3)
      .to(".sky__moon", { y: 60, scale: 1.4, opacity: 0, duration: 0.7 }, 0.2)
      .to(veil, { opacity: 1, duration: 0.2, ease: "power2.in" }, 0.84);
    if (!finePointer) {
      // sem mouse: o scroll também desliza as camadas de lado
      layers.forEach(function (l, i) {
        var d = parseFloat(l.dataset.depth) || 0;
        cam.fromTo(zooms[i], { xPercent: 0 }, { xPercent: (i % 2 ? 1 : -1) * d * 3, ease: "none" }, 0);
      });
    }

    ScrollTrigger.create({
      trigger: "#abertura", start: "top top", end: "+=280%",
      pin: true, scrub: 0.7, animation: cam, anticipatePin: 1
    });

    // parallax do mouse (desktop) ou do toque / movimento suave (celular)
    var amp = function () { return Math.min(window.innerWidth * 0.028, 46); };
    var movers = layers.map(function (l) {
      return {
        d: parseFloat(l.dataset.depth) || 0,
        x: gsap.quickTo(l, "x", { duration: 1, ease: "power3.out" }),
        y: gsap.quickTo(l, "y", { duration: 1, ease: "power3.out" })
      };
    });
    var look = { x: 0, y: 0 };
    function aim(nx, ny) {
      look.x = nx; look.y = ny;
      var a = amp();
      movers.forEach(function (m) { m.x(-nx * a * m.d); m.y(-ny * a * m.d * 0.55); });
    }
    var heroLive = true;
    ScrollTrigger.create({
      trigger: "#abertura", start: "top bottom", end: "+=300%",
      onToggle: function (s) { heroLive = s.isActive; }
    });
    ev.on(window, "pointermove", function (e) {
      if (!heroLive) return;
      aim((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
    }, { passive: true });
    ev.on(window, "pointerleave", function () { aim(0, 0); });

    var drift;
    if (!finePointer) {
      // celular: leve balanço contínuo, para a cidade respirar mesmo sem toque
      var t0 = 0;
      drift = function (time) {
        if (!heroLive) return;
        t0 = time;
        aim(Math.sin(t0 * 0.35) * 0.7, Math.cos(t0 * 0.27) * 0.5);
      };
      gsap.ticker.add(drift);
      cleanups.push(function () { gsap.ticker.remove(drift); });
    }

    // trânsito aéreo entre as camadas
    var traffic = $("#traffic");
    var cars = [];
    for (var c = 0; c < 7; c++) {
      var car = document.createElement("i");
      car.className = "car";
      var w = 40 + Math.random() * 70;
      car.style.cssText = "width:" + w + "px;top:" + (46 + Math.random() * 30).toFixed(1) + "%;opacity:" + (0.5 + Math.random() * 0.5).toFixed(2);
      traffic.appendChild(car);
      var dir = Math.random() < 0.5 ? 1 : -1;
      if (dir < 0) car.style.transform = "scaleX(-1)";
      cars.push(gsap.fromTo(car,
        { x: dir > 0 ? -160 : window.innerWidth + 160 },
        { x: dir > 0 ? window.innerWidth + 160 : -160, duration: 7 + Math.random() * 9, ease: "none", repeat: -1, delay: -Math.random() * 14 }
      ));
    }
    ScrollTrigger.create({
      trigger: "#abertura", start: "top bottom", end: "+=120%",
      onToggle: function (s) { cars.forEach(function (t) { s.isActive ? t.play() : t.pause(); }); }
    });

    /* ==========================================================
       2. SOBRE — palavra por palavra
       ========================================================== */
    var about = $(".about"), aboutText = $("#aboutText");
    about.classList.add("is-scrub");
    var words = [];
    (function split(node, isEm) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            var s = document.createElement("span");
            s.className = "w"; s.textContent = part;
            frag.appendChild(s); words.push(s);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1) split(n, true);
      });
    })(aboutText);
    gsap.fromTo(words,
      { opacity: 0.13, yPercent: 40 },
      {
        opacity: 1, yPercent: 0, ease: "none", stagger: 0.5, duration: 1,
        scrollTrigger: { trigger: about, start: "top 30%", end: "bottom bottom", scrub: 0.6 }
      }
    );
    cleanups.push(function () { about.classList.remove("is-scrub"); });

    /* ==========================================================
       3. PROJETOS — rolagem horizontal + cartões 3D
       ========================================================== */
    var work = $("#projetos"), viewport = $("#workViewport"), track = $("#workTrack");
    work.classList.add("is-pinned");
    var cards = $$(".card");
    var dist = function () { return Math.max(0, track.scrollWidth - viewport.clientWidth); };

    var scrollTilt = function () {
      // sem mouse: o cartão gira conforme passa pelo centro da tela
      var vw = window.innerWidth;
      cards.forEach(function (card) {
        var r = card.getBoundingClientRect();
        var off = (r.left + r.width / 2 - vw / 2) / vw;
        gsap.set($(".card__inner", card), { rotationY: clamp(-15, 15, -off * 28), rotationX: 0 });
      });
    };

    var hx = gsap.to(track, {
      x: function () { return -dist(); }, ease: "none",
      scrollTrigger: {
        trigger: work, start: "top top", end: function () { return "+=" + dist(); },
        pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: function (self) {
          gsap.set("#workBar", { scaleX: self.progress });
          if (!finePointer) scrollTilt();
        },
        onRefresh: function () { if (!finePointer) scrollTilt(); }
      }
    });

    if (finePointer) {
      cards.forEach(function (card) {
        var inner = $(".card__inner", card);
        var rx = gsap.quickTo(inner, "rotationX", { duration: 0.5, ease: "power3.out" });
        var ry = gsap.quickTo(inner, "rotationY", { duration: 0.5, ease: "power3.out" });
        ev.on(card, "pointermove", function (e) {
          var r = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          ry((px - 0.5) * 24); rx(-(py - 0.5) * 20);
          card.style.setProperty("--mx", (px * 100) + "%");
          card.style.setProperty("--my", (py * 100) + "%");
          card.classList.add("is-hover");
        });
        ev.on(card, "pointerleave", function () { rx(0); ry(0); card.classList.remove("is-hover"); });
      });
    } else {
      cards.forEach(function (card) {
        // toque: pressionar dá destaque
        ev.on(card, "pointerdown", function () { card.classList.add("is-hover"); });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) {
          ev.on(card, n, function () { card.classList.remove("is-hover"); });
        });
      });
    }
    cleanups.push(function () {
      work.classList.remove("is-pinned");
      gsap.set(track, { clearProps: "transform" });
      gsap.set(".card__inner", { clearProps: "transform" });
    });

    /* ==========================================================
       4. O QUE EU FAÇO — mini demonstrações
       ========================================================== */
    gsap.from("[data-reveal]", {
      opacity: 0, y: 60, duration: 1, ease: "power3.out", stagger: 0.12,
      scrollTrigger: { trigger: ".do__grid", start: "top 82%" }
    });

    // — parallax
    (function () {
      var box = $("#demoParallax");
      var f = { sun: 6, far: 12, mid: 24, near: 44 };
      var q = {};
      Object.keys(f).forEach(function (k) {
        var el = $(".px--" + k, box);
        q[k] = { x: gsap.quickTo(el, "x", { duration: 0.8, ease: "power3.out" }), y: gsap.quickTo(el, "y", { duration: 0.8, ease: "power3.out" }), m: f[k] };
      });
      function move(nx, ny) { Object.keys(q).forEach(function (k) { q[k].x(-nx * q[k].m); q[k].y(-ny * q[k].m * 0.4); }); }
      ev.on(box, "pointermove", function (e) {
        var r = box.getBoundingClientRect();
        move(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
      });
      ev.on(box, "pointerleave", function () { move(0, 0); });
      // sem mouse: o scroll empurra as camadas
      if (!finePointer) {
        ScrollTrigger.create({
          trigger: box, start: "top bottom", end: "bottom top",
          onUpdate: function (s) { move((s.progress - 0.5) * 2.2, 0); }
        });
      }
    })();

    // — animação por scroll
    (function () {
      var tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: "#demoScroll", start: "top 88%", end: "bottom 22%", scrub: 0.5 }
      });
      tl.to("#ringFg", { strokeDashoffset: 0, duration: 1 }, 0)
        .to("#sq", { x: function () { return $("#demoScroll").clientWidth * 0.28; }, rotation: 360, borderRadius: "50%", duration: 1 }, 0)
        .to(".bars i", { scaleY: function (i) { return [0.5, 0.9, 0.35, 1, 0.65][i]; }, stagger: 0.12, duration: 0.5 }, 0.1);
    })();

    // — cubo 3D arrastável
    (function () {
      var box = $("#demo3d"), cube = $("#cube");
      var rx = -22, ry = 30, vx = 0, vy = 0, drag = false, lx = 0, ly = 0, live = false;
      var apply = function () { cube.style.transform = "rotateX(" + rx + "deg) rotateY(" + ry + "deg)"; };
      apply();
      var tick = function () {
        if (!live) return;
        if (!drag) {
          ry += vy; rx += vx;
          vy += (0.32 - vy) * 0.03; vx += (0 - vx) * 0.05;
          rx += (-22 - rx) * 0.01;
        }
        apply();
      };
      gsap.ticker.add(tick);
      cleanups.push(function () { gsap.ticker.remove(tick); cube.style.transform = ""; });
      ScrollTrigger.create({ trigger: box, start: "top bottom", end: "bottom top", onToggle: function (s) { live = s.isActive; } });
      ev.on(box, "pointerdown", function (e) { drag = true; lx = e.clientX; ly = e.clientY; box.classList.add("is-drag"); box.setPointerCapture(e.pointerId); });
      ev.on(box, "pointermove", function (e) {
        if (!drag) {
          if (finePointer) { vy = 0.32 + (e.clientX - box.getBoundingClientRect().left - box.clientWidth / 2) * 0.004; }
          return;
        }
        vy = (e.clientX - lx) * 0.5; vx = -(e.clientY - ly) * 0.5;
        ry += vy; rx += vx; lx = e.clientX; ly = e.clientY;
      });
      var end = function () { drag = false; box.classList.remove("is-drag"); };
      ev.on(box, "pointerup", end); ev.on(box, "pointercancel", end);
    })();

    // — landing page se montando
    (function () {
      var tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
      tl.from(".lp__nav", { y: -24, opacity: 0, duration: 0.5 })
        .from(".lp__h1", { scaleX: 0, duration: 0.6, stagger: 0.12 }, 0.2)
        .from(".lp__p", { scaleX: 0, opacity: 0, duration: 0.5, stagger: 0.1 }, 0.55)
        .from(".lp__cta", { scale: 0, duration: 0.6, ease: "back.out(2.4)" }, 0.9)
        .from(".lp__cards i", { y: 40, opacity: 0, duration: 0.6, stagger: 0.1 }, 1.0);
      var pulse = gsap.to(".lp__cta", { boxShadow: "0 0 34px rgba(56,189,248,1)", scale: 1.07, duration: 0.8, yoyo: true, repeat: -1, ease: "sine.inOut", paused: true });
      tl.eventCallback("onComplete", function () { pulse.play(); });
      ScrollTrigger.create({ trigger: "#demoLanding", start: "top 80%", once: true, onEnter: function () { tl.play(); } });
      var again = function () { pulse.pause(); gsap.set(".lp__cta", { scale: 1, boxShadow: "0 0 20px rgba(37,99,235,.8)" }); tl.restart(); };
      ev.on($("#lpReplay"), "click", again);
      ev.on($("#demoLanding"), "pointerenter", function () { if (tl.progress() === 1) again(); });
    })();

    /* ==========================================================
       5. CONTATO — botões magnéticos
       ========================================================== */
    var mags = $$(".mag").map(function (el) {
      var inner = $(".mag__in", el);
      return {
        el: el,
        x: gsap.quickTo(el, "x", { duration: 0.8, ease: "elastic.out(1, 0.4)" }),
        y: gsap.quickTo(el, "y", { duration: 0.8, ease: "elastic.out(1, 0.4)" }),
        ix: gsap.quickTo(inner, "x", { duration: 0.8, ease: "elastic.out(1, 0.4)" }),
        iy: gsap.quickTo(inner, "y", { duration: 0.8, ease: "elastic.out(1, 0.4)" }),
        on: false
      };
    });
    var contactLive = false;
    ScrollTrigger.create({ trigger: "#contato", start: "top bottom", onToggle: function (s) { contactLive = s.isActive; } });
    if (finePointer) {
      ev.on(window, "pointermove", function (e) {
        if (!contactLive) return;
        mags.forEach(function (m) {
          var r = m.el.getBoundingClientRect();
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          var dx = e.clientX - cx, dy = e.clientY - cy;
          var reach = Math.max(r.width, r.height) * 0.9;
          var d = Math.hypot(dx, dy);
          var near = d < reach;
          if (near) {
            var pull = 1 - d / reach * 0.35;
            m.x(dx * 0.32 * pull); m.y(dy * 0.32 * pull);
            m.ix(dx * 0.18); m.iy(dy * 0.18);
          } else if (m.on) { m.x(0); m.y(0); m.ix(0); m.iy(0); }
          if (near !== m.on) { m.on = near; m.el.classList.toggle("is-near", near && d < Math.max(r.width, r.height) * 0.6); }
        });
      }, { passive: true });
    } else {
      // toque: um "pulinho" ao tocar
      mags.forEach(function (m) {
        ev.on(m.el, "pointerdown", function () { gsap.fromTo(m.el, { scale: 0.93 }, { scale: 1, duration: 0.7, ease: "elastic.out(1, 0.4)" }); });
      });
    }
    gsap.from(".mag", {
      opacity: 0, y: 40, scale: 0.9, duration: 0.8, ease: "back.out(1.6)", stagger: 0.1,
      scrollTrigger: { trigger: ".mag-grid", start: "top 88%" }
    });
    gsap.from(".contact__title", { opacity: 0, y: 40, duration: 1, ease: "power3.out", scrollTrigger: { trigger: ".contact__title", start: "top 88%" } });

    /* ---------- brilho que segue o mouse ---------- */
    if (finePointer) {
      var glow = $("#cursor");
      var gx = gsap.quickTo(glow, "x", { duration: 0.7, ease: "power3.out" });
      var gy = gsap.quickTo(glow, "y", { duration: 0.7, ease: "power3.out" });
      ev.on(window, "pointermove", function (e) { glow.classList.add("is-on"); gx(e.clientX); gy(e.clientY); }, { passive: true });
      ev.on(document.documentElement, "pointerleave", function () { glow.classList.remove("is-on"); });
    }

    /* ---------- progresso + menu ativo ---------- */
    gsap.to("#progress", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.2 } });
    ["sobre", "projetos", "faco", "contato"].forEach(function (id) {
      var link = $('.nav__links a[href="#' + id + '"]');
      ScrollTrigger.create({
        trigger: "#" + id, start: "top 55%", end: "bottom 55%",
        onToggle: function (s) { link.classList.toggle("is-active", s.isActive); }
      });
    });

    // recalcula medidas depois que fonte e imagens terminarem de carregar
    var refresh = function () { ScrollTrigger.refresh(); };
    window.addEventListener("load", refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    cleanups.push(function () { window.removeEventListener("load", refresh); });

    // posições de destino dos links do menu (seções fixadas)
    ScrollTrigger.addEventListener("refresh", function () {
      ScrollTrigger.getAll().forEach(function (st) {
        if (st.pin && st.trigger && st.trigger.id) pinStarts[st.trigger.id] = st.start;
      });
      var about = $("#sobre");
      pinStarts["sobre"] = about.getBoundingClientRect().top + window.scrollY;
    });

    return function () {
      ev.clear();
      cleanups.forEach(function (fn) { fn(); });
      cars.forEach(function (t) { t.kill(); });
      traffic.textContent = "";
      veil.remove();
    };
  });

  // movimento reduzido: cartões em fila com snap, sem pin; conteúdo todo visível (CSS cuida disso)
  mm.add("(prefers-reduced-motion: reduce)", function () {
    var link = $$(".nav__links a");
    var secs = ["sobre", "projetos", "faco", "contato"].map(function (id) { return $("#" + id); });
    var onScroll = function () {
      var y = window.scrollY + window.innerHeight * 0.4;
      secs.forEach(function (s, i) { link[i].classList.toggle("is-active", y >= s.offsetTop && y < s.offsetTop + s.offsetHeight); });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return function () { window.removeEventListener("scroll", onScroll); };
  });
})();
