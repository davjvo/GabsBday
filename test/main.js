/* ==========================================================
   Gabs' birthday — behaviour (no libraries)
   ========================================================== */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG || {};
  const LANG = document.documentElement.lang === "es" ? "es" : "en";
  const ROOT = document.documentElement.dataset.root || "";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  document.documentElement.classList.add("js");

  /* ---------- text used by scripts ---------- */
  const STR = {
    en: {
      days: "days", hours: "hours", mins: "minutes", secs: "seconds",
      today: "It's party day!",
      sending: "Saving…",
      saving: { rsvp: "Saving your RSVP to Google. This can take a few seconds…", song: "Saving your song to Google. This can take a few seconds…", note: "Saving your note to Google. This can take a few seconds…" },
      slow: "Still saving, please keep this page open…",
      lost: "Sorry, that didn't go through. Please send it again.",
      rsvpOk: "Thank you! We got your answer.",
      songOk: "Added to the playlist!",
      songDup: "You've already requested a song. Just one per guest!",
      noteOk: "Your note is on the wall. Thank you!",
      notePending: "Thank you! Your note will appear once it's approved.",
      err: "Something went wrong. Please try again in a moment.",
      offline: "We couldn't reach the server. Check your connection and try again.",
      required: "Please fill in the required fields.",
      demo: "Demo mode: saved only in this browser.",
      by: "from",
      captcha: "Please tick the \"I'm not a robot\" box.",
      captchaFail: "The robot check didn't go through. Please tick it again.",
      calTitle: "Gabs' birthday",
      prev: "Previous", next: "Next", page: (a, b) => `${a} of ${b}`,
      seeAll: "See all", close: "Close", allSongs: "All requested songs", allNotes: "All the notes",
      search: "Search song, artist or name", noMatch: "No songs match that search.",
      count: (n, w) => `${n} ${w}`, songsW: ["song", "songs"], notesW: ["note", "notes"]
    },
    es: {
      days: "días", hours: "horas", mins: "minutos", secs: "segundos",
      today: "¡Hoy es la fiesta!",
      sending: "Guardando…",
      saving: { rsvp: "Guardando tu confirmación en Google. Puede tardar unos segundos…", song: "Guardando tu canción en Google. Puede tardar unos segundos…", note: "Guardando tu mensajito en Google. Puede tardar unos segundos…" },
      slow: "Seguimos guardando, por favor no cierres esta página…",
      lost: "Ups, no se pudo enviar. Por favor, envíalo de nuevo.",
      rsvpOk: "¡Gracias! Recibimos tu respuesta.",
      songOk: "¡Agregada a la playlist!",
      songDup: "Ya pediste tu canción. ¡Solo una por persona!",
      noteOk: "Tu mensajito ya está en el muro. ¡Gracias!",
      notePending: "¡Gracias! Tu mensajito aparecerá cuando sea aprobado.",
      err: "Algo salió mal. Inténtalo de nuevo en un momento.",
      offline: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
      required: "Por favor, completa los campos obligatorios.",
      demo: "Modo demo: se guarda solo en este navegador.",
      by: "de",
      captcha: "Marca la casilla \"No soy un robot\".",
      captchaFail: "La verificación no funcionó. Márcala de nuevo, por favor.",
      calTitle: "Cumpleaños de Gabs",
      prev: "Anterior", next: "Siguiente", page: (a, b) => `${a} de ${b}`,
      seeAll: "Ver todo", close: "Cerrar", allSongs: "Todas las canciones", allNotes: "Todos los mensajitos",
      search: "Busca canción, artista o nombre", noMatch: "Ninguna canción coincide con esa búsqueda.",
      count: (n, w) => `${n} ${w}`, songsW: ["canción", "canciones"], notesW: ["mensajito", "mensajitos"]
    }
  }[LANG];

  /* ==========================================================
     Data layer: Google Apps Script, or localStorage demo mode
     ========================================================== */
  const DEMO = !CFG.endpoint;
  const guestCode = new URLSearchParams(location.search).get("g") || "";

  // fetch that gives up after `ms` instead of waiting forever.
  async function fetchWithTimeout(url, opts, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try { return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal })); }
    finally { clearTimeout(timer); }
  }
  // Apps Script answers errors (quota, timeouts) with an HTML page, so
  // never trust res.json(): read text and check it really is our JSON.
  async function readJson(res) {
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { throw Object.assign(new Error("bad_response"), { server: true }); }
    if (!json || typeof json.ok !== "boolean") throw Object.assign(new Error("bad_response"), { server: true });
    return json;
  }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const api = {
    async list(kind) {
      if (DEMO) return demoGet(kind);
      const res = await fetchWithTimeout(`${CFG.endpoint}?action=list&kind=${encodeURIComponent(kind)}`, {}, 20000);
      const json = await readJson(res);
      if (!json.ok) throw new Error(json.error || "error");
      return json.items || [];
    },
    async send(kind, data) {
      // `sid` lets the backend ignore a repeat of the same submission,
      // so the retry below can never add the same RSVP twice.
      const payload = Object.assign({ kind, lang: LANG, guest: guestCode, sid: newId() }, data);
      if (DEMO) return demoSend(payload);
      // text/plain avoids a CORS preflight, which Apps Script can't answer.
      const opts = { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow", keepalive: true };
      let lastErr;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          // keepalive lets the send finish if the guest closes the page; the
          // retry goes without it in case a browser handles it badly.
          return await readJson(await fetchWithTimeout(CFG.endpoint, attempt ? Object.assign({}, opts, { keepalive: false }) : opts, 25000));
        } catch (e) { lastErr = e; }
        await wait(1500);
      }
      // Some in-app browsers (Instagram, Facebook, some WhatsApp views) block
      // reading the answer after Google's redirect even though the request
      // itself got through. Last try: send it "blind". If the browser
      // delivers it, count it as sent. Same sid, so no duplicates.
      if (!lastErr.server) {
        try {
          await fetchWithTimeout(CFG.endpoint, Object.assign({}, opts, { mode: "no-cors", keepalive: false }), 25000);
          return { ok: true, unconfirmed: true };
        } catch (e) { /* fall through */ }
      }
      throw lastErr;
    }
  };

  function demoGet(kind) {
    return JSON.parse(localStorage.getItem("gabs-demo-" + kind) || "[]");
  }
  function demoSend(p) {
    const items = demoGet(p.kind);
    const key = (p.guest || p.name || "").trim().toLowerCase();
    if (p.kind === "song" && items.some(i => i.key === key)) return { ok: false, error: "duplicate" };
    items.push(Object.assign({ key, time: new Date().toISOString() }, p));
    localStorage.setItem("gabs-demo-" + p.kind, JSON.stringify(items));
    return { ok: true, approved: true };
  }

  /* ==========================================================
     Splash + music
     ========================================================== */
  const musicBtn = $("#music-btn");
  const splash = $("#splash");
  const music = CFG.youtubeId ? youtubeMusic(CFG.youtubeId) : mp3Music(ROOT + (CFG.song || "assets/audio/song.mp3"));

  function setMusicUi() {
    if (!musicBtn) return;
    musicBtn.classList.toggle("paused", music.paused());
    musicBtn.setAttribute("aria-pressed", String(!music.paused()));
  }

  // MP3 file in the repo
  function mp3Music(src) {
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "auto";
    audio.addEventListener("play", () => setMusicUi());
    audio.addEventListener("pause", () => setMusicUi());
    return {
      play() { audio.play().catch(() => setMusicUi()); }, // missing file or blocked: stay silent
      pause() { audio.pause(); },
      paused() { return audio.paused; }
    };
  }

  // Song streamed from YouTube in a hidden player (YouTube IFrame API)
  function youtubeMusic(id) {
    let player = null, ready = false, wantPlay = false, playing = false;
    const box = document.createElement("div");
    box.className = "yt-box";
    box.setAttribute("aria-hidden", "true");
    box.innerHTML = '<div id="yt-player"></div>';
    document.body.appendChild(box);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      player = new YT.Player("yt-player", {
        width: 200, height: 200, videoId: id,
        playerVars: { autoplay: 0, controls: 0, loop: 1, playlist: id, playsinline: 1, start: +CFG.youtubeStart || 0, rel: 0 },
        events: {
          onReady: () => { ready = true; player.setVolume(80); if (wantPlay) player.playVideo(); },
          onStateChange: (e) => { playing = e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.BUFFERING; setMusicUi(); }
        }
      });
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
    return {
      play() { wantPlay = true; if (ready) player.playVideo(); },
      pause() { wantPlay = false; if (ready) player.pauseVideo(); },
      paused() { return !playing; }
    };
  }

  function enter(withMusic) {
    if (withMusic) music.play();
    splash.classList.add("gone");
    document.body.classList.remove("locked");
    musicBtn.hidden = false;
    setMusicUi();
    revealHero();
  }
  if (splash) {
    document.body.classList.add("locked");
    $("#enter").addEventListener("click", () => enter(true));
    $("#enter-silent").addEventListener("click", () => enter(false));
  }
  musicBtn && musicBtn.addEventListener("click", () => {
    if (music.paused()) music.play(); else music.pause();
  });
  let resumeMusic = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !music.paused()) { music.pause(); resumeMusic = true; }
    else if (!document.hidden && resumeMusic) { resumeMusic = false; music.play(); }
  });

  /* ==========================================================
     Scroll animations
     ========================================================== */
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach(e => {
          if (!e.isIntersecting) return;
          e.target.classList.add("in");
          e.target.dispatchEvent(new CustomEvent("revealed"));
          io.unobserve(e.target);
        });
      }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" })
    : null;
  function watch(el) { io ? io.observe(el) : el.classList.add("in"); }
  function revealHero() { $$(".hero .reveal").forEach(el => el.classList.add("in")); }
  $$(".reveal").forEach(el => { if (!el.closest(".hero")) watch(el); });
  if (!splash) revealHero();

  // Top bar turns solid after the portada; light parallax on the portada photo.
  const topbar = $(".topbar");
  const heroBg = $(".hero-bg");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ticking = false;
  function onScroll() {
    const y = window.scrollY;
    topbar && topbar.classList.toggle("solid", y > window.innerHeight * 0.8);
    if (heroBg && !reduce && y < window.innerHeight * 1.2) heroBg.style.transform = `translateY(${y * 0.3}px)`;
    ticking = false;
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ==========================================================
     Details from config
     ========================================================== */
  const start = new Date(CFG.start);
  const end = CFG.end ? new Date(CFG.end) : new Date(start.getTime() + 4 * 3600e3);
  const locale = LANG === "es" ? "es" : "en-US";
  // Always show the party's own (Santo Domingo) date and time, not the guest's.
  const tz = CFG.timeZone || "America/Santo_Domingo";
  const fmt = (d, o) => isNaN(d) ? "" : new Intl.DateTimeFormat(locale, Object.assign({ timeZone: tz }, o)).format(d);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const fill = {
    date: cap(fmt(start, { day: "numeric", month: "long" })),
    weekday: cap(fmt(start, { weekday: "long" })) + " · " + fmt(start, { year: "numeric" }),
    time: fmt(start, { hour: "numeric", minute: "2-digit" }),
    timeEnd: CFG.end ? fmt(end, { hour: "numeric", minute: "2-digit" }) : "",
    dress: (CFG.dressCode || {})[LANG] || "",
    venue: CFG.venueName || "",
    address: CFG.address || "",
    rsvpBy: cap(fmt(new Date(CFG.rsvpBy + "T12:00-04:00"), { day: "numeric", month: "long" })),
    fullDate: cap(fmt(start, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))
  };
  $$("[data-cfg]").forEach(el => { const v = fill[el.dataset.cfg]; if (v) el.textContent = v; });
  if (!fill.timeEnd) $$(".until").forEach(el => { el.hidden = true; });

  // Map and directions
  const q = encodeURIComponent(CFG.mapQuery || "");
  const map = $("#map");
  const gmaps = $("#gmaps");
  const waze = $("#waze");
  if (gmaps) gmaps.href = CFG.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${q}`;
  if (q) {
    if (map) map.src = `https://maps.google.com/maps?q=${q}&z=15&output=embed`;
    if (waze) waze.href = `https://waze.com/ul?q=${q}&navigate=yes`;
  } else {
    if (map) map.hidden = true;
    if (waze) waze.hidden = true;
  }

  // Add to calendar (.ics download, works with Apple, Google and Outlook)
  const calBtn = $("#add-cal");
  calBtn && calBtn.addEventListener("click", () => {
    const stamp = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const esc = s => String(s).replace(/([,;\\])/g, "\\$1");
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//gabs-birthday//EN", "BEGIN:VEVENT",
      "UID:gabs-birthday-" + stamp(start) + "@invite",
      "DTSTAMP:" + stamp(new Date()), "DTSTART:" + stamp(start), "DTEND:" + stamp(end),
      "SUMMARY:" + esc(STR.calTitle),
      "LOCATION:" + esc([CFG.venueName, CFG.address].filter(Boolean).join(", ")),
      "URL:" + location.href.split("?")[0],
      "END:VEVENT", "END:VCALENDAR"
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "gabs-birthday.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  /* ---------- countdown (counts up from 0 the first time it appears) ---------- */
  const cd = $("#countdown");
  if (cd) {
    const parts = () => {
      let s = Math.max(0, Math.floor((start - Date.now()) / 1000));
      const d = Math.floor(s / 86400); s %= 86400;
      return [d, Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
    };
    const labels = [STR.days, STR.hours, STR.mins, STR.secs];
    cd.innerHTML = labels.map(l => `<div><b>0</b><span>${l}</span></div>`).join("");
    const nums = $$("b", cd);
    const render = () => {
      if (start - Date.now() <= 0) { cd.innerHTML = `<p class="big">${STR.today}</p>`; return false; }
      parts().forEach((v, i) => { nums[i].textContent = String(v).padStart(2, "0"); });
      return true;
    };
    const tickUp = () => {
      const target = parts(); const t0 = performance.now(); const dur = reduce ? 0 : 1400;
      (function frame(now) {
        const k = Math.min(1, (now - t0) / (dur || 1)); const e = 1 - Math.pow(1 - k, 3);
        target.forEach((v, i) => { nums[i].textContent = String(Math.round(v * e)).padStart(2, "0"); });
        if (k < 1) requestAnimationFrame(frame);
        else if (render()) { const t = setInterval(() => { if (!render()) clearInterval(t); }, 1000); }
      })(t0);
    };
    if (isNaN(start)) cd.remove();
    else { cd.addEventListener("revealed", tickUp, { once: true }); cd.classList.add("reveal"); watch(cd); }
  }

  /* ==========================================================
     Night sky: twinkling stars + falling stars
     ========================================================== */
  $$(".sky").forEach(sky => {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < (+sky.dataset.stars || 60); i++) {
      const s = document.createElement("i");
      s.className = "star";
      s.style.cssText = `left:${rnd(0, 100)}%;top:${rnd(0, 100)}%;--s:${rnd(1, 2.6).toFixed(1)}px;--o:${rnd(.35, 1).toFixed(2)};--d:${rnd(2, 6).toFixed(1)}s;animation-delay:-${rnd(0, 6).toFixed(1)}s`;
      frag.appendChild(s);
    }
    for (let i = 0; i < (+sky.dataset.shooting || 3); i++) {
      const s = document.createElement("b");
      s.className = "shooting";
      s.style.cssText = `top:${rnd(0, 45)}%;left:${rnd(35, 105)}%;--dur:${rnd(5, 9).toFixed(1)}s;animation-delay:${(i * 2.2 + rnd(0, 2)).toFixed(1)}s`;
      frag.appendChild(s);
    }
    sky.appendChild(frag);
  });

  /* ==========================================================
     Wish list: one button to the external list (config.js)
     ========================================================== */
  const dressLink = $("#dress-link");
  if (dressLink && CFG.dressCodeUrl) dressLink.href = CFG.dressCodeUrl;

  const wishlist = $("#wishlist-link");
  if (wishlist) {
    if (CFG.wishlistUrl && CFG.wishlistUrl !== "#") wishlist.href = CFG.wishlistUrl;
    else wishlist.removeAttribute("target");
  }
  const amazon = $("#amazon-link");
  if (amazon) {
    if (CFG.amazonUrl) amazon.href = CFG.amazonUrl;
    else amazon.hidden = true;
  }

  /* ==========================================================
     Forms
     ========================================================== */
  function flash(el, text, kind) { if (!el) return; el.textContent = text; el.className = "form-msg " + (kind || ""); }
  function formData(form) {
    const o = {};
    new FormData(form).forEach((v, k) => { o[k] = String(v).trim(); });
    return o;
  }
  /* reCAPTCHA v2 checkbox: one widget per form, only when a site key is set */
  const CAPTCHA = !!CFG.recaptchaSiteKey;
  const captchaIds = new Map();
  if (CAPTCHA) {
    window.gabsCaptchaReady = () => {
      $$(".captcha").forEach(el => {
        captchaIds.set(el.closest("form"), grecaptcha.render(el, { sitekey: CFG.recaptchaSiteKey }));
      });
    };
    const s = document.createElement("script");
    s.src = `https://www.google.com/recaptcha/api.js?onload=gabsCaptchaReady&render=explicit&hl=${LANG}`;
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  } else {
    $$(".captcha").forEach(el => { el.hidden = true; });
  }
  const captchaToken = form => (CAPTCHA && window.grecaptcha && captchaIds.has(form)) ? grecaptcha.getResponse(captchaIds.get(form)) : "";
  const captchaReset = form => { if (CAPTCHA && window.grecaptcha && captchaIds.has(form)) grecaptcha.reset(captchaIds.get(form)); };

  /* Forms wait for Google to confirm the save (a few seconds), showing a
     "saving" message with a progress bar, so nobody leaves thinking an RSVP
     went through when it didn't. */
  function handle(form, kind, onOk) {
    if (!form) return;
    const msg = $(".form-msg", form);
    const btn = $("button[type=submit]", form);
    const label = btn.textContent;
    let busy = false;
    const unlock = () => { busy = false; btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = label; };
    // Coming back with the Back button can restore a frozen copy of the page
    // with the button still saying "Saving…". Reset it.
    window.addEventListener("pageshow", ev => { if (ev.persisted) { unlock(); flash(msg, ""); } });
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (busy) return;
      if (!form.checkValidity()) { form.reportValidity(); flash(msg, STR.required, "err"); return; }
      const data = formData(form);
      delete data["g-recaptcha-response"];
      if (CAPTCHA) {
        data.captcha = captchaToken(form);
        if (!data.captcha) { flash(msg, STR.captcha, "err"); return; }
      }
      if (navigator.onLine === false) { flash(msg, STR.offline, "err"); return; }
      busy = true; btn.disabled = true; btn.setAttribute("aria-busy", "true");
      btn.textContent = STR.sending;
      flash(msg, STR.saving[kind], "wait");
      const slow = setTimeout(() => flash(msg, STR.slow, "wait"), 8000);
      let r = null, failed = null;
      try { r = await api.send(kind, data); } catch (e) { failed = e; }
      clearTimeout(slow);
      unlock();
      captchaReset(form);
      flash(msg, "");
      if (failed) return flash(msg, failed.server ? STR.lost : STR.offline, "err");
      if (!r.ok && r.error === "captcha") return flash(msg, STR.captchaFail, "err");
      try { onOk(r, data, msg); } catch (e) { /* saved; ignore display hiccups */ }
    });
  }

  // RSVP: hide companions when not attending
  const rsvp = $("#rsvp-form");
  if (rsvp) {
    const guests = $("#rsvp-guests-field", rsvp);
    rsvp.addEventListener("change", () => {
      const no = (rsvp.elements.attending.value === "no");
      guests.hidden = no;
    });
  }
  handle(rsvp, "rsvp", (r, data, msg) => {
    if (!r.ok) return flash(msg, STR.lost, "err");
    rsvp.closest(".form-box").classList.add("done");
  });

  /* ----------------------------------------------------------
     Pages: songs are shown 5 at a time and notes 4 at a time
     (a 2x2 grid) with ‹ › buttons. Every page sits in the same
     grid cell, so the box is always as tall as the tallest page
     and the layout never jumps (a short last page keeps the
     space of a full one).
     ---------------------------------------------------------- */
  const PER_PAGE = 5;
  function paginate(box, items, makeEl, pageTag, onSeeAll, per = PER_PAGE) {
    const old = box.nextElementSibling;
    if (old && old.classList.contains("pager")) old.parentNode.removeChild(old);
    box.innerHTML = "";
    box.hidden = !items.length;
    if (!items.length) return;
    const pages = [];
    for (let p = 0; p * per < items.length; p++) {
      const page = document.createElement(pageTag);
      page.className = "page";
      items.slice(p * per, (p + 1) * per).forEach((it, i) => page.appendChild(makeEl(it, p * per + i, i)));
      box.appendChild(page);
      pages.push(page);
    }
    let cur = 0;
    const nav = document.createElement("nav");
    nav.className = "pager";
    nav.hidden = pages.length < 2;
    nav.innerHTML = `<div class="pager-row"><button type="button" class="pager-btn" data-d="-1" aria-label="${STR.prev}">‹</button><span class="pager-pos" aria-live="polite"></span><button type="button" class="pager-btn" data-d="1" aria-label="${STR.next}">›</button></div><button type="button" class="see-all">${STR.seeAll}</button>`;
    const [prev, next] = $$(".pager-btn", nav);
    $(".see-all", nav).addEventListener("click", onSeeAll);
    function show(n, animate) {
      cur = (n + pages.length) % pages.length;
      pages.forEach((pg, i) => {
        const on = i === cur;
        pg.classList.toggle("on", on);
        pg.setAttribute("aria-hidden", on ? "false" : "true");
        if (on && animate) { pg.classList.remove("flip"); void pg.offsetWidth; pg.classList.add("flip"); }
      });
      $(".pager-pos", nav).textContent = STR.page(cur + 1, pages.length);
    }
    prev.addEventListener("click", () => show(cur - 1, true));
    next.addEventListener("click", () => show(cur + 1, true));
    box.after(nav);
    show(0, false);
  }

  /* ----------------------------------------------------------
     "See all" modal: a native <dialog>. Closes with the ✕ button,
     the Esc key, or a click outside the panel. The page behind
     stops scrolling while it is open.
     ---------------------------------------------------------- */
  const modal = document.createElement("dialog");
  modal.className = "modal";
  modal.innerHTML = `<div class="modal-panel" role="document">
      <header class="modal-head"><div><h3 class="modal-title" id="modal-title"></h3><p class="modal-count"></p></div>
        <button type="button" class="modal-close" aria-label="${STR.close}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
      <label class="modal-search" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" autocomplete="off" placeholder="${STR.search}" aria-label="${STR.search}"></label>
      <div class="modal-body" tabindex="-1"></div>
    </div>`;
  modal.setAttribute("aria-labelledby", "modal-title");
  document.body.appendChild(modal);
  const mBody = $(".modal-body", modal), mSearch = $(".modal-search", modal), mInput = $("input", mSearch);
  function closeModal() { if (modal.close) { if (modal.open) modal.close(); } else { modal.removeAttribute("open"); modal.dispatchEvent(new Event("close")); } }
  $(".modal-close", modal).addEventListener("click", closeModal);
  modal.addEventListener("click", ev => { if (ev.target === modal) closeModal(); });
  // Esc always closes (even while typing in the search box, which would otherwise just clear it)
  modal.addEventListener("keydown", ev => { if (ev.key === "Escape") { ev.preventDefault(); closeModal(); } });
  modal.addEventListener("close", () => { document.documentElement.classList.remove("modal-open"); mInput.value = ""; });
  function openModal({ title, kind, items, words, render, searchable }) {
    modal.className = `modal modal-${kind}`;
    $(".modal-title", modal).textContent = title;
    mSearch.hidden = !searchable;
    function draw(list) {
      mBody.innerHTML = "";
      const n = list.length;
      $(".modal-count", modal).textContent = STR.count(n, words[n === 1 ? 0 : 1]);
      if (!n) { const p = document.createElement("p"); p.className = "modal-empty"; p.textContent = STR.noMatch; mBody.appendChild(p); return; }
      const wrap = document.createElement(kind === "songs" ? "ol" : "div");
      wrap.className = "modal-list";
      list.forEach((it, i) => wrap.appendChild(render(it, i, 0)));
      mBody.appendChild(wrap);
    }
    mInput.oninput = () => {
      const q = norm(mInput.value);
      draw(q ? items.filter(s => norm(`${s.title} ${s.artist} ${s.name}`).includes(q)) : items);
    };
    draw(items);
    document.documentElement.classList.add("modal-open");
    if (modal.showModal) modal.showModal(); else modal.setAttribute("open", "");
    mBody.scrollTop = 0;
    (searchable && matchMedia("(hover: hover)").matches ? mInput : $(".modal-close", modal)).focus();
  }
  // Case- and accent-insensitive search ("cancion" finds "canción")
  function norm(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

  // Song requests: one per person, newest first
  const songForm = $("#song-form");
  const songList = $("#song-list");
  const SONG_KEY = "gabs-song-done";
  let songItems = [];
  if (songForm && localStorage.getItem(SONG_KEY)) songForm.closest(".form-box").classList.add("done");
  handle(songForm, "song", (r, data, msg) => {
    if (!r.ok && r.error === "duplicate") { localStorage.setItem(SONG_KEY, "1"); return flash(msg, STR.songDup, "err"); }
    if (!r.ok) return flash(msg, STR.lost, "err");
    localStorage.setItem(SONG_KEY, "1");
    songForm.closest(".form-box").classList.add("done");
    showSongs([data].concat(songItems));
    loadSongs();
  });
  function songItem(s, i, k) {
    const li = document.createElement("li");
    li.style.setProperty("--k", k);
    li.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-note"/></svg><span><b></b> · <span></span></span><small></small>`;
    $("b", li).textContent = s.title;
    $("span > span", li).textContent = s.artist;
    $("small", li).textContent = `${STR.by} ${s.name}`;
    return li;
  }
  function showSongs(items) {
    if (!songList) return;
    paginate(songList, items, songItem, "ol", () => openModal({ title: STR.allSongs, kind: "songs", items, words: STR.songsW, render: songItem, searchable: true }));
  }
  async function loadSongs() {
    if (!songList) return;
    try {
      songItems = (await api.list("song")).slice().reverse();
      showSongs(songItems);
    } catch (e) { /* list stays as it was */ }
  }

  // Note wall: shuffled on every visit, 4 per page (2x2).
  // Your own note (just sent) goes first so you can see it.
  const wallForm = $("#wall-form");
  const wall = $("#wall-notes");
  let myNote = null;
  handle(wallForm, "note", (r, data, msg) => {
    if (!r.ok) return flash(msg, STR.lost, "err");
    wallForm.reset();
    flash(msg, r.approved === false ? STR.notePending : STR.noteOk, "ok");
    if (r.approved !== false) { myNote = data; loadWall(); }
  });
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function noteEl(n, i, k) {
    const el = document.createElement("article");
    el.className = `note c${i % 5}`;
    el.style.setProperty("--tilt", (((i * 37) % 7) - 3) * 0.6 + "deg");
    el.style.setProperty("--k", k);
    el.innerHTML = "<p></p><footer></footer>";
    $("p", el).textContent = n.message;
    $("footer", el).textContent = "— " + n.name;
    return el;
  }
  async function loadWall() {
    if (!wall) return;
    let items = [];
    try { items = shuffle((await api.list("note")).slice()); } catch (e) { if (!myNote) return; }
    if (myNote) {
      const at = items.findIndex(n => n.name === myNote.name && n.message === myNote.message);
      if (at >= 0) items.splice(at, 1);
      items.unshift(myNote);
    }
    paginate(wall, items, noteEl, "div", () => openModal({ title: STR.allNotes, kind: "notes", items, words: STR.notesW, render: noteEl }), 4);
  }

  if (DEMO) $$(".demo-note").forEach(el => { el.textContent = STR.demo; el.hidden = false; });

  loadSongs();
  loadWall();
})();
