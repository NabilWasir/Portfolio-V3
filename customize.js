/* ==========================================================================
   Customize mode: a small on-page editor (login, edit text, add / remove /
   move / align blocks, undo, backup). Loaded before script.js on every page.

   How saving works: edits are stored in this browser (localStorage). "Backup"
   exports them as JSON; saving that JSON as content.json next to index.html
   publishes the edits for every visitor. The login only unlocks this editor.
   ========================================================================== */
(function () {
  "use strict";

  var LS = "ce_data", SS_LOGIN = "ce_login", SS_EDIT = "ce_edit";
  var scriptSrc = document.currentScript && document.currentScript.src;

  /* Built-in login: username fakr (weak hash, works on any address). Change it any time from Login settings. */
  var DEFAULT_AUTH = { u: "fakr", s: "fakr-portfolio", a: "weak", h: "7cc540a59baed" };
  var local = readLocal() || { pages: {}, auth: null };
  var base = { pages: {}, auth: null };
  var editing = false, bar = null, tools = null;
  var selected = null, hovered = null;
  var hist = [], hi = -1, timer = null, fails = 0, lockUntil = 0;

  /* ---------- storage ---------- */
  function readLocal() {
    try {
      var j = JSON.parse(localStorage.getItem(LS) || "null");
      if (j && typeof j.pages === "object") return j;
    } catch (e) {}
    return null;
  }
  function writeLocal() {
    try { localStorage.setItem(LS, JSON.stringify(local)); return true; }
    catch (e) { toast("Could not save here (browser storage is full or blocked). Use Backup to keep your changes."); return false; }
  }
  function ss(k, v) {
    try {
      if (v === undefined) return sessionStorage.getItem(k);
      if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v);
    } catch (e) {}
    return null;
  }

  /* ---------- pages ---------- */
  function mains() { return [].slice.call(document.querySelectorAll("main")); }
  function activeMain() { return mains().filter(function (m) { return !m.hidden; })[0] || mains()[0]; }
  function keyOf(m) {
    var v = m.getAttribute("data-view");
    if (v) return "p-" + v;
    var s = location.pathname.split("/").pop() || "index";
    return s.replace(/\.html?$/, "") || "index";
  }
  function pageHTML(k) { return local.pages[k] != null ? local.pages[k] : base.pages[k]; }
  /* Strip scripts and unsafe attributes from saved or published HTML before showing it */
  function sanitize(html) {
    var t = document.createElement("template");
    t.innerHTML = html;
    [].forEach.call(t.content.querySelectorAll("script,iframe,object,embed,link,meta,base,frame,frameset,applet,style"), function (e) { e.remove(); });
    [].forEach.call(t.content.querySelectorAll("*"), function (e) {
      [].slice.call(e.attributes).forEach(function (a) {
        var n = a.name.toLowerCase(), v = a.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
        var url = n === "href" || n === "src" || n === "action" || n === "formaction" || n === "xlink:href";
        if (n.indexOf("on") === 0 || n === "srcdoc" ||
            (url && (v.indexOf("javascript:") === 0 || v.indexOf("vbscript:") === 0 || (v.indexOf("data:") === 0 && v.indexOf("data:image/") !== 0)))) {
          e.removeAttribute(a.name);
        }
      });
    });
    return t.innerHTML;
  }
  function applyTo(m) {
    var h = pageHTML(keyOf(m));
    if (h == null) return;
    m.innerHTML = sanitize(h);
    [].forEach.call(m.querySelectorAll(".reveal"), function (e) { e.classList.add("in"); });
  }
  mains().forEach(function (m) { m._orig = m.innerHTML; applyTo(m); });

  /* Published edits (content.json), applied under anything saved in this browser */
  if (scriptSrc && window.fetch) {
    try {
      fetch(new URL("content.json", scriptSrc).href, { cache: "no-cache" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || typeof j.pages !== "object") return;
          base = { pages: j.pages, auth: j.auth || null };
          if (!editing) mains().forEach(function (m) { if (local.pages[keyOf(m)] == null) applyTo(m); });
        }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- small helpers ---------- */
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fromHTML(html) { var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  var toastEl, toastTimer;
  function toast(msg) {
    injectStyle();
    if (!toastEl) { toastEl = el("div", "ce-ui ce-toast"); toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("on");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove("on"); }, 3200);
  }

  function modal(title, bodyHTML, buttons, wide) {
    injectStyle();
    var back = el("div", "ce-ui ce-back");
    var box = el("div", "ce-modal" + (wide ? " wide" : ""));
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
    box.innerHTML = "<h2>" + esc(title) + "</h2><div class='ce-body'>" + bodyHTML + "</div><div class='ce-actions'></div>";
    var act = box.querySelector(".ce-actions");
    var api = { el: box, close: function () { back.remove(); document.removeEventListener("keydown", onKey, true); } };
    (buttons || []).forEach(function (b) {
      var btn = el("button", "ce-btn" + (b.primary ? " primary" : ""), esc(b.label));
      btn.type = "button";
      btn.addEventListener("click", function () { if (b.fn) { if (b.fn(api) === false) return; } if (!b.keep) api.close(); });
      act.appendChild(btn);
    });
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); api.close(); } }
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("mousedown", function (e) { if (e.target === back) api.close(); });
    back.appendChild(box); document.body.appendChild(back);
    var first = box.querySelector("input,textarea"); if (first) first.focus();
    return api;
  }
  function val(box, name) { var f = box.querySelector("[name=" + name + "]"); return f ? f.value : ""; }

  /* ---------- login ---------- */
  function hasCrypto() { return !!(window.crypto && crypto.subtle && window.TextEncoder); }
  function hex(buf) { return [].map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function weak(s) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }
  function makeHash(pw, salt, alg) {
    if (alg === "pbkdf2") {
      if (!hasCrypto()) return Promise.reject(new Error("nocrypto"));
      var enc = new TextEncoder();
      return crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]).then(function (k) {
        return crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 150000, hash: "SHA-256" }, k, 256);
      }).then(hex);
    }
    return Promise.resolve(weak(salt + ":" + pw));
  }
  function newAuth(user, pw) {
    var alg = hasCrypto() ? "pbkdf2" : "weak", salt = "";
    for (var i = 0; i < 16; i++) salt += Math.floor(Math.random() * 36).toString(36);
    return makeHash(pw, salt, alg).then(function (h) { return { u: user.trim(), s: salt, a: alg, h: h }; });
  }
  function verify(auth, user, pw) {
    return makeHash(pw, auth.s, auth.a).then(function (h) { return h === auth.h && user.trim().toLowerCase() === auth.u.toLowerCase(); });
  }
  function currentAuth() { return local.auth || base.auth || DEFAULT_AUTH; }

  function loginDialog() {
    var auth = currentAuth();
    if (!auth) {
      modal("Create your login",
        "<p class='ce-note'>Choose the username and password you will use to unlock Customize. They are stored (hashed) in this browser. Use Backup after logging in to carry them to other devices.</p>" +
        "<label>Username<input name='u' autocomplete='username'></label>" +
        "<label>Password (4+ characters)<input name='p' type='password' autocomplete='new-password'></label>" +
        "<label>Repeat password<input name='p2' type='password' autocomplete='new-password'></label><p class='ce-err' role='alert'></p>",
        [{ label: "Cancel" }, { label: "Create login", primary: true, keep: true, fn: function (api) {
          var b = api.el, err = b.querySelector(".ce-err"), u = val(b, "u").trim(), p = val(b, "p");
          if (!u) { err.textContent = "Enter a username."; return false; }
          if (p.length < 4) { err.textContent = "Use at least 4 characters."; return false; }
          if (p !== val(b, "p2")) { err.textContent = "The passwords do not match."; return false; }
          newAuth(u, p).then(function (a) { local.auth = a; writeLocal(); api.close(); ss(SS_LOGIN, "1"); startEditing(); });
          return false;
        } }]);
      return;
    }
    modal("Log in to customize",
      "<label>Username<input name='u' autocomplete='username'></label>" +
      "<label>Password<input name='p' type='password' autocomplete='current-password'></label><p class='ce-err' role='alert'></p>",
      [{ label: "Cancel" }, { label: "Log in", primary: true, keep: true, fn: function (api) {
        var b = api.el, err = b.querySelector(".ce-err");
        if (Date.now() < lockUntil) { err.textContent = "Too many attempts. Try again in " + Math.ceil((lockUntil - Date.now()) / 1000) + " seconds."; return false; }
        verify(auth, val(b, "u"), val(b, "p")).then(function (ok) {
          if (ok) { fails = 0; api.close(); ss(SS_LOGIN, "1"); startEditing(); }
          else { fails++; if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; } err.textContent = "Wrong username or password."; }
        }).catch(function () { err.textContent = "This browser cannot check passwords on this address. Open the site over https."; });
        return false;
      } }]);
    var m = document.querySelector(".ce-modal"); if (m) m.addEventListener("keydown", function (e) { if (e.key === "Enter") { var b = m.querySelector(".ce-btn.primary"); if (b) b.click(); } });
  }

  function accountDialog() {
    var auth = currentAuth();
    modal("Login settings",
      "<label>Current password<input name='c' type='password' autocomplete='current-password'></label>" +
      "<label>New username<input name='u' value='" + esc(auth ? auth.u : "") + "'></label>" +
      "<label>New password (4+ characters)<input name='p' type='password' autocomplete='new-password'></label><p class='ce-err' role='alert'></p>",
      [{ label: "Cancel" }, { label: "Save login", primary: true, keep: true, fn: function (api) {
        var b = api.el, err = b.querySelector(".ce-err"), u = val(b, "u").trim(), p = val(b, "p");
        if (!u || p.length < 4) { err.textContent = "Enter a username and a password of 4+ characters."; return false; }
        verify(auth, auth.u, val(b, "c")).then(function (ok) {
          if (!ok) { err.textContent = "Current password is wrong."; return; }
          newAuth(u, p).then(function (a) { local.auth = a; writeLocal(); api.close(); toast("Login updated."); });
        }).catch(function () { err.textContent = "Could not check the password here."; });
        return false;
      } }]);
  }

  /* ---------- editor ---------- */
  var SELECTABLE = "section,div,ul,ol,li,p,h1,h2,h3,h4,hr,form,img,dl,dt,dd,footer,figure,a.btn,button.btn";
  var TEXT = "h1,h2,h3,h4,p,.row-title,.row-meta,.label,.tags li,a.btn,dt,figcaption,.project-source,.field label";
  var SINGLE = "h1,h2,h3,h4,.row-title,.row-meta,.label,.tags li,a.btn,dt,.entry-title,.entry-sub,label";

  function closestSel(t, m) {
    var e = t.closest ? t.closest(SELECTABLE) : null;
    return e && e !== m && m.contains(e) ? e : null;
  }
  function enhance() {
    mains().forEach(function (m) {
      [].forEach.call(m.querySelectorAll(TEXT), function (e) {
        if (e.closest(".hp")) return;
        e.setAttribute("contenteditable", "true"); e.setAttribute("spellcheck", "false");
      });
    });
  }
  function unenhance() {
    mains().forEach(function (m) {
      [].forEach.call(m.querySelectorAll("[contenteditable]"), function (e) { e.removeAttribute("contenteditable"); e.removeAttribute("spellcheck"); });
      [].forEach.call(m.querySelectorAll(".ce-selected,.ce-hover"), function (e) { e.classList.remove("ce-selected", "ce-hover"); });
    });
  }
  function cleanHTML(m) {
    var c = m.cloneNode(true);
    [].forEach.call(c.querySelectorAll("[contenteditable],[spellcheck]"), function (e) { e.removeAttribute("contenteditable"); e.removeAttribute("spellcheck"); });
    [].forEach.call(c.querySelectorAll(".ce-selected,.ce-hover"), function (e) {
      e.classList.remove("ce-selected", "ce-hover"); if (!e.getAttribute("class")) e.removeAttribute("class");
    });
    return c.innerHTML;
  }

  /* history + saving */
  function resetHistory() { hist = [cleanHTML(activeMain())]; hi = 0; refreshBar(); }
  function commit() {
    clearTimeout(timer); timer = null;
    var m = activeMain(), html = cleanHTML(m);
    if (html === hist[hi]) return;
    hist = hist.slice(0, hi + 1); hist.push(html); if (hist.length > 60) hist.shift(); hi = hist.length - 1;
    local.pages[keyOf(m)] = html;
    var ok = writeLocal();
    refreshBar(ok ? "All changes saved" : "Not saved");
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(commit, 500); refreshBar("Editing…"); }
  function restore(html) {
    var m = activeMain();
    m.innerHTML = html; enhance(); select(null);
    local.pages[keyOf(m)] = html; writeLocal(); refreshBar("All changes saved");
  }
  function undo() { commit(); if (hi > 0) { hi--; restore(hist[hi]); } }
  function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); } }

  /* selection + floating toolbar */
  function select(e) {
    if (selected) selected.classList.remove("ce-selected");
    if (hovered) { hovered.classList.remove("ce-hover"); hovered = null; }
    selected = e;
    if (e) e.classList.add("ce-selected");
    position();
  }
  var ALIGN_ICON = {
    left: "<svg viewBox='0 0 20 20' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'><path d='M3 5h14M3 10h9M3 15h12'/></svg>",
    center: "<svg viewBox='0 0 20 20' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'><path d='M3 5h14M5.5 10h9M4 15h12'/></svg>",
    right: "<svg viewBox='0 0 20 20' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'><path d='M3 5h14M8 10h9M5 15h12'/></svg>"
  };
  function buildTools() {
    tools = el("div", "ce-ui ce-tools");
    tools.setAttribute("role", "toolbar"); tools.setAttribute("aria-label", "Block tools");
    var defs = [
      ["parent", "Select the block around this one", "&#8598;"], ["up", "Move up", "&#9650;"], ["down", "Move down", "&#9660;"],
      ["left", "Align left", ALIGN_ICON.left], ["center", "Align center", ALIGN_ICON.center], ["right", "Align right", ALIGN_ICON.right],
      ["dup", "Duplicate", "&#10063;"], ["link", "Edit link", "&#128279;"], ["img", "Change image", "&#128444;"], ["del", "Remove", "&#10005;"]
    ];
    tools.innerHTML = "<span class='ce-tag'></span>" + defs.map(function (d) {
      return "<button type='button' class='ce-t' data-act='" + d[0] + "' title='" + d[1] + "' aria-label='" + d[1] + "'>" + d[2] + "</button>";
    }).join("");
    tools.addEventListener("mousedown", function (e) { e.preventDefault(); });
    tools.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (b && !b.disabled) act(b.getAttribute("data-act"));
    });
    document.body.appendChild(tools);
  }
  function labelOf(e) {
    if (e.matches("section")) return "section";
    if (e.matches("li.project")) return "project";
    if (e.matches("li.row")) return "row";
    if (e.matches(".tags li")) return "tag";
    if (e.matches("h1,h2,h3,h4")) return "heading";
    if (e.matches("a.btn,button.btn")) return "button";
    return e.tagName.toLowerCase() === "div" ? "group" : e.tagName.toLowerCase();
  }
  function position() {
    if (!tools) return;
    if (!selected || !document.body.contains(selected)) { tools.style.display = "none"; return; }
    var s = selected;
    tools.style.display = "flex";
    tools.querySelector(".ce-tag").textContent = labelOf(s);
    var linkEl = s.matches("a") ? s : s.querySelector("a");
    tools.querySelector("[data-act=link]").style.display = linkEl ? "" : "none";
    tools.querySelector("[data-act=img]").style.display = s.matches("img") ? "" : "none";
    tools.querySelector("[data-act=up]").disabled = !s.previousElementSibling;
    tools.querySelector("[data-act=down]").disabled = !s.nextElementSibling;
    var al = s.getAttribute("data-align");
    ["left", "center", "right"].forEach(function (a) { tools.querySelector("[data-act=" + a + "]").classList.toggle("on", al === a); });
    var r = s.getBoundingClientRect(), tw = tools.offsetWidth, th = tools.offsetHeight;
    var top = r.top + window.scrollY - th - 8;
    if (r.top - th - 8 < 56) top = r.bottom + window.scrollY + 8;
    var left = Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - tw - 8));
    tools.style.top = top + "px"; tools.style.left = left + "px";
  }

  function act(a) {
    var s = selected, m = activeMain();
    if (!s) return;
    commit();
    if (a === "parent") { var p = s.parentElement && closestSel(s.parentElement, m); if (p) select(p); return; }
    if (a === "up") { var pr = s.previousElementSibling; if (pr) s.parentNode.insertBefore(s, pr); }
    else if (a === "down") { var nx = s.nextElementSibling; if (nx) s.parentNode.insertBefore(nx, s); }
    else if (a === "left" || a === "center" || a === "right") {
      if (s.getAttribute("data-align") === a) s.removeAttribute("data-align"); else s.setAttribute("data-align", a);
    }
    else if (a === "dup") {
      s.classList.remove("ce-selected");
      var c = s.cloneNode(true); s.classList.add("ce-selected");
      c.classList.remove("ce-selected", "ce-hover"); s.after(c); enhance(); select(c);
    }
    else if (a === "del") { s.remove(); select(null); commit(); toast("Removed. Use Undo to bring it back."); return; }
    else if (a === "link") { linkDialog(s); return; }
    else if (a === "img") { imageDialog(s); return; }
    commit(); position();
  }

  function linkDialog(s) {
    var a = s.matches("a") ? s : s.querySelector("a"); if (!a) return;
    modal("Edit link",
      "<label>Link address<input name='h' value='" + esc(a.getAttribute("href") || "") + "' placeholder='https://… or Pages/contact.html'></label>" +
      "<label class='ce-check'><input type='checkbox' name='n'" + (a.target === "_blank" ? " checked" : "") + "> Open in a new tab</label>",
      [{ label: "Cancel" }, { label: "Apply", primary: true, fn: function (api) {
        var b = api.el, h = val(b, "h").trim();
        if (/^\s*javascript:/i.test(h)) { toast("That kind of link is not allowed."); return false; }
        a.setAttribute("href", h || "#");
        if (b.querySelector("[name=n]").checked) { a.target = "_blank"; a.rel = "noopener noreferrer"; } else { a.removeAttribute("target"); a.removeAttribute("rel"); }
        commit();
      } }]);
  }

  function imageDialog(existing) {
    modal(existing ? "Change image" : "Add image",
      "<label>Image address<input name='u' value='" + esc(existing ? existing.getAttribute("src").slice(0, 200) : "") + "' placeholder='https://…'></label>" +
      "<label>or choose a file (up to 1 MB)<input name='f' type='file' accept='image/*'></label>" +
      "<label>Description for screen readers<input name='a' value='" + esc(existing ? existing.getAttribute("alt") || "" : "") + "'></label>",
      [{ label: "Cancel" }, { label: existing ? "Apply" : "Add image", primary: true, keep: true, fn: function (api) {
        var b = api.el, f = b.querySelector("[name=f]").files[0], url = val(b, "u").trim(), alt = val(b, "a").trim();
        function done(src) {
          if (!src) { toast("Add an image address or choose a file."); return; }
          if (/^\s*javascript:/i.test(src)) { toast("That address is not allowed."); return; }
          if (existing) { existing.src = src; existing.alt = alt; commit(); position(); }
          else { var im = fromHTML("<img class='ce-img' alt=''>"); im.src = src; im.alt = alt; insertGeneric(im); }
          api.close();
        }
        if (f) {
          if (f.size > 1048576) { toast("That file is over 1 MB. Use a smaller file or an image address."); return false; }
          var rd = new FileReader(); rd.onload = function () { done(rd.result); }; rd.readAsDataURL(f);
        } else done(url);
        return false;
      } }]);
  }

  /* ---------- adding things ---------- */
  var LIB = [
    { name: "Section", hint: "Heading and text", html: "<section class='ce-section'><h2>New section</h2><p>Write something here.</p></section>" },
    { name: "Heading", hint: "A title line", html: "<h2 class='ce-heading'>New heading</h2>" },
    { name: "Paragraph", hint: "A block of text", html: "<p>New paragraph. Click to edit.</p>" },
    { name: "Button", hint: "A link button", html: "<div class='actions'><a class='btn btn-primary' href='#'>Button text</a></div>" },
    { name: "Image", hint: "From address or file", image: true },
    { name: "Divider", hint: "Dashed line", html: "<hr class='ce-divider'>" },
    { name: "Spacer", hint: "Empty space", html: "<div class='ce-spacer' aria-hidden='true'></div>" },
    { name: "Project card", hint: "Into a project list", target: ".project-list", html: "<li class='project'><div class='row'><a class='row-title' href='#'>Project name</a><span class='leader'></span><span class='row-meta'>2026</span></div><p class='project-desc'>Short description of the project.</p><div class='project-meta'><ul class='tags'><li>Tag</li></ul></div></li>" },
    { name: "Education / experience entry", hint: "Into a timeline", target: ".timeline", html: "<li><h3 class='entry-title'>Title</h3><p class='entry-sub'>Place</p><p class='entry-detail'>Details</p></li>" },
    { name: "Info row", hint: "Label ... value", target: ".details,.work-list,.lang-list", html: "<li class='row'><span class='label'>Label</span><span class='leader'></span><span class='row-meta'>Value</span></li>" },
    { name: "Tag", hint: "Into a tag list", target: ".tags", html: "<li>Tag</li>" }
  ];
  function flowOK(p) {
    return !!p && (p.tagName === "MAIN" || p.tagName === "SECTION" ||
      (p.tagName === "DIV" && !p.matches(".actions,.row,.project-meta,.field,.contact-grid")));
  }
  function finishInsert(n) {
    enhance(); select(n); commit();
    try { n.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  }
  function insertGeneric(n) {
    var m = activeMain(), ref = selected;
    while (ref && ref !== m && !flowOK(ref.parentElement)) ref = ref.parentElement;
    if (ref && ref !== m) ref.after(n);
    else { var foot = m.querySelector(":scope > .site-footer"); if (foot) m.insertBefore(n, foot); else m.appendChild(n); }
    finishInsert(n);
  }
  function insertItem(def) {
    var m = activeMain(), cont = selected && selected.closest(def.target);
    if (!cont || !m.contains(cont)) cont = m.querySelector(def.target);
    if (!cont) { toast("This page has no place for a " + def.name.toLowerCase() + ". Try a Section instead."); return; }
    var n = fromHTML(def.html), ref = null;
    if (selected && cont.contains(selected) && selected !== cont) { ref = selected; while (ref.parentElement !== cont) ref = ref.parentElement; }
    if (ref) ref.after(n); else cont.appendChild(n);
    finishInsert(n);
  }
  function addDialog() {
    commit();
    var body = "<div class='ce-grid'>" + LIB.map(function (d, i) {
      return "<button type='button' class='ce-card' data-i='" + i + "'><b>" + esc(d.name) + "</b><span>" + esc(d.hint) + "</span></button>";
    }).join("") + "</div>";
    var api = modal(selected ? "Add after the selected block" : "Add to this page", body, [{ label: "Close" }], true);
    api.el.addEventListener("click", function (e) {
      var c = e.target.closest("[data-i]"); if (!c) return;
      var d = LIB[+c.getAttribute("data-i")];
      api.close();
      if (d.image) imageDialog(null); else if (d.target) insertItem(d); else insertGeneric(fromHTML(d.html));
    });
  }

  /* ---------- backup / publish ---------- */
  function exportJSON() {
    var pages = {}, k;
    for (k in base.pages) pages[k] = base.pages[k];
    for (k in local.pages) pages[k] = local.pages[k];
    return JSON.stringify({ version: 1, auth: currentAuth(), pages: pages }, null, 2);
  }
  function backupDialog() {
    commit();
    var api = modal("Backup and publish",
      "<p class='ce-note'><b>Publish by hand:</b> (or just use the Publish button) copy this text, save it as <code>content.json</code> in the same folder as <code>index.html</code>, then deploy. Your login is included, so the same username and password work on any device.</p>" +
      "<p class='ce-note'><b>Restore:</b> paste a backup below and choose Import.</p><textarea name='j' rows='9' spellcheck='false'>" + esc(exportJSON()) + "</textarea><p class='ce-err' role='alert'></p>",
      [{ label: "Close" },
       { label: "Copy", keep: true, fn: function (a) {
          var t = a.el.querySelector("textarea"); t.select();
          try { navigator.clipboard.writeText(t.value).then(function () { toast("Copied."); }, function () { document.execCommand("copy"); toast("Copied."); }); }
          catch (e) { document.execCommand("copy"); toast("Copied."); }
          return false; } },
       { label: "Import", primary: true, keep: true, fn: function (a) {
          var err = a.el.querySelector(".ce-err");
          try {
            var j = JSON.parse(val(a.el, "j"));
            if (!j || typeof j.pages !== "object") throw new Error("shape");
            Object.keys(j.pages).forEach(function (k) { if (typeof j.pages[k] !== "string") throw new Error("shape"); });
            local = { pages: j.pages, auth: j.auth || currentAuth() }; writeLocal();
            mains().forEach(applyTo); enhance(); select(null); resetHistory(); a.close(); toast("Backup imported.");
          } catch (e) { err.textContent = "That is not a valid backup."; }
          return false; } }], true);
    return api;
  }
  var pubPw = "";
  function publishDialog() {
    commit();
    modal("Publish to your live site",
      "<p class='ce-note'>This saves your edits to GitHub as <code>content.json</code>. Netlify then updates the live site, usually within a minute.</p>" +
      "<label>Publish password<input name='pw' type='password' autocomplete='off' value='" + esc(pubPw) + "'></label><p class='ce-err' role='alert'></p>",
      [{ label: "Cancel" }, { label: "Publish", primary: true, keep: true, fn: function (api) {
        var b = api.el, err = b.querySelector(".ce-err"), btn = b.querySelector(".ce-btn.primary"), pw = val(b, "pw");
        if (!pw) { err.textContent = "Enter the publish password."; return false; }
        var content = JSON.parse(exportJSON());
        btn.disabled = true; err.textContent = "Publishing…";
        fetch("/.netlify/functions/publish", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pw, content: content })
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; });
        }).then(function (x) {
          if (x.r.ok && x.j.ok) {
            pubPw = pw;
            base = { pages: content.pages, auth: content.auth || null };
            local.pages = {}; writeLocal();
            api.close(); toast("Published. The live site updates in about a minute.");
          } else if (x.r.status === 404) {
            err.textContent = "Publishing is not set up on this site yet. See PUBLISH-SETUP.md.";
          } else {
            err.textContent = x.j.error || "Publishing failed (" + x.r.status + ").";
          }
        }).catch(function () {
          err.textContent = "Could not reach the publishing service. Check your connection and try again.";
        }).then(function () { btn.disabled = false; });
        return false;
      } }]);
  }
  function resetDialog() {
    modal("Reset this page?", "<p class='ce-note'>This removes your edits to this page and goes back to the published version.</p>",
      [{ label: "Cancel" }, { label: "Reset page", primary: true, fn: function () {
        var m = activeMain(), k = keyOf(m);
        delete local.pages[k]; writeLocal();
        m.innerHTML = base.pages[k] != null ? base.pages[k] : m._orig;
        [].forEach.call(m.querySelectorAll(".reveal"), function (e) { e.classList.add("in"); });
        enhance(); select(null); resetHistory(); toast("Page reset.");
      } }]);
  }

  /* ---------- top bar + modes ---------- */
  function buildBar() {
    bar = el("div", "ce-ui ce-bar");
    bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", "Page editor");
    bar.innerHTML = "<span class='ce-title'>Editing <b></b></span><span class='ce-saved' aria-live='polite'></span>" +
      "<button type='button' class='ce-btn primary' data-bar='add'>+ Add</button>" +
      "<button type='button' class='ce-btn' data-bar='undo'>Undo</button><button type='button' class='ce-btn' data-bar='redo'>Redo</button>" +
      "<button type='button' class='ce-btn pub' data-bar='publish'>Publish</button><button type='button' class='ce-btn' data-bar='data'>Backup</button><button type='button' class='ce-btn' data-bar='reset'>Reset page</button>" +
      "<button type='button' class='ce-btn' data-bar='account'>Login settings</button><button type='button' class='ce-btn' data-bar='logout'>Log out</button>" +
      "<button type='button' class='ce-btn' data-bar='done'>Done</button>";
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-bar]"); if (!b) return;
      var a = b.getAttribute("data-bar");
      if (a === "add") addDialog(); else if (a === "undo") undo(); else if (a === "redo") redo();
      else if (a === "publish") publishDialog(); else if (a === "data") backupDialog(); else if (a === "reset") resetDialog(); else if (a === "account") accountDialog();
      else if (a === "logout") { stopEditing(); ss(SS_LOGIN, null); toast("Logged out."); }
      else if (a === "done") stopEditing();
    });
    document.body.appendChild(bar);
  }
  function refreshBar(msg) {
    if (!bar) return;
    bar.querySelector(".ce-title b").textContent = document.title.split("|")[0].trim();
    if (msg) bar.querySelector(".ce-saved").textContent = msg;
    bar.querySelector("[data-bar=undo]").disabled = hi <= 0;
    bar.querySelector("[data-bar=redo]").disabled = hi >= hist.length - 1;
  }
  function setNavState() {
    var b = document.getElementById("customize");
    if (!b) return;
    b.setAttribute("aria-pressed", String(editing));
    var l = editing ? "Stop customizing" : "Customize this page";
    b.setAttribute("aria-label", l); b.setAttribute("data-label", l);
    var txt = b.querySelector(".edit-label"); if (txt) txt.textContent = editing ? "Done" : "Edit";
    if (editing) {                                  // keep the edit button visible while editing
      var br = document.getElementById("brand"), lg = document.getElementById("logo-toggle");
      if (br) br.classList.add("open"); if (lg) lg.setAttribute("aria-expanded", "true");
    }
  }
  function startEditing() {
    if (editing) return;
    injectStyle(); editing = true; ss(SS_EDIT, "1");
    document.body.classList.add("ce-editing");
    enhance(); buildBar(); buildTools(); resetHistory(); refreshBar("All changes saved"); setNavState();
  }
  function stopEditing() {
    if (!editing) return;
    commit(); editing = false; ss(SS_EDIT, null);
    document.body.classList.remove("ce-editing");
    select(null); unenhance();
    if (bar) bar.remove(); if (tools) tools.remove(); bar = tools = null; setNavState();
  }

  /* ---------- global listeners ---------- */
  document.addEventListener("click", function (e) {
    if (!editing) return;
    var t = e.target; if (!t.closest || t.closest(".ce-ui")) return;
    var m = activeMain();
    if (m.contains(t)) { if (t.closest("a")) e.preventDefault(); select(closestSel(t, m)); }
    else if (!t.closest("#customize")) select(null);
  }, true);
  document.addEventListener("submit", function (e) { if (editing) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener("mouseover", function (e) {
    if (!editing) return;
    var m = activeMain(), s = m.contains(e.target) ? closestSel(e.target, m) : null;
    if (hovered && hovered !== s) hovered.classList.remove("ce-hover");
    hovered = s; if (s && s !== selected) s.classList.add("ce-hover");
  });
  document.addEventListener("input", function (e) { if (editing && activeMain().contains(e.target)) schedule(); });
  document.addEventListener("keydown", function (e) {
    if (!editing) return;
    var t = e.target;
    if (e.key === "Enter" && t.isContentEditable && !e.shiftKey) {
      e.preventDefault();
      if (!t.matches(SINGLE)) document.execCommand("insertLineBreak");
    }
    if (e.key === "Escape" && !document.querySelector(".ce-back")) select(null);
    if (e.key === "Delete" && selected && !t.isContentEditable && !t.closest(".ce-ui")) act("del");
  });
  document.addEventListener("paste", function (e) {
    if (!editing || !e.target.isContentEditable) return;
    e.preventDefault();
    var txt = (e.clipboardData || window.clipboardData).getData("text/plain");
    document.execCommand("insertText", false, txt);
  });
  window.addEventListener("scroll", position, { passive: true });
  window.addEventListener("resize", position);
  window.addEventListener("hashchange", function () {
    if (!editing) return;
    setTimeout(function () { select(null); resetHistory(); }, 0);
  });

  /* ---------- nav button ---------- */
  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState !== "loading") init();
  var started = false;
  function init() {
    if (started) return; started = true;
    var b = document.getElementById("customize");
    if (b) b.addEventListener("click", function () {
      if (editing) stopEditing();
      else if (ss(SS_LOGIN) === "1" && currentAuth()) startEditing();
      else loginDialog();
    });
    setNavState();
    if (ss(SS_LOGIN) === "1" && ss(SS_EDIT) === "1" && currentAuth()) startEditing();
  }

  /* ---------- editor styles (only added once someone opens Customize) ---------- */
  var styled = false;
  function injectStyle() {
    if (styled) return; styled = true;
    var s = document.createElement("style");
    s.textContent =
"body.ce-editing{padding-top:56px}" +
"body.ce-editing .reveal{opacity:1!important;transform:none!important}" +
"body.ce-editing main input,body.ce-editing main textarea,body.ce-editing main button{pointer-events:none}" +
".ce-ui,.ce-ui *{box-sizing:border-box;font-family:'Cantarell',system-ui,sans-serif}" +
".ce-bar{position:fixed;top:0;left:0;right:0;z-index:400;display:flex;align-items:center;gap:8px;padding:8px 12px;background:#1d1d1d;color:#fff;border-bottom:2px solid rgb(255,154,158);overflow-x:auto;white-space:nowrap}" +
".ce-title,.ce-saved{flex:none}.ce-title{font-size:.95rem;margin-right:4px}.ce-title b{font-weight:700}.ce-saved{font-size:.82rem;color:#a0a0a0;margin-right:auto;min-width:7.5em}" +
"@media(max-width:639px){.ce-saved{display:none}.ce-title{margin-right:auto}}" +
".ce-btn{min-height:36px;padding:0 14px;border-radius:10px;border:1px solid #5a5a5a;background:#2c2c2c;color:#fff;font-size:.92rem;cursor:pointer;flex:none}" +
".ce-btn:hover:not(:disabled){border-color:#fff}.ce-btn:disabled{opacity:.4;cursor:default}.ce-btn.primary{background:rgb(255,154,158);border-color:rgb(255,154,158);color:#161616}" +
".ce-tools{position:absolute;z-index:390;display:none;align-items:center;gap:2px;padding:4px;background:#1d1d1d;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.45);max-width:calc(100vw - 16px);flex-wrap:wrap}" +
".ce-tag{color:#a0a0a0;font-size:.78rem;padding:0 8px 0 6px}" +
".ce-t{width:34px;height:34px;border:0;border-radius:8px;background:transparent;color:#fff;font-size:1rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}" +
".ce-t:hover:not(:disabled),.ce-t.on{background:rgb(255,154,158);color:#161616}.ce-t:disabled{opacity:.3;cursor:default}" +
".ce-selected{outline:2px solid rgb(255,154,158)!important;outline-offset:3px}.ce-hover{outline:1px dashed rgba(255,154,158,.8);outline-offset:3px}" +
"[contenteditable]:focus{outline:none}" +
".ce-back{position:fixed;inset:0;z-index:500;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.6)}" +
".ce-modal{width:min(440px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:22px;border-radius:18px;background:#1d1d1d;color:#fff;box-shadow:0 10px 40px rgba(0,0,0,.5)}.ce-modal.wide{width:min(640px,100%)}" +
".ce-modal h2{font-family:'Belleza',sans-serif;font-size:1.4rem;font-weight:400;margin-bottom:14px;color:#fff}" +
".ce-modal label{display:grid;gap:6px;margin-bottom:14px;font-size:.92rem;color:#d0d0d0}" +
".ce-modal input:not([type=checkbox]),.ce-modal textarea{width:100%;padding:11px 12px;border-radius:10px;border:1.5px solid #4a4a4a;background:#2a2a2a;color:#fff;font-size:1rem}" +
".ce-modal textarea{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.82rem;resize:vertical}" +
".ce-modal input:focus,.ce-modal textarea:focus{outline:none;border-color:rgb(255,154,158)}.ce-check{display:flex!important;align-items:center;gap:10px}" +
".ce-note{color:#b8b8b8;font-size:.92rem;line-height:1.55;margin-bottom:12px}.ce-note code{background:#2a2a2a;padding:1px 6px;border-radius:6px;color:#fff}.ce-err{color:rgb(255,154,158);min-height:1.4em;font-size:.92rem}" +
".ce-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:8px}" +
".ce-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}" +
".ce-card{display:grid;gap:2px;text-align:left;padding:12px 14px;border-radius:12px;border:1px solid #4a4a4a;background:#2a2a2a;color:#fff;cursor:pointer;font-size:.95rem}.ce-card span{color:#a0a0a0;font-size:.82rem}.ce-card:hover{border-color:rgb(255,154,158)}" +
".ce-toast{position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:600;max-width:calc(100vw - 24px);padding:10px 16px;border-radius:12px;background:#fff;color:#161616;font-size:.95rem;opacity:0;pointer-events:none;transition:opacity .25s}.ce-toast.on{opacity:1}" +
"#customize[aria-pressed=true]{background-color:rgb(255,154,158)}#customize[aria-pressed=true] img{filter:brightness(0)!important}";
    document.head.appendChild(s);
  }
})();
