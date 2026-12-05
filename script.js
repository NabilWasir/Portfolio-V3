/* Shared behaviour: theme toggle, nav auto-hide on phones, scroll reveal, contact form */
(function () {
  var root = document.documentElement;

  /* ---- Theme (dark by default, choice remembered across pages) ---- */
  var btn = document.getElementById("mode");
  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    if (!btn) return;
    var light = theme === "light";
    var img = btn.querySelector("img");
    img.src = light ? btn.getAttribute("data-icon-dark") : btn.getAttribute("data-icon-light");
    var label = light ? "Switch to dark mode" : "Switch to light mode";
    btn.setAttribute("aria-label", label);
    btn.setAttribute("data-label", label);
    btn.setAttribute("aria-pressed", String(light));
  }
  applyTheme(root.getAttribute("data-theme") === "light" ? "light" : "dark");
  if (btn) {
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      applyTheme(next);
      saveTheme(next);
    });
  }

  function saveTheme(theme) {
    try { localStorage.setItem("theme", theme); } catch (e) {}
    window.name = window.name.replace(/(^|;)theme=\w+;?/, "$1") + "theme=" + theme + ";";
  }
  function savedTheme() {
    var t = null;
    try { t = localStorage.getItem("theme"); } catch (e) {}
    if (!t) { var m = /(?:^|;)theme=(light|dark)/.exec(window.name); if (m) t = m[1]; }
    return t === "light" || t === "dark" ? t : null;
  }
  /* Keep the theme when coming back with the browser buttons or from another tab */
  window.addEventListener("pageshow", function () { var t = savedTheme(); if (t) applyTheme(t); });
  window.addEventListener("storage", function (e) { if (e.key === "theme" && (e.newValue === "light" || e.newValue === "dark")) applyTheme(e.newValue); });

  /* ---- Logo toggles the edit button next to it ---- */
  (function () {
    var brand = document.getElementById("brand"), toggle = document.getElementById("logo-toggle");
    if (!brand || !toggle) return;
    function set(open) { brand.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); }
    toggle.addEventListener("click", function () { set(!brand.classList.contains("open")); });
    document.addEventListener("click", function (e) {
      if (document.body.classList.contains("ce-editing") || brand.contains(e.target) || e.target.closest(".ce-ui")) return;
      set(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !document.body.classList.contains("ce-editing") && !document.querySelector(".ce-back")) set(false);
    });
  })();

  /* ---- Nav: scroll the current page's icon into view on small screens ---- */
  function centerCurrent() {
    var row = document.querySelector(".nav-scroll");
    var cur = row && row.querySelector('[aria-current="page"]');
    if (!row || !cur || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2;
  }
  centerCurrent();
  window.addEventListener("resize", centerCurrent);

  /* ---- Dock magnification (mouse on wide screens): icons near the pointer grow and push their neighbours aside ---- */
  (function dock() {
    var nav = document.querySelector(".site-nav");
    var row = document.querySelector(".nav-scroll");
    if (!nav || !row) return;
    var icons = [].slice.call(row.querySelectorAll(".nav-icon"));
    var wide = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 640px)");
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    var MAX = 1.55, EASE = 0.28;
    var cur = icons.map(function () { return { s: 1, t: 0 }; });
    var curPad = 0, px = 0, active = false, raf = 0;

    function targets() {
      var navRect = nav.getBoundingClientRect(), left = navRect.left + nav.clientLeft;
      var size = icons[0].offsetWidth, reach = size * 3, extra = [], total = 0, i;
      for (i = 0; i < icons.length; i++) {
        var c = left + icons[i].offsetLeft + icons[i].offsetWidth / 2;   // resting centre, unaffected by the effect
        var d = Math.abs(px - c);
        var f = d < reach ? 0.5 * (1 + Math.cos(Math.PI * d / reach)) : 0;
        var s = 1 + (MAX - 1) * f;
        extra.push({ s: s, e: (s - 1) * icons[i].offsetWidth });
        total += extra[i].e;
      }
      var run = 0, out = { s: [], t: [], pad: total / 2 };
      for (i = 0; i < icons.length; i++) {
        out.s.push(extra[i].s);
        out.t.push(run + extra[i].e / 2 - total / 2);                      // spread evenly around the centre
        run += extra[i].e;
      }
      return out;
    }

    function frame() {
      raf = 0;
      var on = active && wide.matches && !calm.matches;
      var goal = on ? targets() : null, settled = true, i;
      for (i = 0; i < icons.length; i++) {
        var ts = goal ? goal.s[i] : 1, tt = goal ? goal.t[i] : 0;
        cur[i].s += (ts - cur[i].s) * EASE;
        cur[i].t += (tt - cur[i].t) * EASE;
        if (Math.abs(ts - cur[i].s) > 0.002 || Math.abs(tt - cur[i].t) > 0.05) settled = false;
        icons[i].style.transform = "translate3d(" + cur[i].t.toFixed(2) + "px,0,0) scale(" + cur[i].s.toFixed(4) + ")";
        icons[i].style.setProperty("--s", cur[i].s.toFixed(4));
      }
      var tp = goal ? goal.pad : 0;
      curPad += (tp - curPad) * EASE;
      if (Math.abs(tp - curPad) > 0.05) settled = false;
      row.style.setProperty("--dock-pad", curPad.toFixed(2) + "px");
      if (!settled || on) { raf = requestAnimationFrame(frame); return; }
      icons.forEach(function (ic, k) { ic.style.transform = ""; ic.style.removeProperty("--s"); cur[k].s = 1; cur[k].t = 0; });
      row.style.removeProperty("--dock-pad"); curPad = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }

    nav.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || !wide.matches || calm.matches) return;
      px = e.clientX; active = true; kick();
    });
    nav.addEventListener("pointerleave", function () { active = false; kick(); });
    window.addEventListener("resize", function () { if (!wide.matches) { active = false; kick(); } });
  })();

  /* ---- Section animations ----
     Sections already on screen when a page opens slide in one after another;
     everything further down fades in as it scrolls into view. */
  var SECTIONS = ".page-head > *, main > h1, main > .page-lead, main > .page-line, .project-group > h2, .q-section > h2, " +
                 ".q-cta, .contact-side > *, .form > .field, .form > .btn, .site-footer";
  var animIO = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      el.classList.add("in"); animIO.unobserve(el);
      setTimeout(function () { el.classList.remove("reveal", "in"); }, 1100);   // back to the element's own styles
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }) : null;

  function prepareAnimations(main) {
    if (!main || main.hidden) return;
    var list = [].slice.call(main.querySelectorAll(SECTIONS + ", .reveal, [data-anim]"));
    list = list.filter(function (e, i) { return list.indexOf(e) === i; });
    list.forEach(function (e) {
      e.setAttribute("data-anim", "1");
      e.classList.remove("rise", "in"); e.classList.add("reveal"); e.style.removeProperty("--d");
    });
    var first = 0, h = window.innerHeight;
    list.forEach(function (e) {
      if (e.getBoundingClientRect().top < h * 0.92) {            // on screen now: slide in, staggered
        e.classList.remove("reveal");
        e.style.setProperty("--d", Math.min(first++, 8) * 70 + "ms");
        void e.offsetWidth; e.classList.add("rise");
      } else {                                                    // further down: fade in when scrolled to
        var sib = 0, p = e.previousElementSibling;
        while (p) { if (p.hasAttribute("data-anim")) sib++; p = p.previousElementSibling; }
        e.style.setProperty("--d", Math.min(sib, 5) * 70 + "ms");
        if (animIO) animIO.observe(e); else e.classList.add("in");
      }
    });
  }
  var allMains = [].slice.call(document.querySelectorAll("main"));
  if (allMains.length > 1) {                       // single-file preview: wait for its router to hide the other pages
    requestAnimationFrame(function () { allMains.forEach(prepareAnimations); });
    window.addEventListener("hashchange", function () { setTimeout(function () { allMains.forEach(prepareAnimations); }, 30); });
  } else {
    allMains.forEach(prepareAnimations);
  }

  /* ---- Contact form (Netlify Forms, with a direct-email fallback) ---- */
  document.addEventListener("submit", function (ev) {
    var form = ev.target;
    if (!form || form.id !== "contact-form" || document.body.classList.contains("ce-editing")) return;
    ev.preventDefault();
    var status = document.getElementById("form-status");
    var submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    status.className = "form-status";
    status.textContent = "Sending...";
    var body = new URLSearchParams(new FormData(form)).toString();
    fetch("/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body
    }).then(function (res) {
      if (!res.ok) throw new Error("bad status");
      form.reset();
      status.className = "form-status ok";
      status.textContent = "Message sent. Thank you, I will reply by email.";
    }).catch(function () {
      status.className = "form-status err";
      status.innerHTML = 'Could not send the message. Please email <a href="mailto:nwrahin04@gmail.com">nwrahin04@gmail.com</a> directly.';
    }).then(function () { submit.disabled = false; });
  });
})();
