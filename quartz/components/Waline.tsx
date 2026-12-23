import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

const WALINE_CSS_URL = "https://unpkg.com/@waline/client@v3/dist/waline.css"
const WALINE_JS_URL = "https://unpkg.com/@waline/client@v3/dist/waline.js"
const WALINE_SERVER_URL = "https://thrr-comments.vercel.app"

export function isEntryPage(slug: string | undefined): boolean {
  if (!slug) return false
  if (slug === "404" || slug === "index") return false
  if (slug.endsWith("/index")) return false
  if (slug === "tags" || slug.startsWith("tags/")) return false
  return true
}

const walineScript = `
(function () {
  var CSS_URL = ${JSON.stringify(WALINE_CSS_URL)};
  var JS_URL = ${JSON.stringify(WALINE_JS_URL)};
  var SERVER_URL = ${JSON.stringify(WALINE_SERVER_URL)};
  var BUBBLE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
  var activeInstance = null;
  var walineModulePromise = null;
  var countObserver = null;
  var countTimer = null;
  var countAbort = null;
  var returnBtn = null;
  var lastScrollY = null;
  var paraMq = window.matchMedia("(hover: hover) and (min-width: 1201px)");
  var paraCollapsedMq = window.matchMedia("(hover: hover) and (min-width: 961px)");
  function isParaCommentMode() {
    return (
      paraMq.matches ||
      (paraCollapsedMq.matches &&
        document.documentElement.getAttribute("data-left-collapsed") === "true")
    );
  }

  function ensureCss() {
    if (document.querySelector('link[data-waline-css="true"]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = CSS_URL;
    link.setAttribute("data-waline-css", "true");
    document.head.appendChild(link);
  }

  function loadWalineModule() {
    if (!walineModulePromise) {
      // Dynamic native ESM import so esbuild does not try to bundle the CDN URL
      walineModulePromise = new Function("u", "return import(u)")(JS_URL);
    }
    return walineModulePromise;
  }

  function normalizePath(pathname) {
    var p = pathname || "/";
    try {
      p = decodeURIComponent(p);
    } catch (_) {}
    p = p.replace(/\\.html$/i, "");
    p = p.replace(/\\/index$/i, "");
    if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
    if (!p.startsWith("/")) p = "/" + p;
    return p || "/";
  }

  function isTaglineParagraph(p) {
    // 排除文章最上方只包著 <sup> 的網站標語（例如「魅河百科，魅惑的尾鰭全書」）
    var nonEmpty = [];
    for (var i = 0; i < p.childNodes.length; i++) {
      var n = p.childNodes[i];
      if (n.nodeType === 3 && !(n.nodeValue || "").trim()) continue;
      nonEmpty.push(n);
    }
    return nonEmpty.length === 1 && nonEmpty[0].nodeType === 1 && nonEmpty[0].tagName === "SUP";
  }

  function isExcludedEl(el) {
    if (!el || !el.closest) return true;
    if (el.tagName === "P" && isTaglineParagraph(el)) return true;
    var callout = el.closest(".callout");
    if (callout && callout.getAttribute("data-callout") !== "zaju") return true;
    if (el.closest(".toc")) return true;
    if (el.closest("section.footnotes, [data-footnotes], .footnotes")) return true;
    if (el.closest("#waline, .waline-comments")) return true;
    return false;
  }

  function ensureReturnButton() {
    if (returnBtn) return returnBtn;
    returnBtn = document.createElement("button");
    returnBtn.type = "button";
    returnBtn.className = "wl-return-btn";
    returnBtn.setAttribute("aria-label", "回到剛才閱讀的位置");
    returnBtn.textContent = "↑ 回到剛才的位置";
    returnBtn.hidden = true;
    returnBtn.addEventListener("click", function () {
      if (lastScrollY !== null) {
        window.scrollTo({ top: lastScrollY, behavior: "smooth" });
      }
      hideReturnButton();
    });
    document.body.appendChild(returnBtn);
    return returnBtn;
  }

  function rememberScrollAndShowReturn() {
    lastScrollY = window.scrollY;
    var btn = ensureReturnButton();
    btn.hidden = false;
  }

  function hideReturnButton() {
    lastScrollY = null;
    if (returnBtn) returnBtn.hidden = true;
  }

  function appendToWalineEditor(snippet) {
    rememberScrollAndShowReturn();
    var commentsAnchor = document.getElementById("comments");
    if (commentsAnchor) {
      commentsAnchor.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    var tries = 0;
    function tryFill() {
      var editor = document.querySelector("#waline textarea.wl-editor");
      if (!editor) {
        if (tries++ < 40) setTimeout(tryFill, 100);
        return;
      }
      var cur = editor.value || "";
      editor.value = cur.length > 0 ? cur + (cur.endsWith("\\n") ? "" : "\\n") + snippet : snippet;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
      try {
        editor.focus({ preventScroll: true });
      } catch (_) {
        editor.focus();
      }
      var end = editor.value.length;
      if (typeof editor.setSelectionRange === "function") {
        editor.setSelectionRange(end, end);
      }
      if (commentsAnchor) {
        commentsAnchor.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    tryFill();
  }

  function cleanHeadingText(heading) {
    var clone = heading.cloneNode(true);
    var remove = clone.querySelectorAll(
      ".wl-inline-btn, a[role='anchor'], .heading-collapse-indicator, .heading-alias"
    );
    for (var i = 0; i < remove.length; i++) remove[i].remove();
    return (clone.textContent || "").replace(/\\s+/g, " ").trim();
  }

  function cleanParagraphText(p) {
    var clone = p.cloneNode(true);
    var remove = clone.querySelectorAll(".wl-inline-btn, sup.footnote-ref");
    for (var i = 0; i < remove.length; i++) remove[i].remove();
    return (clone.textContent || "").replace(/\\s+/g, " ").trim();
  }

  function cleanLineText(nodes) {
    var parts = [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.nodeType === 1) {
        if (n.classList && (n.classList.contains("wl-inline-btn") || n.classList.contains("footnote-ref"))) continue;
        parts.push(n.textContent || "");
      } else if (n.nodeType === 3) {
        parts.push(n.nodeValue || "");
      }
    }
    return parts.join("").replace(/^[.\\s\\u3000]+/, "").replace(/\\s+/g, " ").trim();
  }

  function makeParaButton(quoteSource) {
    var pBtn = document.createElement("button");
    pBtn.type = "button";
    pBtn.className = "wl-inline-btn wl-para-btn";
    pBtn.setAttribute("aria-label", "針對這一段留言");
    pBtn.title = "針對這一段留言";
    pBtn.innerHTML = BUBBLE_SVG;
    pBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var quote = quoteSource.length > 15 ? quoteSource.slice(0, 15) + "……" : quoteSource;
      appendToWalineEditor("> " + quote + "\\n\\n");
    });
    return pBtn;
  }

  function removeInlineButtons() {
    var btns = document.querySelectorAll(".wl-inline-btn");
    for (var i = 0; i < btns.length; i++) btns[i].remove();
    var hostParas = document.querySelectorAll(".wl-has-para-btn");
    for (var j = 0; j < hostParas.length; j++) hostParas[j].classList.remove("wl-has-para-btn");
    var hostHeadings = document.querySelectorAll(".wl-has-heading-btn");
    for (var k = 0; k < hostHeadings.length; k++) hostHeadings[k].classList.remove("wl-has-heading-btn");
  }

  function attachInlineButtons() {
    removeInlineButtons();
    if (!document.getElementById("waline")) return;
    var article = document.querySelector("article");
    if (!article) return;

    // C1：h2～h6 標題旁的留言按鈕（電腦與手機皆啟用）
    var headings = article.querySelectorAll("h2, h3, h4, h5, h6");
    for (var i = 0; i < headings.length; i++) {
      var h = headings[i];
      if (isExcludedEl(h)) continue;
      var hId = h.getAttribute("id");
      if (!hId) continue;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wl-inline-btn wl-heading-btn";
      btn.setAttribute("aria-label", "針對這一節留言");
      btn.innerHTML = BUBBLE_SVG;
      (function (heading, id) {
        btn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          var text = cleanHeadingText(heading) || id;
          var snippet = "[§ " + text + "](#" + encodeURIComponent(id) + ")\\n";
          appendToWalineEditor(snippet);
        });
      })(h, hId);
      h.classList.add("wl-has-heading-btn");
      h.appendChild(btn);
    }

    // C2：段落留言按鈕（hover 裝置：寬度 > 1200px，或左欄收合時 > 960px，與右側註解欄對齊）
    // 一般短段落：右緣常駐淡色按鈕
    // 長 <p>（以 <br> 分隔多行，例如文庫回目）：每 10 個非空白行放一顆行內淡色按鈕
    if (isParaCommentMode()) {
      var paras = article.querySelectorAll("p");
      for (var j = 0; j < paras.length; j++) {
        var p = paras[j];
        if (isExcludedEl(p)) continue;
        var brCount = p.querySelectorAll("br").length;
        if (brCount >= 10) {
          p.classList.add("wl-has-para-btn");
          var lineNodes = [];
          var nonEmptyLines = 0;
          var children = Array.prototype.slice.call(p.childNodes);
          for (var c = 0; c <= children.length; c++) {
            var node = children[c];
            var isBreak = !node || (node.nodeType === 1 && node.tagName === "BR");
            if (!isBreak) {
              lineNodes.push(node);
              continue;
            }
            var lineText = cleanLineText(lineNodes);
            if (lineText) {
              if (nonEmptyLines % 10 === 0) {
                var inlineBtn = makeParaButton(lineText);
                inlineBtn.classList.add("wl-para-inline");
                if (lineNodes[0]) {
                  p.insertBefore(inlineBtn, lineNodes[0]);
                } else {
                  p.appendChild(inlineBtn);
                }
              }
              nonEmptyLines++;
            }
            lineNodes = [];
          }
          continue;
        }
        var pText = cleanParagraphText(p);
        if (!pText) continue;
        var pBtn = makeParaButton(pText);
        p.classList.add("wl-has-para-btn");
        p.appendChild(pBtn);
      }
    }
  }

  function updateWalineMetaLabels(container, count) {
    // 將 Waline 清單上方標題改成「N 則留言」，0 則時隱藏該行
    var countEl = container.querySelector(".wl-count");
    if (countEl) {
      var n = Number(count) || 0;
      var metaRow = countEl.closest(".wl-meta-head") || countEl;
      if (n > 0) {
        countEl.textContent = n + " 則留言";
        metaRow.style.display = "";
      } else {
        metaRow.style.display = "none";
      }
    }
    var mailLabel = container.querySelector('label[for="wl-mail"]');
    if (mailLabel) {
      mailLabel.textContent = "Email（選填）";
    }
  }

  function renderCountBox(count) {
    var box = document.querySelector("[data-waline-count-box]");
    var n = Number(count) || 0;
    if (box) {
      box.textContent = n > 0 ? "💬 留言 " + n + " 則" : "💬 還沒有留言";
    }
    var walineEl = document.getElementById("waline");
    if (walineEl) updateWalineMetaLabels(walineEl, n);
  }

  function refreshCommentCount(currentPath) {
    var box = document.querySelector("[data-waline-count-box]");
    if (!box) return;
    loadWalineModule()
      .then(function (mod) {
        if (!mod || typeof mod.commentCount !== "function") return;
        if (countAbort) countAbort();
        var probe = document.createElement("span");
        probe.setAttribute("data-path", currentPath);
        probe.hidden = true;
        box.appendChild(probe);
        countAbort = mod.commentCount({
          serverURL: SERVER_URL,
          path: currentPath,
          selector: probe,
          lang: "zh-TW",
        });
        // Waline writes the numeric count into probe.textContent
        setTimeout(function () {
          var parsed = parseInt((probe.textContent || "").trim(), 10);
          probe.remove();
          if (!isNaN(parsed)) renderCountBox(parsed);
        }, 450);
        // Fallback fetch directly against Waline v3 API if selector update took longer
        fetch(SERVER_URL + "/api/comment?type=count&url=" + encodeURIComponent(currentPath))
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (res) {
            if (!res) return;
            var val = Array.isArray(res.data) ? res.data[0] : (typeof res.data === "number" ? res.data : res.count);
            if (typeof val === "number") renderCountBox(val);
          })
          .catch(function () {});
      })
      .catch(function () {});
  }

  function observeCommentSubmissions(container, currentPath) {
    if (countObserver) {
      countObserver.disconnect();
      countObserver = null;
    }
    if (typeof MutationObserver === "undefined") return;
    countObserver = new MutationObserver(function () {
      if (countTimer) clearTimeout(countTimer);
      countTimer = setTimeout(function () {
        refreshCommentCount(currentPath);
      }, 600);
    });
    countObserver.observe(container, { childList: true, subtree: true });
  }

  function destroyWaline() {
    hideReturnButton();
    if (countTimer) {
      clearTimeout(countTimer);
      countTimer = null;
    }
    if (countObserver) {
      countObserver.disconnect();
      countObserver = null;
    }
    if (countAbort) {
      try { countAbort(); } catch (_) {}
      countAbort = null;
    }
    removeInlineButtons();
    if (activeInstance && typeof activeInstance.destroy === "function") {
      try {
        activeInstance.destroy();
      } catch (_) {}
    }
    activeInstance = null;
  }

  function mountWaline() {
    destroyWaline();
    var container = document.getElementById("waline");
    if (!container) return;

    ensureCss();
    var currentPath = normalizePath(window.location.pathname);
    attachInlineButtons();
    refreshCommentCount(currentPath);

    loadWalineModule()
      .then(function (mod) {
        if (!mod || typeof mod.init !== "function") return;
        if (document.getElementById("waline") !== container) return;
        if (activeInstance && typeof activeInstance.destroy === "function") {
          try { activeInstance.destroy(); } catch (_) {}
        }
        activeInstance = mod.init({
          el: container,
          serverURL: SERVER_URL,
          path: currentPath,
          lang: "zh-TW",
          locale: {
            placeholder: "哈呼⋯來吃⋯留言了⋯",
            sofa: "翼龍寂寞傷心地",
            mail: "Email（選填）",
          },
          dark: 'html[saved-theme="dark"]',
          meta: ["nick", "mail"],
          requiredMeta: ["nick"],
          imageUploader: false,
          search: false,
          reaction: false,
        });
        setTimeout(function () {
          var editor = container.querySelector("textarea.wl-editor");
          if (editor) editor.setAttribute("placeholder", "哈呼⋯來吃⋯留言了⋯");
          updateWalineMetaLabels(container, 0);
        }, 0);
        observeCommentSubmissions(container, currentPath);
      })
      .catch(function (err) {
        console.warn("[Waline] Failed to load client:", err);
      });

    if (typeof window.addCleanup === "function") {
      window.addCleanup(destroyWaline);
    }
  }

  paraMq.addEventListener("change", function () {
    if (document.getElementById("waline")) attachInlineButtons();
  });
  document.addEventListener("click", function (e) {
    var box = e.target && e.target.closest && e.target.closest("[data-waline-count-box]");
    if (box) rememberScrollAndShowReturn();
  });
  document.addEventListener("nav", mountWaline);
})();
`

const Waline: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
  if (!isEntryPage(fileData.slug)) return null

  return (
    <section class="waline-comments" aria-labelledby="comments">
      <h2 id="comments">留言</h2>
      <div id="waline" data-server-url={WALINE_SERVER_URL} />
    </section>
  )
}

Waline.displayName = "Waline"
Waline.afterDOMLoaded = walineScript

export default (() => Waline) satisfies QuartzComponentConstructor
