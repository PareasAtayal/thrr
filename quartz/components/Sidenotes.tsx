import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { isEntryPage } from "./Waline"

const sidenotesScript = `
(function () {
  var desktopMq = window.matchMedia("(min-width: 1201px)");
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
      host.insertBefore(autoToc, explorer);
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
      layer.style.minHeight = "";
      document.body.classList.remove("sidenotes-ready");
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
    var ro = null;
    var rafId = null;
    var transitionTimer = null;

    function addListener(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      listeners.push(function () {
        target.removeEventListener(type, fn, opts);
      });
    }

    layer.innerHTML = "";
    for (var i = 0; i < refs.length; i++) {
      var ref = refs[i];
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
          if (!desktopMq.matches) return;
          r.classList.add("is-sidenote-active");
          n.classList.add("is-active");
        };
        var onLeave = function () {
          if (!desktopMq.matches) return;
          r.classList.remove("is-sidenote-active");
          n.classList.remove("is-active");
        };
        var onClick = function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (!desktopMq.matches) {
            openSheet(r, label, sourceLi);
            return;
          }
          var rect = n.getBoundingClientRect();
          if (rect.top < 72 || rect.bottom > window.innerHeight - 24) {
            n.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          clearFlash(n);
          // Force reflow so repeated clicks replay the flash animation
          void n.offsetWidth;
          n.classList.add("is-flash");
        };
        addListener(r, "mouseenter", onEnter);
        addListener(r, "mouseleave", onLeave);
        addListener(n, "mouseenter", onEnter);
        addListener(n, "mouseleave", onLeave);
        addListener(r, "click", onClick);
      })(ref, note, numLabel, li);

      pairs.push({ ref: ref, note: note });
    }

    function positionSidenotes() {
      if (!desktopMq.matches || pairs.length === 0) {
        layer.style.minHeight = "";
        return;
      }

      var layerRect = layer.getBoundingClientRect();
      var layerTop = layerRect.top;
      var stickyBox = document.querySelector("aside.right.sidebar .waline-count-box");
      var minStart = 12;
      if (stickyBox) {
        var stickyRect = stickyBox.getBoundingClientRect();
        // Start below the sticky WalineCount bar relative to the un-scrolled top of the layer
        if (stickyRect.height > 0 && layer.offsetTop > 0) {
          minStart = Math.max(minStart, 12);
        }
      }

      // Sort by actual visual top position (handles footnotes inside floated ocbox/taxobox/infobox)
      var ordered = pairs.slice().sort(function (a, b) {
        return a.ref.getBoundingClientRect().top - b.ref.getBoundingClientRect().top;
      });

      var GAP = 6; // 外框後排列更緊密
      var minNextTop = minStart;
      for (var i = 0; i < ordered.length; i++) {
        var item = ordered[i];
        var desiredTop = item.ref.getBoundingClientRect().top - layerTop;
        var finalTop = Math.max(desiredTop, minNextTop);
        item.note.style.top = finalTop + "px";
        minNextTop = finalTop + item.note.offsetHeight + GAP;
      }
      layer.style.minHeight = minNextTop + "px";
      document.body.classList.add("sidenotes-ready");
    }

    function scheduleLayout() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(function () {
        rafId = null;
        positionSidenotes();
      });
    }

    scheduleLayout();
    setTimeout(scheduleLayout, 120);

    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(scheduleLayout);
      ro.observe(article);
      ro.observe(layer);
    }

    addListener(window, "resize", scheduleLayout);
    addListener(desktopMq, "change", function () {
      if (desktopMq.matches) closeSheet();
      scheduleLayout();
    });
    addListener(document, "keydown", function (e) {
      if (e.key === "Escape") closeSheet();
    });
    addListener(article, "load", scheduleLayout, true);
    addListener(document, "click", function (e) {
      if (e.target && e.target.closest && e.target.closest(".callout-title")) {
        if (transitionTimer) clearTimeout(transitionTimer);
        scheduleLayout();
        transitionTimer = setTimeout(scheduleLayout, 220);
      }
    });

    activeCleanup = function () {
      closeSheet();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (transitionTimer) {
        clearTimeout(transitionTimer);
        transitionTimer = null;
      }
      if (ro) {
        ro.disconnect();
        ro = null;
      }
      for (var i = 0; i < listeners.length; i++) listeners[i]();
      listeners = [];
      for (var j = 0; j < pairs.length; j++) {
        pairs[j].ref.classList.remove("is-sidenote-active");
      }
      layer.innerHTML = "";
      layer.style.minHeight = "";
      syncFnToggleButton(false);
      syncTocFootnoteLink(null);
      document.body.classList.remove("has-sidenotes-page");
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
