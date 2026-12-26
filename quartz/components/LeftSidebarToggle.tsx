import { QuartzComponent, QuartzComponentConstructor } from "./types"

const beforeScript = `
(function () {
  try {
    if (localStorage.getItem("thrr-left-collapsed") === "1") {
      document.documentElement.setAttribute("data-left-collapsed", "true");
    }
    if (localStorage.getItem("thrr-right-collapsed") === "1") {
      document.documentElement.setAttribute("data-right-collapsed", "true");
    }
  } catch (_) {}
})();
`

const afterScript = `
(function () {
  var STORAGE_KEY = "thrr-left-collapsed";
  var RIGHT_STORAGE_KEY = "thrr-right-collapsed";
  var mq = window.matchMedia("(min-width: 801px)");

  var ICON_COLLAPSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line><polyline points="15 9 12 12 15 15"></polyline></svg>';
  var ICON_EXPAND = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line><polyline points="13 9 16 12 13 15"></polyline></svg>';
  var ICON_RIGHT_COLLAPSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line><polyline points="9 9 12 12 9 15"></polyline></svg>';
  var ICON_RIGHT_EXPAND = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line><polyline points="11 9 8 12 11 15"></polyline></svg>';
  var ICON_SEARCH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
  var TRIGRAMS = [
    { name: "乾", lines: [1, 1, 1], color: "#b58900", darkColor: "#e5c07b" },
    { name: "兌", lines: [0, 1, 1], color: "#c28e2b", darkColor: "#e8c56b" },
    { name: "離", lines: [1, 0, 1], color: "#d14b3e", darkColor: "#f07178" },
    { name: "震", lines: [0, 0, 1], color: "#2e8b57", darkColor: "#6cc48c" },
    { name: "巽", lines: [1, 1, 0], color: "#3d9970", darkColor: "#7ed6a7" },
    { name: "坎", lines: [0, 1, 0], color: "#2b6cb0", darkColor: "#63b3ed" },
    { name: "艮", lines: [1, 0, 0], color: "#9c6b30", darkColor: "#d4a373" },
    { name: "坤", lines: [0, 0, 0], color: "#7a6348", darkColor: "#c8b094" },
  ];
  var HINT_SEEN_KEY = "thrr-random-hint-seen";
  var HINT_COOLDOWN_MS = 72 * 60 * 60 * 1000; // 72 小時後重新顯示提示膠囊
  // 第一次載入預設不抽乾卦（index 0）
  var currentTrigramIdx = 1 + Math.floor(Math.random() * (TRIGRAMS.length - 1));
  var sameTrigramStreak = 1;
  var toastTimer = null;
  var pendingToastUntil = 0;

  // 中途劃了一圈的手繪箭頭（指向按鈕）
  var HAND_ARROW_SVG = '<svg class="random-hint-arrow" width="38" height="32" viewBox="0 0 42 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4 C14 4, 24 8, 21 16 C18 22, 11 19, 14 13 C17 8, 27 14, 29 29"></path><path d="M24 24 L29 30 L34 23"></path></svg>';

  function isHintSeen() {
    try {
      var raw = localStorage.getItem(HINT_SEEN_KEY);
      if (!raw) return false;
      var ts = parseInt(raw, 10);
      if (isNaN(ts) || ts < 1000000000000) return false;
      return Date.now() - ts < HINT_COOLDOWN_MS;
    } catch (_) {
      return true;
    }
  }

  function markHintSeen() {
    try {
      localStorage.setItem(HINT_SEEN_KEY, String(Date.now()));
    } catch (_) {}
    var hints = document.querySelectorAll(".random-hint-pill");
    for (var i = 0; i < hints.length; i++) hints[i].remove();
  }

  function buildTrigramSvg(idx) {
    var t = TRIGRAMS[idx] || TRIGRAMS[0];
    var ys = [6, 12, 18];
    var parts = "";
    for (var i = 0; i < 3; i++) {
      if (t.lines[i]) {
        parts += '<line x1="4" y1="' + ys[i] + '" x2="20" y2="' + ys[i] + '"></line>';
      } else {
        parts += '<line x1="4" y1="' + ys[i] + '" x2="10" y2="' + ys[i] + '"></line>';
        parts += '<line x1="14" y1="' + ys[i] + '" x2="20" y2="' + ys[i] + '"></line>';
      }
    }
    return '<svg class="trigram-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" style="--tg-color:' + t.color + ';--tg-dark:' + t.darkColor + ';" aria-hidden="true">' + parts + '</svg>';
  }

  function positionTrigramToast(el) {
    var isLeftCollapsed = document.documentElement.getAttribute("data-left-collapsed") === "true";
    var isMobile = window.matchMedia("(max-width: 800px)").matches;
    var anchor = document.querySelector(!isMobile && isLeftCollapsed ? ".left-rail-random-btn" : ".left-random-btn");
    if (!anchor) return;
    var r = anchor.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (isMobile) {
      // 手機版按鈕位於右上角，膠囊顯示在按鈕正下方靠右，避免超出螢幕頂端
      el.style.left = "auto";
      el.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + "px";
      el.style.top = Math.round(r.bottom + 8) + "px";
      el.style.bottom = "auto";
      return;
    }
    var centerX = Math.max(40, Math.min(window.innerWidth - 40, r.left + r.width / 2));
    var bottomPx = Math.max(12, window.innerHeight - r.top + 8);
    el.style.left = centerX + "px";
    el.style.bottom = bottomPx + "px";
    el.style.top = "auto";
    el.style.right = "auto";
  }

  function showTrigramToast(idx) {
    var t = TRIGRAMS[idx] || TRIGRAMS[0];
    var remaining = pendingToastUntil - Date.now();
    var duration = remaining > 200 ? remaining : 1800;
    var existing = document.querySelector(".trigram-toast");
    if (!existing) {
      existing = document.createElement("div");
      existing.className = "trigram-toast";
      existing.setAttribute("role", "status");
      existing.setAttribute("aria-live", "polite");
      document.body.appendChild(existing);
    }
    existing.style.setProperty("--tg-color", t.color);
    existing.style.setProperty("--tg-dark", t.darkColor);
    existing.innerHTML = buildTrigramSvg(idx) + "<span>" + t.name + "</span>";
    positionTrigramToast(existing);
    existing.classList.remove("is-visible");
    void existing.offsetWidth;
    existing.classList.add("is-visible");

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      var el = document.querySelector(".trigram-toast");
      if (el) el.classList.remove("is-visible");
      pendingToastUntil = 0;
    }, duration);
  }

  function syncTrigramButtons() {
    var t = TRIGRAMS[currentTrigramIdx] || TRIGRAMS[0];
    var svg = buildTrigramSvg(currentTrigramIdx);
    var label = "隨機頁面（" + t.name + "）";
    var btns = document.querySelectorAll(".left-random-btn, .left-rail-random-btn, .mobile-random-btn");
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.style.setProperty("--tg-color", t.color);
      btn.style.setProperty("--tg-dark", t.darkColor);
      if (btn.classList.contains("mobile-random-btn")) {
        btn.innerHTML = svg + "<span>隨機頁面</span>";
      } else {
        btn.innerHTML = svg;
      }
    }
  }

  function pickNextTrigram() {
    var next;
    // 純隨機機率，但連續相同最多 3 次
    if (sameTrigramStreak >= 3) {
      next = Math.floor(Math.random() * (TRIGRAMS.length - 1));
      if (next >= currentTrigramIdx) next += 1;
    } else {
      next = Math.floor(Math.random() * TRIGRAMS.length);
    }
    if (next === currentTrigramIdx) {
      sameTrigramStreak += 1;
    } else {
      sameTrigramStreak = 1;
    }
    currentTrigramIdx = next;
    pendingToastUntil = Date.now() + 2000;
    syncTrigramButtons();
    showTrigramToast(currentTrigramIdx);
  }

  var ICON_THEME = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
  var RANDOM_QUEUE_KEY = "thrr-random-queue";
  var RANDOM_LAST_KEY = "thrr-random-last";
  var randomSlugsPromise = null;

  function shuffleArray(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function pickNextRandomSlug(slugs, currentSlug) {
    function pickPureRandom() {
      var pool = slugs.length > 1
        ? slugs.filter(function (s) { return s !== currentSlug; })
        : slugs;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    try {
      var validSet = {};
      for (var i = 0; i < slugs.length; i++) validSet[slugs[i]] = true;

      var rawQueue = sessionStorage.getItem(RANDOM_QUEUE_KEY);
      var last = sessionStorage.getItem(RANDOM_LAST_KEY) || "";
      var parsed = [];
      if (rawQueue) {
        var json = JSON.parse(rawQueue);
        if (Array.isArray(json)) parsed = json;
      }

      // 每次抽取前，先移除佇列中已不存在於目前頁面清單的頁面
      var queue = [];
      for (var k = 0; k < parsed.length; k++) {
        var item = parsed[k];
        if (typeof item === "string" && validSet[item]) {
          queue.push(item);
        }
      }

      var target = "";
      var refilled = false;
      while (true) {
        if (queue.length === 0) {
          if (refilled) {
            target = pickPureRandom();
            break;
          }
          refilled = true;
          queue = shuffleArray(slugs);
          // 新一輪的第一頁不能和上一輪最後一頁相同
          var avoid = last || currentSlug;
          if (queue.length > 1 && queue[0] === avoid) {
            var swapIdx = 1 + Math.floor(Math.random() * (queue.length - 1));
            var tmp = queue[0];
            queue[0] = queue[swapIdx];
            queue[swapIdx] = tmp;
          }
        }
        var candidate = queue.shift();
        if (candidate && (candidate !== currentSlug || slugs.length === 1)) {
          target = candidate;
          break;
        }
      }

      sessionStorage.setItem(RANDOM_QUEUE_KEY, JSON.stringify(queue));
      sessionStorage.setItem(RANDOM_LAST_KEY, target);
      return target;
    } catch (_) {
      return pickPureRandom();
    }
  }

  function getBasePath() {
    var bp = document.body.getAttribute("data-basepath") || "";
    if (bp && !bp.startsWith("/")) bp = "/" + bp;
    if (bp.endsWith("/")) bp = bp.slice(0, -1);
    return bp;
  }

  function isRandomCandidate(slug) {
    if (!slug) return false;
    var s = String(slug);
    while (s.startsWith("/")) s = s.slice(1);
    if (!s || s === "index" || s === "404" || s === "tags") return false;
    if (s.endsWith("/index")) return false;
    if (s.startsWith("tags/")) return false;
    // 排除 story/xuanwu（龜蛇王國傾滅記）
    if (s === "story/xuanwu" || s.startsWith("story/xuanwu/")) return false;
    return true;
  }

  function loadRandomSlugs() {
    if (!randomSlugsPromise) {
      var url = getBasePath() + "/static/contentIndex.json";
      randomSlugsPromise = fetch(url)
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (data) {
          return Object.keys(data || {}).filter(isRandomCandidate);
        })
        .catch(function () {
          randomSlugsPromise = null;
          return [];
        });
    }
    return randomSlugsPromise;
  }

  function goToRandomPage() {
    markHintSeen();
    pickNextTrigram();
    loadRandomSlugs().then(function (slugs) {
      if (!slugs || slugs.length === 0) return;
      var currentSlug = document.body.getAttribute("data-slug") || "";
      var target = pickNextRandomSlug(slugs, currentSlug);
      if (!target) return;

      // 若手機漢堡選單開著，先收合選單
      var explorer = document.querySelector(".explorer");
      if (explorer && !explorer.classList.contains("collapsed")) {
        var mobileToggle = explorer.querySelector("button.mobile-explorer");
        if (mobileToggle && window.matchMedia("(max-width: 800px)").matches) {
          mobileToggle.click();
        }
      }

      var targetUrl = new URL(getBasePath() + "/" + encodeURI(target), window.location.origin);
      if (typeof window.spaNavigate === "function") {
        window.spaNavigate(targetUrl);
      } else {
        var a = document.createElement("a");
        a.href = targetUrl.href;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    });
  }

  function setCollapsed(collapsed, persist) {
    if (persist === undefined) persist = true;
    if (collapsed) {
      document.documentElement.setAttribute("data-left-collapsed", "true");
    } else {
      document.documentElement.removeAttribute("data-left-collapsed");
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
      } catch (_) {}
    }
    // 通知 Sidenotes 等元件在內文寬度改變後重新計算位置
    window.dispatchEvent(new Event("resize"));
    setTimeout(function () {
      window.dispatchEvent(new Event("resize"));
    }, 220);
  }

  function setRightCollapsed(collapsed) {
    if (collapsed) {
      document.documentElement.setAttribute("data-right-collapsed", "true");
    } else {
      document.documentElement.removeAttribute("data-right-collapsed");
    }
    try {
      localStorage.setItem(RIGHT_STORAGE_KEY, collapsed ? "1" : "0");
    } catch (_) {}
    window.dispatchEvent(new Event("resize"));
  }

  function makeBtn(className, label, svg, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.innerHTML = svg;
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  function mountControls() {
    var sidebar = document.querySelector("aside.left.sidebar");
    if (!sidebar) return;

    // 收合按鈕與隨機頁面按鈕（五點骰子，放在搜尋／深色模式工具列右側）
    var toolbar = sidebar.querySelector(":scope > .flex-component");
    var host = toolbar || sidebar;
    if (toolbar && !toolbar.querySelector(".left-random-btn")) {
      var randomBtn = makeBtn(
        "left-random-btn",
        "隨機頁面（" + TRIGRAMS[currentTrigramIdx].name + "）",
        buildTrigramSvg(currentTrigramIdx),
        goToRandomPage
      );
      var randomWrap = document.createElement("div");
      randomWrap.className = "left-random-slot";
      randomWrap.style.position = "relative";
      randomWrap.style.flex = "0 0 auto";
      randomWrap.style.alignSelf = "center";
      randomWrap.appendChild(randomBtn);
      if (!isHintSeen()) {
        var hint = document.createElement("div");
        hint.className = "random-hint-pill random-hint-desktop";
        hint.setAttribute("role", "button");
        hint.setAttribute("aria-label", "關閉隨機條目提示");
        hint.title = "點一下關閉提示";
        hint.innerHTML = '<span>隨機條目</span>' + HAND_ARROW_SVG;
        hint.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          markHintSeen();
        });
        randomWrap.appendChild(hint);
      }
      toolbar.appendChild(randomWrap);
    }
    if (!sidebar.querySelector(".left-collapse-btn")) {
      var collapseBtn = makeBtn(
        "left-collapse-btn",
        "收合側欄",
        ICON_COLLAPSE,
        function () {
          setCollapsed(true);
        }
      );
      if (toolbar) {
        var wrap = document.createElement("div");
        wrap.className = "left-collapse-slot";
        wrap.style.flex = "0 0 auto";
        wrap.style.alignSelf = "center";
        wrap.appendChild(collapseBtn);
        toolbar.appendChild(wrap);
      } else {
        host.insertBefore(collapseBtn, host.firstChild);
      }
    }

    // 收起後的窄直欄（3rem 寬：展開側欄、搜尋、深色模式切換）
    if (!sidebar.querySelector(":scope > .left-rail")) {
      var rail = document.createElement("div");
      rail.className = "left-rail";
      rail.appendChild(
        makeBtn("left-rail-btn", "展開側欄", ICON_EXPAND, function () {
          setCollapsed(false);
        })
      );
      rail.appendChild(
        makeBtn("left-rail-btn", "搜尋", ICON_SEARCH, function () {
          var searchBtn = sidebar.querySelector(".search .search-button");
          if (searchBtn) searchBtn.click();
        })
      );
      rail.appendChild(
        makeBtn(
          "left-rail-btn left-rail-random-btn",
          "隨機頁面（" + TRIGRAMS[currentTrigramIdx].name + "）",
          buildTrigramSvg(currentTrigramIdx),
          goToRandomPage
        )
      );
      rail.appendChild(
        makeBtn("left-rail-btn left-rail-darkmode-btn", "切換深色模式", ICON_THEME, function () {
          var darkBtn = sidebar.querySelector("button.darkmode");
          if (darkBtn) darkBtn.click();
        })
      );
      var petBtn = document.createElement("button");
      petBtn.type = "button";
      petBtn.className = "left-rail-btn left-rail-pet-btn";
      petBtn.setAttribute("aria-label", "叫出桌寵");
      petBtn.setAttribute("aria-pressed", "false");
      petBtn.title = "叫出桌寵";
      petBtn.innerHTML = '<span class="sz" aria-hidden="true">墨</span>';
      rail.appendChild(petBtn);
      sidebar.insertBefore(rail, sidebar.firstChild);
    }

    // 右上／左欄共用 .left-random-btn（手機版亦與搜尋並列於右上角，不再重複放入漢堡選單）
    syncTrigramButtons();
    if (pendingToastUntil > Date.now()) {
      showTrigramToast(currentTrigramIdx);
    }

    // 右側註解欄獨立收合／展開按鈕（僅在有註腳的電腦版頁面由 CSS 顯示）
    var rightSidebar = document.querySelector("aside.right.sidebar");
    if (rightSidebar && !rightSidebar.querySelector(".right-collapse-btn")) {
      var rightCollapseBtn = makeBtn(
        "right-collapse-btn",
        "收合註解欄",
        ICON_RIGHT_COLLAPSE,
        function () {
          setRightCollapsed(true);
        }
      );
      rightSidebar.insertBefore(rightCollapseBtn, rightSidebar.firstChild);
    }

    if (!document.querySelector(".right-expand-btn")) {
      var rightExpandBtn = makeBtn(
        "right-expand-btn",
        "展開註解欄",
        ICON_RIGHT_EXPAND,
        function () {
          setRightCollapsed(false);
        }
      );
      document.body.appendChild(rightExpandBtn);
    }
  }

  document.addEventListener("thrr:pet-collapse-left", function () {
    setCollapsed(true, false);
  });
  document.addEventListener("thrr:pet-roll", function () {
    pickNextTrigram();
  });
  document.addEventListener("nav", mountControls);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountControls);
  } else {
    mountControls();
  }
  mq.addEventListener("change", mountControls);
})();
`

const LeftSidebarToggle: QuartzComponent = () => null
LeftSidebarToggle.displayName = "LeftSidebarToggle"
LeftSidebarToggle.beforeDOMLoaded = beforeScript
LeftSidebarToggle.afterDOMLoaded = afterScript

export default (() => LeftSidebarToggle) satisfies QuartzComponentConstructor
