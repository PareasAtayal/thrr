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
  var ICON_DICE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><path d="M16 8h.01"></path><path d="M8 8h.01"></path><path d="M8 16h.01"></path><path d="M16 16h.01"></path><path d="M12 12h.01"></path></svg>';
  var ICON_THEME = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
  var randomSlugsPromise = null;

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
    loadRandomSlugs().then(function (slugs) {
      if (!slugs || slugs.length === 0) return;
      var currentSlug = document.body.getAttribute("data-slug") || "";
      var pool = slugs.length > 1
        ? slugs.filter(function (s) { return s !== currentSlug; })
        : slugs;
      var target = pool[Math.floor(Math.random() * pool.length)];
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

  function setCollapsed(collapsed) {
    if (collapsed) {
      document.documentElement.setAttribute("data-left-collapsed", "true");
    } else {
      document.documentElement.removeAttribute("data-left-collapsed");
    }
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch (_) {}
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
      var randomBtn = makeBtn("left-random-btn", "隨機頁面", ICON_DICE, goToRandomPage);
      var randomWrap = document.createElement("div");
      randomWrap.className = "left-random-slot";
      randomWrap.style.flex = "0 0 auto";
      randomWrap.style.alignSelf = "center";
      randomWrap.appendChild(randomBtn);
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
        makeBtn("left-rail-btn", "隨機頁面", ICON_DICE, goToRandomPage)
      );
      rail.appendChild(
        makeBtn("left-rail-btn", "切換深色模式", ICON_THEME, function () {
          var darkBtn = sidebar.querySelector("button.darkmode");
          if (darkBtn) darkBtn.click();
        })
      );
      sidebar.insertBefore(rail, sidebar.firstChild);
    }

    // 手機版漢堡選單內的「隨機頁面」連結（置於 .explorer-content 最上方）
    var explorerContent = document.querySelector(".explorer .explorer-content");
    if (explorerContent && !explorerContent.querySelector(".mobile-random-btn")) {
      var mobileRandom = makeBtn(
        "mobile-random-btn",
        "隨機頁面",
        ICON_DICE + "<span>隨機頁面</span>",
        goToRandomPage
      );
      explorerContent.insertBefore(mobileRandom, explorerContent.firstChild);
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
