import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { isEntryPage } from "./Waline"

const sidenotesScript = `
(function () {
  var desktopMq = window.matchMedia("(min-width: 1201px)");
  var wideCollapsedMq = window.matchMedia("(min-width: 961px)");
  function isDesktopSidenotes() {
    if (document.documentElement.getAttribute("data-right-collapsed") === "true") {
      return false;
    }
    return (
      desktopMq.matches ||
      (wideCollapsedMq.matches &&
        document.documentElement.getAttribute("data-left-collapsed") === "true")
    );
  }
  var activeCleanup = null;
  var fnToggleBtn = null;
  var FN_HIDE_KEY = "thrr-hide-footnotes";
  var sheetBackdrop = null;
  var sheetEl = null;
  var sheetTitle = null;
  var sheetBody = null;
  var sheetActiveRef = null;

  function ensureSheet() {
    if (sheetBackdrop) return;
    sheetBackdrop = document.createElement("div");
    sheetBackdrop.className = "fn-sheet-backdrop";
    sheetBackdrop.hidden = true;

    sheetEl = document.createElement("div");
    sheetEl.className = "fn-sheet";
    sheetEl.setAttribute("role", "dialog");
    sheetEl.setAttribute("aria-modal", "true");
    sheetEl.setAttribute("aria-label", "註釋");

    var header = document.createElement("div");
    header.className = "fn-sheet-header";

    sheetTitle = document.createElement("div");
    sheetTitle.className = "fn-sheet-title";

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "fn-sheet-close";
    closeBtn.setAttribute("aria-label", "關閉註釋");
    closeBtn.textContent = "✕";

    sheetBody = document.createElement("div");
    sheetBody.className = "fn-sheet-body";

    header.appendChild(sheetTitle);
    header.appendChild(closeBtn);
    sheetEl.appendChild(header);
    sheetEl.appendChild(sheetBody);
    sheetBackdrop.appendChild(sheetEl);
    document.body.appendChild(sheetBackdrop);

    closeBtn.addEventListener("click", closeSheet);
    sheetBackdrop.addEventListener("click", function (e) {
      if (e.target === sheetBackdrop) closeSheet();
    });
  }

  function closeSheet() {
    if (sheetActiveRef) {
      sheetActiveRef.classList.remove("is-sidenote-active");
      sheetActiveRef = null;
    }
    if (!sheetBackdrop || sheetBackdrop.hidden) return;
    sheetBackdrop.classList.remove("is-open");
    var backdrop = sheetBackdrop;
    setTimeout(function () {
      if (!backdrop.classList.contains("is-open")) {
        backdrop.hidden = true;
      }
    }, 220);
  }

  function openSheet(ref, numLabel, li) {
    ensureSheet();
    if (sheetActiveRef && sheetActiveRef !== ref) {
      sheetActiveRef.classList.remove("is-sidenote-active");
    }
    sheetActiveRef = ref;
    ref.classList.add("is-sidenote-active");

    sheetTitle.textContent = "註釋 " + numLabel;
    sheetBody.innerHTML = "";
    sheetBody.appendChild(buildBodyFragment(li));
    sheetBody.scrollTop = 0;

    sheetBackdrop.hidden = false;
    // Force reflow so the slide-up transition plays cleanly
    void sheetEl.offsetHeight;
    sheetBackdrop.classList.add("is-open");
  }

  function clearFlash(el) {
    if (!el) return;
    el.classList.remove("is-flash");
  }

  function buildBodyFragment(li) {
    var frag = document.createDocumentFragment();
    var clone = li.cloneNode(true);
    var backrefs = clone.querySelectorAll("a[data-footnote-backref], a.data-footnote-backref");
    for (var i = 0; i < backrefs.length; i++) backrefs[i].remove();

    // Remove stray empty trailing whitespace / paragraphs left after removing backref
    var children = Array.prototype.slice.call(clone.childNodes);
    if (children.length === 1 && children[0].nodeType === 1 && children[0].tagName === "P") {
      while (children[0].firstChild) frag.appendChild(children[0].firstChild);
    } else {
      for (var j = 0; j < children.length; j++) frag.appendChild(children[j]);
    }
    return frag;
  }

  function isFootnotesHidden() {
    return document.documentElement.getAttribute("data-hide-footnotes") === "true";
  }

  function applyFootnotesHidden(hidden) {
    if (hidden) {
      document.documentElement.setAttribute("data-hide-footnotes", "true");
    } else {
      document.documentElement.removeAttribute("data-hide-footnotes");
    }
    try {
      localStorage.setItem(FN_HIDE_KEY, hidden ? "1" : "0");
    } catch (_) {}
    if (fnToggleBtn) {
      fnToggleBtn.textContent = hidden ? "顯示內文註腳" : "隱藏內文註腳";
      fnToggleBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
    }
  }

  function syncFnToggleButton(hasFootnotes) {
    if (!hasFootnotes) {
      if (fnToggleBtn) fnToggleBtn.hidden = true;
      return;
    }
    if (!fnToggleBtn) {
      fnToggleBtn = document.createElement("button");
      fnToggleBtn.type = "button";
      fnToggleBtn.className = "fn-toggle-pill";
      fnToggleBtn.setAttribute("aria-label", "切換顯示或隱藏內文註腳");
      fnToggleBtn.addEventListener("click", function () {
        applyFootnotesHidden(!isFootnotesHidden());
      });
      document.body.appendChild(fnToggleBtn);
    }
    try {
      if (localStorage.getItem(FN_HIDE_KEY) === "1") {
        document.documentElement.setAttribute("data-hide-footnotes", "true");
      }
    } catch (_) {}
    var hidden = isFootnotesHidden();
    fnToggleBtn.textContent = hidden ? "顯示內文註腳" : "隱藏內文註腳";
    fnToggleBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
    fnToggleBtn.hidden = false;
  }

  function syncTocFootnoteLink(footnotesSection) {
    var old = document.querySelector(".toc .toc-content > li.toc-footnote-item");
    if (old) old.remove();
    var oldAutoToc = document.querySelector(".toc.toc-auto");
    if (oldAutoToc) oldAutoToc.remove();
    if (!footnotesSection) return;

    var tocList = document.querySelector(".toc .toc-content");
    if (!tocList) {
      // 若該頁原本沒有其他標題、但有註釋，建立精簡版目錄讓「註釋」也算進目錄
      var explorer = document.querySelector(".explorer");
      var host = explorer && explorer.parentElement;
      if (!host) return;
      var autoToc = document.createElement("div");
      autoToc.className = "toc toc-auto";
      autoToc.innerHTML =
        '<button type="button" class="toc-header" aria-expanded="true"><h3>目錄</h3>' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="fold"><polyline points="6 9 12 15 18 9"></polyline></svg></button>' +
        '<ul class="toc-content overflow"></ul>';
      var autoHeader = autoToc.querySelector(".toc-header");
      var autoContent = autoToc.querySelector(".toc-content");
      if (autoHeader && autoContent) {
        autoHeader.addEventListener("click", function () {
          var collapsed = autoHeader.classList.toggle("collapsed");
          autoContent.classList.toggle("collapsed", collapsed);
          autoHeader.setAttribute("aria-expanded", collapsed ? "false" : "true");
        });
      }
      var isMobile = window.matchMedia("(max-width: 800px)").matches;
      var explorerContent = explorer.querySelector(".explorer-content");
      var explorerList = explorerContent && explorerContent.querySelector(".explorer-ul");
      if (isMobile && explorerContent && explorerList) {
        explorerContent.insertBefore(autoToc, explorerList);
      } else {
        host.insertBefore(autoToc, explorer);
      }
      tocList = autoToc.querySelector(".toc-content");
    }
    if (!tocList) return;
    var li = document.createElement("li");
    li.className = "depth-0 toc-footnote-item";
    var a = document.createElement("a");
    a.href = "#footnote-label";
    a.setAttribute("data-for", "footnote-label");
    a.textContent = "註釋";
    li.appendChild(a);
    var endMarker = tocList.querySelector(":scope > li.overflow-end");
    if (endMarker) {
      tocList.insertBefore(li, endMarker);
    } else {
      tocList.appendChild(li);
    }
  }

  function mountSidenotes() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    var layer = document.querySelector("[data-sidenotes-layer]");
    if (!layer) {
      document.body.classList.remove("has-sidenotes-page");
      return;
    }
    document.body.classList.add("has-sidenotes-page");

    var article = document.querySelector("article");
    var footnotesSection = document.querySelector("section[data-footnotes]");
    if (!article || !footnotesSection) {
      layer.innerHTML = "";
      document.body.classList.remove("sidenotes-ready");
      document.body.classList.remove("has-sidenotes-content");
      syncFnToggleButton(false);
      syncTocFootnoteLink(null);
      return;
    }

    // 將頁底隱藏的英文 "Footnotes" 標題改為真正可見的中文「註釋」，並加上收合／展開按鈕
    var fnHeading = footnotesSection.querySelector("h2#footnote-label");
    if (fnHeading) {
      fnHeading.classList.remove("sr-only");
      fnHeading.setAttribute("data-heading", "註釋");
      var anchor = fnHeading.querySelector("a[role='anchor']");
      var oldToggle = fnHeading.querySelector(".fn-section-toggle");
      if (oldToggle) oldToggle.remove();
      fnHeading.textContent = "註釋";
      var fnToggle = document.createElement("button");
      fnToggle.type = "button";
      fnToggle.className = "fn-section-toggle";
      fnToggle.setAttribute("aria-expanded", footnotesSection.classList.contains("is-collapsed") ? "false" : "true");
      fnToggle.textContent = footnotesSection.classList.contains("is-collapsed") ? "▸ 展開" : "▾ 收合";
      fnToggle.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var collapsed = footnotesSection.classList.toggle("is-collapsed");
        fnToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        fnToggle.textContent = collapsed ? "▸ 展開" : "▾ 收合";
      });
      fnHeading.appendChild(fnToggle);
      if (anchor) fnHeading.appendChild(anchor);
    }

    syncFnToggleButton(true);
    syncTocFootnoteLink(footnotesSection);

    var refs = Array.prototype.slice.call(article.querySelectorAll("sup a[data-footnote-ref]"));
    var pairs = [];
    var listeners = [];
    var io = null;
    var visibleSet = new Set();
    var refToNote = new Map();

    function addListener(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      listeners.push(function () {
        target.removeEventListener(type, fn, opts);
      });
    }

    layer.innerHTML = "";
    for (var i = 0; i < refs.length; i++) {
      var ref = refs[i];
      if (ref.closest && ref.closest(".world-map")) continue;
      // 停用 Quartz 內建的 popover 預覽，避免與旁註／註腳面板重複
      ref.setAttribute("data-no-popover", "true");
      var href = ref.getAttribute("href") || "";
      if (!href.startsWith("#")) continue;
      var targetId = href.slice(1);
      var li = document.getElementById(targetId);
      if (!li) continue;

      var numLabel = (ref.textContent || "").replace(/[\\[\\]\\s]/g, "") || String(i + 1);
      var note = document.createElement("aside");
      note.className = "sidenote";
      note.setAttribute("data-fn-id", targetId);

      var numEl = document.createElement("span");
      numEl.className = "sidenote-num";
      numEl.textContent = numLabel;

      var bodyEl = document.createElement("div");
      bodyEl.className = "sidenote-body";
      bodyEl.appendChild(buildBodyFragment(li));

      note.appendChild(numEl);
      note.appendChild(bodyEl);
      layer.appendChild(note);

      (function (r, n, label, sourceLi) {
        var onEnter = function () {
          if (!isDesktopSidenotes()) return;
          r.classList.add("is-sidenote-active");
          n.classList.add("is-active");
        };
        var onLeave = function () {
          if (!isDesktopSidenotes()) return;
          r.classList.remove("is-sidenote-active");
          n.classList.remove("is-active");
        };
        var onClick = function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (!isDesktopSidenotes()) {
            openSheet(r, label, sourceLi);
            return;
          }
          // 在右側欄內捲動到對應旁註並閃爍提示，不跳動內文捲動位置
          var sidebar = n.closest("aside.right.sidebar");
          if (sidebar) {
            var sRect = sidebar.getBoundingClientRect();
            var nRect = n.getBoundingClientRect();
            if (nRect.top < sRect.top + 24 || nRect.bottom > sRect.bottom - 24) {
              var targetScroll = sidebar.scrollTop + (nRect.top - sRect.top) - 48;
              sidebar.scrollTo({ top: Math.max(0, targetScroll), behavior: "smooth" });
            }
          }
          clearFlash(n);
          void n.offsetWidth;
          n.classList.add("is-flash");
        };
        addListener(r, "mouseenter", onEnter);
        addListener(r, "mouseleave", onLeave);
        addListener(n, "mouseenter", onEnter);
        addListener(n, "mouseleave", onLeave);
        addListener(r, "click", onClick);
      })(ref, note, numLabel, li);

      refToNote.set(ref, note);
      pairs.push({ ref: ref, note: note });
    }

    if (pairs.length > 0) {
      document.body.classList.add("has-sidenotes-content");
      document.body.classList.add("sidenotes-ready");
    } else {
      document.body.classList.remove("has-sidenotes-content");
      document.body.classList.remove("sidenotes-ready");
    }

    // 偵測目前視窗內看得到的註腳標號：畫面內為正常顯示，畫面外改為淡化
    // 右欄自動捲動一律以「目前畫面最上方」的可見註腳為準，避免往下滑時跳到頁面底部才剛出現的註腳
    function updateInViewClasses(shouldScroll) {
      if (!isDesktopSidenotes()) return;
      var firstVisibleNote = null;
      for (var i = 0; i < pairs.length; i++) {
        var pair = pairs[i];
        if (visibleSet.has(pair.ref)) {
          pair.note.classList.add("is-in-view");
          if (!firstVisibleNote) firstVisibleNote = pair.note;
        } else {
          pair.note.classList.remove("is-in-view");
        }
      }
      if (shouldScroll && firstVisibleNote) {
        var sidebar = firstVisibleNote.closest("aside.right.sidebar");
        if (sidebar) {
          var sRect = sidebar.getBoundingClientRect();
          var nRect = firstVisibleNote.getBoundingClientRect();
          if (nRect.top < sRect.top + 16 || nRect.bottom > sRect.bottom - 80) {
            var nextTop = sidebar.scrollTop + (nRect.top - sRect.top) - 32;
            sidebar.scrollTo({ top: Math.max(0, nextTop), behavior: "smooth" });
          }
        }
      }
    }

    if (typeof IntersectionObserver !== "undefined" && pairs.length > 0) {
      io = new IntersectionObserver(
        function (entries) {
          var changed = false;
          for (var i = 0; i < entries.length; i++) {
            var entry = entries[i];
            if (entry.isIntersecting) {
              if (!visibleSet.has(entry.target)) changed = true;
              visibleSet.add(entry.target);
            } else {
              if (visibleSet.has(entry.target)) changed = true;
              visibleSet.delete(entry.target);
            }
          }
          updateInViewClasses(changed);
        },
        { rootMargin: "40px 0px 40px 0px", threshold: 0 }
      );
      for (var k = 0; k < pairs.length; k++) {
        io.observe(pairs[k].ref);
      }
    } else {
      for (var m = 0; m < pairs.length; m++) {
        pairs[m].note.classList.add("is-in-view");
      }
    }

    function handleModeChange() {
      if (isDesktopSidenotes()) closeSheet();
      updateInViewClasses(false);
    }
    addListener(desktopMq, "change", handleModeChange);
    addListener(wideCollapsedMq, "change", handleModeChange);
    var collapseMo = null;
    if (typeof MutationObserver !== "undefined") {
      collapseMo = new MutationObserver(handleModeChange);
      collapseMo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-left-collapsed", "data-right-collapsed"],
      });
    }
    addListener(document, "keydown", function (e) {
      if (e.key === "Escape") closeSheet();
    });

    activeCleanup = function () {
      closeSheet();
      if (collapseMo) {
        collapseMo.disconnect();
        collapseMo = null;
      }
      if (io) {
        io.disconnect();
        io = null;
      }
      visibleSet.clear();
      for (var i = 0; i < listeners.length; i++) listeners[i]();
      listeners = [];
      for (var j = 0; j < pairs.length; j++) {
        pairs[j].ref.classList.remove("is-sidenote-active");
      }
      layer.innerHTML = "";
      syncFnToggleButton(false);
      syncTocFootnoteLink(null);
      document.body.classList.remove("has-sidenotes-page");
      document.body.classList.remove("has-sidenotes-content");
      document.body.classList.remove("sidenotes-ready");
    };

    if (typeof window.addCleanup === "function") {
      window.addCleanup(function () {
        if (activeCleanup) {
          activeCleanup();
          activeCleanup = null;
        }
      });
    }
  }

  document.addEventListener("nav", mountSidenotes);
})();
`

const Sidenotes: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
  if (!isEntryPage(fileData.slug)) return null

  return <div class="sidenotes-layer" data-sidenotes-layer aria-label="旁註" />
}

Sidenotes.displayName = "Sidenotes"
Sidenotes.afterDOMLoaded = sidenotesScript

export default (() => Sidenotes) satisfies QuartzComponentConstructor
