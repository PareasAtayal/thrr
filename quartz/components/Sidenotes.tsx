import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { isEntryPage } from "./Waline"

const sidenotesScript = `
(function () {
  var desktopMq = window.matchMedia("(min-width: 1201px)");
  var activeCleanup = null;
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
      return;
    }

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

      var GAP = 12; // 0.75rem
      var minNextTop = minStart;
      for (var i = 0; i < ordered.length; i++) {
        var item = ordered[i];
        var desiredTop = item.ref.getBoundingClientRect().top - layerTop;
        var finalTop = Math.max(desiredTop, minNextTop);
        item.note.style.top = finalTop + "px";
        minNextTop = finalTop + item.note.offsetHeight + GAP;
      }
      layer.style.minHeight = minNextTop + "px";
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
      document.body.classList.remove("has-sidenotes-page");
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
