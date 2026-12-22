import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

const WALINE_CSS_URL = "https://unpkg.com/@waline/client@v3/dist/waline.css"
const WALINE_JS_URL = "https://unpkg.com/@waline/client@v3/dist/waline.js"
const WALINE_SERVER_URL = "https://thrr-comments.vercel.app"

function isEntryPage(slug: string | undefined): boolean {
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
  var activeInstance = null;
  var walineModulePromise = null;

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

  function destroyWaline() {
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

    loadWalineModule()
      .then(function (mod) {
        if (!mod || typeof mod.init !== "function") return;
        // Abort if user already navigated away before module finished loading
        if (document.getElementById("waline") !== container) return;
        destroyWaline();
        activeInstance = mod.init({
          el: container,
          serverURL: SERVER_URL,
          path: currentPath,
          lang: "zh-TW",
          locale: {
            placeholder: "哈呼⋯來吃⋯留言了⋯",
            sofa: "翼龍寂寞傷心地",
          },
          dark: 'html[saved-theme="dark"]',
          meta: ["nick", "mail"],
          requiredMeta: ["nick"],
          imageUploader: false,
          search: false,
          reaction: false,
        });
        // 確保 textarea placeholder 不會被 Waline 預設語系或快取蓋掉
        setTimeout(function () {
          var editor = container.querySelector("textarea.wl-editor");
          if (editor) editor.setAttribute("placeholder", "哈呼⋯來吃⋯留言了⋯");
        }, 0);
      })
      .catch(function (err) {
        console.warn("[Waline] Failed to load client:", err);
      });

    if (typeof window.addCleanup === "function") {
      window.addCleanup(destroyWaline);
    }
  }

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
