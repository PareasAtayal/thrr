import { QuartzComponent, QuartzComponentConstructor } from "./types"

const petScript = `
(function () {
  if (window.__thrrPetInit) return;
  window.__thrrPetInit = true;

  /* ---- 可調的設定 ---- */
  var IDLE = 60e3;                         // 閒置多久自動出現（60 秒為測試用，之後會拉長）
  var QUIET_AFTER_TOUCH = 24 * 60 * 60 * 1000; // 操作桌寵後多久內不自動出現（24 小時）
  var MIN = 800;                           // 視窗寬度 <= 此值時不啟用桌寵
  var SHOO_AUTO = [2, 60e3];               // 自己跑出來的：60 秒內點兩下就回家
  var SHOO_CALLED = [4, 120e3];            // 用按鈕叫出來的：120 秒內點四下才回家
  var CALM_SWIM = 10e3;                    // 讀者操作後，幾秒內只在原地漂
  var CALM_PRANK = 20e3;                   // 幾秒內不吃字、不按任何按鈕（這之前可以游泳）
  var THEME_BACK = [4e3, 10e3];            // 按了深淺色：4 秒後回去切回來，最晚 10 秒一定恢復
  var THEME_GAP = 30e3;                    // 恢復後，至少隔多久才能再按深淺色
  var CHARS = 4;                           // 身體高度＝幾個內文字

  var TOUCHED_KEY = "thrr-pet-touched-at";
  var DARK_STORAGE_KEY = "theme";          // @quartz-community/darkmode 實際使用的 localStorage key
  var EVENT_ROLL = "thrr:pet-roll";
  var EVENT_COLLAPSE_LEFT = "thrr:pet-collapse-left";
  var PET_BTN_SELECTOR = ".left-rail-pet-btn";
  var NO_HOVER_MQ = window.matchMedia("(hover: none)");

  /* 按按鈕白名單（設定陣列）：只針對看得到的按鈕 */
  var BUTTON_WHITELIST = [
    { kind: "foldbox", selector: '.callout[data-callout="foldbox"].is-collapsible > .callout-title' },
    { kind: "theme", selector: "button.darkmode, .left-rail-darkmode-btn" },
    { kind: "roll", selector: ".left-random-btn, .left-rail-random-btn" },
  ];

  /* 吃字排除的選擇器 */
  var EAT_EXCLUDE = "a, .callout, .sz, code, pre, .footnote-ref, .footnotes, .sidenotes-layer, .sidenotes-sheet, [data-sidenotes-layer], .toc, #comments, .waline-comments, #waline, .popover, .popover-inner, [hidden]";

  /* ---- 骨架設定（與動作程式分離，方便之後加其他動物） ---- */
  var SPECIES = {
    cuttlefish: {
      // [x, 上端, 下端, 是不是觸腕]：外側兩條是觸腕，全長為原字的三倍
      arms: [
        [279, 780, 1308, 1],
        [435, 775, 960, 0],
        [602, 772, 962, 0],
        [798, 768, 1386, 1],
      ],
      bar: 865,
      center: [545, 500],
      mouthLocal: [518, 865 + 95], // 嘴在腕足根部中間、橫線下方
      strokeRatio: 0.036,
      haloExtra: 5,
      buildPath: function (p, xf, P, L) {
        var t = p.t;
        var st = p.stretch;
        var h = p.sq * 46 - p.gulp * 20;
        var wob = 1;
        var BAR = this.bar;
        var d =
          L([547, 27 + h], [272, 324 + h], [810, 324 + h]) + "Z" +
          L([268, 422], [823, 422], [823, 686], [268, 686]) + "Z" +
          L([268, 422], [823, 686]) +
          L([823, 422], [268, 686]);
        var by = function (x) {
          return BAR + wob * Math.sin(x / 130 - t * 4) * (9 + st * 20);
        };
        var bar = [];
        for (var x = 162; x <= 938; x += 48.5) bar.push([x, by(x)]);
        d += L.apply(null, bar);

        this.arms.forEach(function (arm, i) {
          var ax = arm[0];
          var top = arm[1];
          var bot = arm[2];
          var isLong = arm[3];
          var y0 = by(ax);
          var len = (bot - BAR) * (1 + st * (isLong ? 0.25 : 1.7));
          var N = isLong ? 14 : 6;
          var pts = [[ax, top + y0 - BAR]];
          for (var k = 0; k <= N; k++) {
            pts.push([
              ax + wob * Math.sin(t * (isLong ? 2.2 + st * 3 : 3 + st * 3) - k * (isLong ? 0.38 : 0.6) + i * 0.9) * k * (isLong ? 3 + st * 3 : 2 + st * 7),
              y0 + (len * k) / N,
            ]);
          }
          if (p.arms.indexOf(i) !== -1 && p.ext > 0 && p.aim) {
            var s = xf(ax, y0);
            var r = xf.apply(null, pts[pts.length - 1]);
            var q = p.aim(i);
            var e = p.ext;
            var T = [lerp(r[0], q[0], e), lerp(r[1], q[1], e)];
            var D = Math.hypot(T[0] - s[0], T[1] - s[1]);
            var w = Math.sin(t * 7) * D * 0.12 * (1 - e * 0.6) * (p.arms.length > 1 ? 0.3 : 1) + (p.arms.length > 1 ? (i === 1 ? 1 : -1) * D * 0.2 : 0);
            var nx = -(T[1] - s[1]) / (D || 1);
            var ny = (T[0] - s[0]) / (D || 1);
            var dn = [-Math.sin(p.a), Math.cos(p.a)];
            d +=
              L(pts[0], [ax, y0]) +
              "M" + P(s) +
              "C" + P([s[0] + dn[0] * D * 0.4, s[1] + dn[1] * D * 0.4]) +
              "," + P([lerp(s[0], T[0], 0.7) + nx * w, lerp(s[1], T[1], 0.7) + ny * w]) +
              "," + P(T);
          } else {
            d += L.apply(null, pts);
          }
        });
        return d;
      },
    },
  };
  var activeSpecies = SPECIES.cuttlefish;

  /* ---- 工具函式 ---- */
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var pick = function (a) { return a[(Math.random() * a.length) | 0]; };
  var ease = function (t) { return t < 0.5 ? 2 * t * t : 1 - 2 * Math.pow(1 - t, 2); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var STOP = {};

  function isEnabledViewport() {
    return window.innerWidth > MIN && !NO_HOVER_MQ.matches;
  }

  function isTouchedRecently() {
    try {
      var raw = localStorage.getItem(TOUCHED_KEY);
      if (!raw) return false;
      var ts = parseInt(raw, 10);
      if (isNaN(ts) || ts < 1000000000000) return false;
      return Date.now() - ts < QUIET_AFTER_TOUCH;
    } catch (_) {
      return false;
    }
  }

  function markTouched() {
    try {
      localStorage.setItem(TOUCHED_KEY, String(Date.now()));
    } catch (_) {}
  }

  function isReaderBusy() {
    var ae = document.activeElement;
    if (ae) {
      var tag = ae.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ae.isContentEditable) {
        return true;
      }
    }
    if (document.querySelector(".search-container.active")) return true;
    var lb = document.querySelector(".img-lightbox");
    if (lb && !lb.hidden) return true;
    return false;
  }

  /* ---- 掛載在 <html> 底下，不受 Quartz SPA micromorph(document.body) 影響 ---- */
  var svgEl = null;
  var inkEl = null;
  var haloEl = null;
  var bodyEl = null;
  var bitsRoot = null;

  function ensurePetDOM() {
    if (!svgEl || !document.documentElement.contains(svgEl)) {
      var existingSvg = document.getElementById("pet");
      if (existingSvg) existingSvg.remove();
      svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svgEl.setAttribute("id", "pet");
      svgEl.setAttribute("aria-hidden", "true");
      svgEl.style.display = "none";

      inkEl = document.createElementNS("http://www.w3.org/2000/svg", "g");
      inkEl.setAttribute("id", "pet-ink");
      inkEl.setAttribute("fill", "currentColor");

      haloEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
      haloEl.setAttribute("id", "pet-halo");
      haloEl.setAttribute("stroke", "var(--light)");

      bodyEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
      bodyEl.setAttribute("id", "pet-body");
      bodyEl.setAttribute("stroke", "currentColor");

      svgEl.appendChild(inkEl);
      svgEl.appendChild(haloEl);
      svgEl.appendChild(bodyEl);
      document.documentElement.appendChild(svgEl);
    }
    if (!bitsRoot || !document.documentElement.contains(bitsRoot)) {
      var existingBits = document.getElementById("pet-bits");
      if (existingBits) existingBits.remove();
      bitsRoot = document.createElement("div");
      bitsRoot.id = "pet-bits";
      bitsRoot.setAttribute("aria-hidden", "true");
      document.documentElement.appendChild(bitsRoot);
    }
  }

  /* ---- 尺寸與狀態 ---- */
  var S = 64;
  function measure() {
    var p = document.querySelector("article p");
    var fs = p ? parseFloat(getComputedStyle(p).fontSize) : 16;
    if (!fs || isNaN(fs)) fs = 16;
    S = CHARS * fs;
  }
  measure();
  var size = function () { return S; };

  var pet = {
    x: window.innerWidth * 0.72,
    y: window.innerHeight * 0.3,
    vx: 0,
    vy: 0,
    a: 0,
    sq: 0,
    gulp: 0,
    stretch: 0,
    t: 0,
    arms: [],
    ext: 0,
    aim: null,
    face: null,
  };

  /* ---- 時間軸：所有動作都是可中斷的 anim ---- */
  var gen = 0;
  var busy = false;
  var next = 0;
  var anims = [];
  var on = false;
  var leaving = false;
  var shrink = 1;
  var rafId = 0;
  var lastFrame = 0;

  function anim(ms, fn, free) {
    return new Promise(function (res, rej) {
      anims.push({ g: free ? 0 : gen, t: 0, ms: ms, fn: fn, res: res, rej: rej });
    });
  }

  function xf(x, y) {
    var s = (size() / 1000) * shrink;
    var g = 1 + pet.gulp * 0.16;
    var C = activeSpecies.center;
    var lx = (x - C[0]) * s * (1 - 0.2 * pet.sq) * g;
    var ly = (y - C[1]) * s * (1 + 0.14 * pet.sq) * (2 - g);
    var c = Math.cos(pet.a);
    var n = Math.sin(pet.a);
    return [pet.x + lx * c - ly * n, pet.y + lx * n + ly * c];
  }

  function mouth() {
    return xf(activeSpecies.mouthLocal[0], activeSpecies.mouthLocal[1]);
  }

  function draw() {
    if (!bodyEl || !haloEl) return;
    var P = function (pt) { return pt[0].toFixed(1) + " " + pt[1].toFixed(1); };
    var L = function () {
      var arr = [];
      for (var i = 0; i < arguments.length; i++) arr.push(P(xf(arguments[i][0], arguments[i][1])));
      return "M" + arr.join("L");
    };
    var d = activeSpecies.buildPath(pet, xf, P, L);
    var w = size() * activeSpecies.strokeRatio * shrink;
    bodyEl.setAttribute("d", d);
    bodyEl.setAttribute("stroke-width", w);
    haloEl.setAttribute("d", d);
    haloEl.setAttribute("stroke-width", w + activeSpecies.haloExtra);
  }

  function frame(now) {
    rafId = 0;
    var dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
    lastFrame = now;
    pet.t += dt;

    var run = anims;
    anims = [];
    for (var i = 0; i < run.length; i++) {
      var a = run[i];
      if (a.g && a.g !== gen) {
        a.rej(STOP);
        continue;
      }
      a.t += dt * 1000;
      var p = Math.min(1, a.t / a.ms);
      if (a.fn(p, dt) === true || p === 1) a.res();
      else anims.push(a);
    }

    var f = Math.exp(-1.9 * dt);
    var v = Math.hypot(pet.vx, pet.vy);
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;
    pet.vx *= f;
    pet.vy *= f;
    pet.sq *= Math.exp(-4 * dt);
    pet.stretch = lerp(pet.stretch, clamp(v / 170, 0, 1), 1 - Math.exp(-6 * dt));

    // face：伸手時把嘴（字的下端）轉向目標，手就不必反折
    var targetA = pet.face ? pet.face() : v > 38 ? Math.atan2(pet.vx, -pet.vy) : 0;
    var da = targetA - pet.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    pet.a += da * (1 - Math.exp(-(pet.face || v > 38 ? 7 : 3) * dt));
    if (!busy) pet.y += Math.sin(pet.t * 1.6) * 6 * dt;

    if (!on) {
      lastFrame = 0;
      return;
    }

    draw();

    if (!busy && now > next && !themeRec && quiet(CALM_SWIM) && !isReaderBusy()) {
      act(quiet(CALM_PRANK) ? pick([swim, swim, eat, eat, press]) : swim);
    }
    if (themeRec && !leaving) {
      var age = now - themeRec.at;
      if (age > THEME_BACK[1]) themeBack();
      else if (age > THEME_BACK[0] && !themeRec.going) {
        themeRec.going = true;
        act(undoTheme);
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  /* ---- 行為 ---- */
  function room() {
    var m = size() * 0.7;
    return { l: m, r: window.innerWidth - m, t: m, b: window.innerHeight - size() * 0.95 };
  }

  function swimTo(x, y, free) {
    var r = room();
    if (!free) {
      x = clamp(x, r.l, r.r);
      y = clamp(y, r.t, Math.max(r.t, r.b));
    }
    var cd = 0;
    return anim(7000, function (p, dt) {
      var dx = x - pet.x;
      var dy = y - pet.y;
      var d = Math.hypot(dx, dy);
      if (d < 16) return true;
      if ((cd -= dt) <= 0) {
        cd = 0.72;
        var v = clamp(d * 1.75, 60, 520);
        pet.vx = (dx / d) * v;
        pet.vy = (dy / d) * v;
        pet.sq = clamp(d / 120, 0.25, 1);
      }
    });
  }

  function reach(arms, aim, ms) {
    pet.arms = arms;
    pet.aim = aim;
    return anim(ms, function (p) { pet.ext = ease(p); });
  }

  function turn(at) {
    pet.face = function () {
      var q = at();
      return Math.atan2(pet.x - q[0], q[1] - pet.y);
    };
    return anim(1200, function () {
      return Math.abs(Math.sin((pet.face() - pet.a) / 2)) < 0.03 && Math.hypot(pet.vx, pet.vy) < 25;
    });
  }

  function back(ms) {
    return anim(ms, function (p) { pet.ext = Math.min(pet.ext, 1 - ease(p)); });
  }

  async function swim() {
    var r = room();
    for (var i = 0; i < 2 && (!i || quiet(CALM_SWIM)); i++) {
      await swimTo(rnd(r.l, r.r), rnd(r.t, r.b));
    }
  }

  /* ---- 吃字：只用 CSS Custom Highlight 把字變透明，完全不改文章 DOM ---- */
  var canEat = !!(window.CSS && CSS.highlights && window.Highlight);
  var eaten = canEat ? new Highlight() : null;
  var belly = [];
  if (canEat) CSS.highlights.set("eaten", eaten);

  function seen(r) {
    return r.width > 0 && r.height > 0 && r.top > 8 && r.bottom < window.innerHeight - 8;
  }

  function isEatAllowedNode(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || !el.closest("article")) return false;
    if (el.closest(EAT_EXCLUDE)) return false;
    return true;
  }

  function findWord() {
    var out = [];
    var paras = document.querySelectorAll("article p:not([hidden])");
    var hanRe = new RegExp("\\\\p{Script=Han}{3,}", "gu");
    for (var pi = 0; pi < paras.length; pi++) {
      var p = paras[pi];
      if (!isEatAllowedNode(p)) continue;
      if (!seen(p.getBoundingClientRect())) continue;
      var w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      var n;
      while ((n = w.nextNode())) {
        if (!isEatAllowedNode(n)) continue;
        hanRe.lastIndex = 0;
        var m;
        while ((m = hanRe.exec(n.data)) !== null) {
          for (var i = 0; i + 3 <= m[0].length; i++) {
            out.push([n, m.index + i]);
          }
        }
      }
    }
    while (out.length) {
      var pickIdx = (Math.random() * out.length) | 0;
      var pair = out.splice(pickIdx, 1)[0];
      var tn = pair[0];
      var ti = pair[1];
      var rs = [0, 1, 2].map(function (k) {
        var r = document.createRange();
        r.setStart(tn, ti + k);
        r.setEnd(tn, ti + k + 1);
        return r;
      });
      var b = rs.map(function (r) { return r.getBoundingClientRect(); });
      var overlap = belly.some(function (e) {
        return e.r.startContainer === tn && Math.abs(e.r.startOffset - ti) < 3;
      });
      if (b[0].top === b[2].top && b.every(seen) && !overlap) return rs;
    }
    return null;
  }

  function mid(r) {
    var b = r.getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  }

  function bit(r) {
    ensurePetDOM();
    var e = document.createElement("span");
    var host = r.startContainer.parentElement || document.body;
    var c = getComputedStyle(host);
    e.className = "bit";
    e.setAttribute("aria-hidden", "true");
    e.textContent = r.toString();
    e.style.font = c.font;
    e.style.lineHeight = "1";
    e.style.color = c.color;
    bitsRoot.appendChild(e);
    return e;
  }

  function put(e, pt, s) {
    if (s === undefined) s = 1;
    e.style.transform = "translate(" + pt[0] + "px," + pt[1] + "px) translate(-50%,-50%) scale(" + s + ")";
  }

  var held = null;
  function drop() {
    if (held) {
      held.remove();
      held = null;
    }
    pet.ext = 0;
    pet.arms = [];
    pet.gulp = 0;
    pet.face = null;
  }

  function clearEaten() {
    if (eaten) {
      for (var i = 0; i < belly.length; i++) {
        try { eaten.delete(belly[i].r); } catch (_) {}
      }
      try { eaten.clear(); } catch (_) {}
    }
    belly.length = 0;
    if (bitsRoot) bitsRoot.replaceChildren();
  }

  async function eat() {
    if (!canEat) return swim();
    var w = findWord();
    if (!w) return swim();

    var m = mid(w[1]);
    var s = size();
    var up = m[1] - s * 1.05 > room().t;
    await swimTo(
      m[0] + (m[0] > window.innerWidth / 2 ? -1 : 1) * s * (up ? 0.35 : 1.05),
      up ? m[1] - s * 1.05 : m[1]
    );
    for (var wi = 0; wi < w.length; wi++) {
      var r = w[wi];
      if (!quiet(CALM_PRANK) || isReaderBusy() || !seen(r.getBoundingClientRect())) break;
      var half = r.getBoundingClientRect().width * 0.6;
      var side = function (i) { return i === 1 ? -1 : 1; };
      var grip = function (q, i, h) {
        return [q[0] + side(i) * h * Math.cos(pet.a), q[1] + side(i) * h * Math.sin(pet.a)];
      };
      await turn(function () { return mid(r); });
      await reach([1, 2], function (i) { return grip(mid(r), i, half); }, 460);
      (function () {
        var fixedA = pet.a;
        pet.face = function () { return fixedA; };
      })();
      held = bit(r);
      eaten.add(r);
      belly.push({ r: r });
      await anim(480, function (p) {
        var e = ease(p);
        var q = mid(r);
        var mo = mouth();
        pet.ext = 1;
        var at = [lerp(q[0], mo[0], e), lerp(q[1], mo[1], e)];
        pet.aim = function (i) { return grip(at, i, half * (1 - e * 0.75)); };
        put(held, at, 1 - e * 0.75);
      });
      if (held) {
        held.remove();
        held = null;
      }
      await anim(280, function (p) {
        pet.gulp = Math.sin(p * Math.PI);
        pet.ext = 1 - ease(p);
      });
      pet.gulp = 0;
      pet.arms = [];
    }
    pet.face = null;
  }

  function spit() {
    var items = belly.splice(0);
    items.forEach(function (b) {
      try {
        if (!b.r.startContainer.isConnected) {
          if (eaten) eaten.delete(b.r);
          return;
        }
      } catch (_) {
        if (eaten) eaten.delete(b.r);
        return;
      }
      var e = bit(b.r);
      var m = mouth();
      put(e, m, 0.3);
      anim(rnd(600, 1000), function (p) {
        var q = mid(b.r);
        var k = ease(p);
        put(e, [lerp(m[0], q[0], k), lerp(m[1], q[1], k) - Math.sin(p * Math.PI) * 60], 0.3 + 0.7 * k);
      }, true).then(function () {
        if (eaten) eaten.delete(b.r);
        e.remove();
      });
    });
  }

  /* ---- 按按鈕（白名單） ---- */
  async function tap(b, real, then, force) {
    var at = function () {
      var r = b.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height * 0.5];
    };
    var m = at();
    var s = size();
    var up = m[1] - s * 1.1 > room().t;
    await swimTo(
      m[0] + (m[0] > window.innerWidth / 2 ? -1 : 1) * s * (up ? 0.6 : 1.3),
      up ? m[1] - s * 1.1 : m[1] + s * 0.6
    );
    await turn(at);
    if (!force && (!quiet(CALM_PRANK) || isReaderBusy())) return;
    if (!b.isConnected || !seen(b.getBoundingClientRect())) return;
    var i = at()[0] < pet.x ? 0 : 3;
    await reach([i], at, 450);
    for (var k = 0; k < (real ? 1 : 3); k++) {
      b.classList.remove("poked");
      void b.offsetWidth;
      b.classList.add("poked");
      await anim(200, function (p) { pet.ext = 1 - 0.14 * Math.sin(p * Math.PI); });
    }
    var tip = at();
    pet.aim = function () { return tip; };
    pet.face = null;
    if (real) {
      if (then) then();
      else b.click();
    }
    await back(380);
    pet.arms = [];
  }

  function findWhitelistTargets() {
    var targets = [];
    for (var wi = 0; wi < BUTTON_WHITELIST.length; wi++) {
      var entry = BUTTON_WHITELIST[wi];
      if (entry.kind === "theme" && performance.now() - themeDone <= THEME_GAP) continue;
      var nodes = document.querySelectorAll(entry.selector);
      for (var ni = 0; ni < nodes.length; ni++) {
        var el = nodes[ni];
        if (!seen(el.getBoundingClientRect())) continue;
        targets.push({ el: el, kind: entry.kind });
      }
    }
    return targets;
  }

  async function press() {
    var candidates = findWhitelistTargets();
    if (!candidates.length) return swim();
    var target = pick(candidates);
    if (target.kind === "roll") {
      await tap(target.el, true, function () {
        document.dispatchEvent(new CustomEvent(EVENT_ROLL));
      });
    } else if (target.kind === "theme") {
      await tap(target.el, true, prankTheme);
    } else {
      await tap(target.el, true, null);
    }
  }

  /* ---- 深淺色：記住按下前的值，10 秒內一定恢復，且不污染 localStorage ---- */
  var themeRec = null;
  var themeDone = -1e9;

  function isDark() {
    var t = document.documentElement.getAttribute("saved-theme");
    return t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function readDarkStorage() {
    try {
      return localStorage.getItem(DARK_STORAGE_KEY);
    } catch (_) {
      return null;
    }
  }

  function restoreDarkStorage(raw) {
    try {
      if (raw === null || raw === undefined) {
        localStorage.removeItem(DARK_STORAGE_KEY);
      } else {
        localStorage.setItem(DARK_STORAGE_KEY, raw);
      }
    } catch (_) {}
  }

  function clickDarkmodeAndPreserveStorage(rawStorage) {
    var btn = document.querySelector("button.darkmode");
    if (btn) {
      btn.click();
    } else {
      var nextTheme = isDark() ? "light" : "dark";
      document.documentElement.setAttribute("saved-theme", nextTheme);
      document.body.classList.remove("theme-dark", "theme-light");
      document.body.classList.add("theme-" + nextTheme);
      document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: nextTheme } }));
    }
    // 按下後立刻把 localStorage 的 theme 還原成原值，避免中途重新整理／關分頁留下錯的設定
    restoreDarkStorage(rawStorage);
  }

  function prankTheme() {
    var raw = readDarkStorage();
    themeRec = { dark: isDark(), rawStorage: raw, at: performance.now(), going: false };
    clickDarkmodeAndPreserveStorage(raw);
  }

  function themeBack() {
    if (!themeRec) return;
    var rec = themeRec;
    themeRec = null;
    themeDone = performance.now();
    if (isDark() !== rec.dark) {
      clickDarkmodeAndPreserveStorage(rec.rawStorage);
    }
  }

  async function undoTheme() {
    if (!themeRec) return;
    if (isDark() === themeRec.dark) {
      themeRec = null;
      themeDone = performance.now();
      return;
    }
    var visibleThemeBtn = null;
    var nodes = document.querySelectorAll("button.darkmode, .left-rail-darkmode-btn");
    for (var i = 0; i < nodes.length; i++) {
      if (seen(nodes[i].getBoundingClientRect())) {
        visibleThemeBtn = nodes[i];
        break;
      }
    }
    if (visibleThemeBtn) {
      await tap(visibleThemeBtn, true, themeBack, true);
    } else {
      themeBack();
    }
  }

  /* ---- 噴墨逃走 ---- */
  async function squirt() {
    ensurePetDOM();
    var m = mouth();
    var s = size();
    for (var i = 0; i < 9; i++) {
      (function () {
        var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        var a = rnd(0, 6.3);
        var d = rnd(0.1, 0.6) * s;
        var R = rnd(0.08, 0.24) * s;
        inkEl.appendChild(c);
        anim(rnd(1100, 1900), function (p) {
          var k = 1 - Math.pow(1 - p, 3);
          c.setAttribute("cx", m[0] + Math.cos(a) * d * k);
          c.setAttribute("cy", m[1] + Math.sin(a) * d * k);
          c.setAttribute("r", R * (0.3 + k));
          c.setAttribute("opacity", 0.6 * (1 - p));
        }, true).then(function () { c.remove(); });
      })();
    }
    spit();
    var r = room();
    await swimTo(pet.x < window.innerWidth / 2 ? r.r : r.l, rnd(r.t, r.b));
  }

  async function act(fn) {
    if (!on || leaving) return;
    gen++;
    var g = gen;
    drop();
    busy = true;
    try {
      await fn();
    } catch (e) {
      if (e !== STOP) throw e;
    } finally {
      if (g === gen) {
        busy = false;
        next = performance.now() + rnd(2500, 5500);
      }
    }
  }

  /* ---- 左欄狀態與桌寵按鈕 ---- */
  var root = document.documentElement;
  var collapsed = function () { return root.getAttribute("data-left-collapsed") === "true"; };

  function getPetBtn() {
    return document.querySelector(PET_BTN_SELECTOR);
  }

  function spot() {
    var btn = getPetBtn();
    if (!btn) return [-S, window.innerHeight * 0.45];
    var r = btn.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }

  function markButtons(active) {
    var btns = document.querySelectorAll(PET_BTN_SELECTOR);
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
      btns[i].setAttribute("aria-label", active ? "收回桌寵" : "叫出桌寵");
      btns[i].title = active ? "收回桌寵" : "叫出桌寵";
    }
  }

  function bindPetButtons() {
    var btns = document.querySelectorAll(PET_BTN_SELECTOR);
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      if (btn.__thrrPetBound) continue;
      btn.__thrrPetBound = true;
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!isEnabledViewport()) return;
        markTouched();
        if (on) home();
        else out(false);
      });
    }
    markButtons(on);
  }

  /* ---- 出場與退場 ---- */
  function out(auto) {
    if (on || !isEnabledViewport()) return;
    ensurePetDOM();
    measure();
    on = true;
    leaving = false;
    pokes = [];
    shoo = auto ? SHOO_AUTO : SHOO_CALLED;
    markButtons(true);
    svgEl.style.display = "";

    var b = spot();
    if (auto) {
      pet.x = -S;
      pet.y = window.innerHeight * 0.45;
      shrink = 1;
    } else {
      pet.x = b[0];
      pet.y = b[1];
      shrink = 0.3;
    }
    pet.vx = 0;
    pet.vy = 0;
    pet.a = 0;

    act(async function () {
      if (!auto) {
        await Promise.all([
          anim(500, function (p) { shrink = 0.3 + 0.7 * ease(p); }),
          swimTo(b[0] + S * 2, b[1] + S),
        ]);
      } else if (!collapsed()) {
        var collapseBtn = document.querySelector(".left-collapse-btn");
        if (collapseBtn && seen(collapseBtn.getBoundingClientRect()) && quiet(CALM_PRANK) && !isReaderBusy()) {
          await tap(collapseBtn, true, function () {
            document.dispatchEvent(new CustomEvent(EVENT_COLLAPSE_LEFT));
          });
        }
      }
      await swim();
    });

    if (!rafId) rafId = requestAnimationFrame(frame);
  }

  function off() {
    themeBack();
    on = false;
    leaving = false;
    busy = false;
    gen++;
    var pending = anims;
    anims = [];
    for (var i = 0; i < pending.length; i++) pending[i].rej(STOP);
    drop();
    shrink = 1;
    clearEaten();
    if (inkEl) inkEl.replaceChildren();
    if (svgEl) svgEl.style.display = "none";
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrame = 0;
    markButtons(false);
  }

  async function home() {
    if (!on || leaving) return;
    gen++;
    drop();
    busy = true;
    leaving = true;
    try {
      var btn = getPetBtn();
      if (collapsed() && btn && seen(btn.getBoundingClientRect())) {
        var s0 = spot();
        await swimTo(s0[0], s0[1], true);
        var x = pet.x;
        var y = pet.y;
        var b = spot();
        pet.vx = 0;
        pet.vy = 0;
        await anim(320, function (p) {
          var e = ease(p);
          pet.x = lerp(x, b[0], e);
          pet.y = lerp(y, b[1], e);
          shrink = 1 - 0.75 * e;
        });
      } else {
        await swimTo(-S * 1.3, pet.y, true);
      }
      off();
    } catch (e) {
      if (e !== STOP) throw e;
    }
  }

  /* ---- 讀者最後一次操作：滾動、按鍵、點擊。移動滑鼠、點桌寵、點桌寵按鈕不算 ---- */
  var lastOp = -1e9;
  var quiet = function (ms) { return performance.now() - lastOp > ms; };
  var op = function (e) {
    if (!e.isTrusted) return;
    if (e.type === "pointerdown") {
      if (e.target && e.target.closest && e.target.closest(PET_BTN_SELECTOR)) return;
      if (on && Math.hypot(e.clientX - pet.x, e.clientY - pet.y) < S * 0.6) return;
    }
    lastOp = performance.now();
  };
  ["wheel", "touchmove", "keydown", "pointerdown"].forEach(function (t) {
    window.addEventListener(t, op, { passive: true });
  });

  /* ---- 閒置計時（分頁在背景時不計） ---- */
  var lastActivity = performance.now();
  ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"].forEach(function (t) {
    window.addEventListener(t, function () { lastActivity = performance.now(); }, { passive: true });
  });
  setInterval(function () {
    if (document.hidden) {
      lastActivity = performance.now();
      return;
    }
    if (!on && isEnabledViewport() && !isTouchedRecently() && !isReaderBusy() && performance.now() - lastActivity > IDLE) {
      out(true);
    }
  }, 1000);

  /* ---- 點擊桌寵（桌寵本身 pointer-events: none，連結與按鈕優先） ---- */
  var pokes = [];
  var shoo = SHOO_AUTO;
  document.addEventListener("click", function (e) {
    if (!on || leaving) return;
    if (e.target && e.target.closest && e.target.closest("a, button, input, textarea, select, summary, [role='button'], .callout-title, .img-lightbox, .search-container")) {
      return;
    }
    if (Math.hypot(e.clientX - pet.x, e.clientY - pet.y) > S * 0.6) return;
    markTouched();
    var n = performance.now();
    pokes = pokes.filter(function (t) { return n - t < shoo[1]; });
    pokes.push(n);
    if (pokes.length >= shoo[0]) home();
    else act(squirt);
  });

  /* ---- SPA 換頁處理 ---- */
  document.addEventListener("prenav", function () {
    if (!on) {
      clearEaten();
      return;
    }
    // 換頁前中斷目前動作、清空肚子與吃掉的字（保留 themeRec 與桌寵本身）
    gen++;
    busy = false;
    drop();
    clearEaten();
    next = performance.now() + rnd(1500, 3000);
  });

  function onNav() {
    ensurePetDOM();
    measure();
    bindPetButtons();
    if (on && !isEnabledViewport()) {
      off();
    }
  }
  document.addEventListener("nav", onNav);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onNav);
  } else {
    onNav();
  }

  /* ---- 視窗大小與 hover 狀態變更 ---- */
  function onViewportChange() {
    measure();
    if (!on) return;
    if (!isEnabledViewport()) {
      off();
      return;
    }
    if (leaving) return;
    var r = room();
    pet.x = clamp(pet.x, r.l, r.r);
    pet.y = clamp(pet.y, r.t, Math.max(r.t, r.b));
  }
  window.addEventListener("resize", onViewportChange);
  if (typeof NO_HOVER_MQ.addEventListener === "function") {
    NO_HOVER_MQ.addEventListener("change", onViewportChange);
  }
})();
`

const Pet: QuartzComponent = () => null
Pet.displayName = "Pet"
Pet.afterDOMLoaded = petScript

export default (() => Pet) satisfies QuartzComponentConstructor
