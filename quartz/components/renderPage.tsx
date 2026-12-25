import { render } from "preact-render-to-string"
import { QuartzComponent, QuartzComponentProps } from "./types"
import BodyConstructor from "./Body"
import { siteBasePath } from "../util/basePath"
import {
  CSSResource,
  JSResource,
  JSResourceToScriptElement,
  StaticResources,
} from "../util/resources"
import {
  FullSlug,
  RelativeURL,
  getSlugOptions,
  joinSegments,
  normalizeHastElement,
} from "../util/path"
import { clone } from "../util/clone"
import { Root, Element, ElementContent } from "hast"
import { GlobalConfiguration, SidebarModes } from "../cfg"
import { i18n } from "../i18n"
import { styleText } from "util"
import { resolveFrame } from "./frames"
import type { PageTreeTransforms, TreeTransform } from "../plugins/types"
import { blockOf, createIdScopes, scopeTranscludedIds, sliceWithFootnotes } from "./transcludeScope"
import type { BuildCtx } from "../util/ctx"
import { iconSpriteHref, renderWithIconSprite } from "../util/icons"
import {
  isOffline,
  OFFLINE_CONTENT_INDEX_GLOBAL,
  pageSlugs,
  withOfflineLinks,
} from "../util/offline"
import { OFFLINE_ASSETS_SCRIPT } from "../util/offlineAssets"

interface RenderComponents {
  head: QuartzComponent
  header: QuartzComponent[]
  beforeBody: QuartzComponent[]
  pageBody: QuartzComponent
  afterBody: QuartzComponent[]
  left: QuartzComponent[]
  right: QuartzComponent[]
  footer: QuartzComponent[]
  frame?: string
  sidebars?: SidebarModes
}

const headerRegex = new RegExp(/h[1-6]/)

/**
 * Whether a heading answers to `id`: its own id, or the id of a `span.heading-alias` inside it.
 * GitHubFlavoredMarkdown adds that alias when the anchor Obsidian writes for a heading (`:`, `|`,
 * `^`, `#` and `\` become spaces) slugs differently, e.g. `![[note#Colon unspaced]]` for
 * `## Colon:unspaced`.
 */
function headingHasId(heading: Element, id: string): boolean {
  if (heading.properties?.id === id) return true
  const hasAlias = (el: Element): boolean =>
    el.children.some(
      (child) =>
        child.type === "element" &&
        ((child.properties?.id === id &&
          ([] as unknown[]).concat(child.properties?.className ?? []).includes("heading-alias")) ||
          hasAlias(child)),
    )
  return hasAlias(heading)
}
/**
 * `configuration.slugs` for scripts in the browser. @quartz-community/utils (1.3+) keeps its slug
 * options on this global, so every plugin script that slugs (the explorer places pages by their
 * file path) slugs as the build did. Nothing is written with the default options.
 */
export function slugOptionsScript(): string {
  const options = getSlugOptions()
  if (!options.stripDiacritics) return ""
  return `;globalThis[Symbol.for("@quartz-community/utils/slugOptions")] = ${JSON.stringify(options)}`
}

export function pageResources(
  baseDir: FullSlug | RelativeURL,
  staticResources: StaticResources,
  ctx?: BuildCtx,
): StaticResources {
  const hashedNames = ctx?.hashedResourceNames
  const cssFile = hashedNames?.["index.css"] ?? "index.css"
  const prescriptFile = hashedNames?.["prescript.js"] ?? "prescript.js"
  const postscriptFile = hashedNames?.["postscript.js"] ?? "postscript.js"

  const componentCssResources: CSSResource[] = []
  if (ctx?.componentCssMap) {
    const seen = new Set<string>()
    for (const filename of ctx.componentCssMap.values()) {
      if (seen.has(filename)) continue
      seen.add(filename)
      componentCssResources.push({ content: joinSegments(baseDir, filename) })
    }
  }

  const extracted = ctx?.extractedInlineResources
  const resolvedCss: CSSResource[] = staticResources.css.map((resource) => {
    if (!(resource.inline ?? false) || !extracted) return resource
    const filename = extracted.get(resource.content)
    if (!filename) return resource
    return { content: joinSegments(baseDir, filename) }
  })

  const resolvedJs: JSResource[] = staticResources.js.map((resource) => {
    if (resource.contentType !== "inline" || !extracted) return resource
    const filename = extracted.get(resource.script)
    if (!filename) return resource
    return {
      src: joinSegments(baseDir, filename),
      loadTime: resource.loadTime,
      contentType: "external" as const,
      moduleType: resource.moduleType,
      spaPreserve: resource.spaPreserve,
    }
  })

  const contentIndexPath = joinSegments(baseDir, "static/contentIndex.json")
  // static/contentIndex.json is emitted by the content-index plugin, which may be disabled.
  // Resolve to an empty index instead of rejecting so consumers (search, explorer, graph, …)
  // degrade gracefully rather than throwing uncaught errors on every page.
  // Offline, the index comes from static/contentIndex.js, loaded with a <script>: a browser
  // blocks fetch() on a site opened from disk.
  const offlineIndexPath = joinSegments(baseDir, "static/contentIndex.js")
  const fetchData = isOffline(ctx?.argv)
    ? `const fetchData = new Promise((resolve) => {` +
      `const s = document.createElement("script"); s.src = "${offlineIndexPath}";` +
      `s.onload = () => resolve(window.${OFFLINE_CONTENT_INDEX_GLOBAL} ?? {});` +
      `s.onerror = () => { console.warn("[Quartz] Could not load ${offlineIndexPath}; is configuration.contentIndex disabled?"); resolve({}) };` +
      `document.head.appendChild(s) });`
    : `const fetchData = fetch("${contentIndexPath}")` +
      `.then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json() })` +
      `.catch(e => { console.warn("[Quartz] Could not load ${contentIndexPath} (" + e.message + "); is configuration.contentIndex disabled?"); return {} });`
  const contentIndexScript =
    fetchData +
    // Absolute URL of static/ (plugin assets live in static/plugins/<to>). Resolved once on the
    // first page, so it stays valid across SPA navigations.
    `window.quartzStaticUrl = new URL(${JSON.stringify(joinSegments(baseDir, "static") + "/")}, location.href).href` +
    slugOptionsScript()

  const resources: StaticResources = {
    css: [
      {
        content: joinSegments(baseDir, cssFile),
      },
      ...componentCssResources,
      ...resolvedCss,
    ],
    js: [
      // offline: first, the map of CDN resources scripts load to their local copies
      ...(isOffline(ctx?.argv)
        ? [
            {
              src: joinSegments(baseDir, OFFLINE_ASSETS_SCRIPT),
              loadTime: "beforeDOMReady" as const,
              contentType: "external" as const,
            },
          ]
        : []),
      {
        src: joinSegments(baseDir, prescriptFile),
        loadTime: "beforeDOMReady",
        contentType: "external",
      },
      {
        loadTime: "beforeDOMReady",
        contentType: "inline",
        spaPreserve: true,
        script: contentIndexScript,
      },
      ...resolvedJs,
    ],
    additionalHead: staticResources.additionalHead,
  }

  resources.js.push({
    src: joinSegments(baseDir, postscriptFile),
    loadTime: "afterDOMReady",
    // offline, a classic script (a browser doesn't load module scripts from disk), deferred:
    // like the module it replaces, it runs after the plugins' module scripts (kept inline
    // offline), so their `nav` listeners are registered before its first `nav`
    ...(isOffline(ctx?.argv) ? { defer: true } : { moduleType: "module" as const }),
    contentType: "external",
  })

  return resources
}

/** Lucide's maximize-2, Obsidian's icon for opening an embedded note. */
const MAXIMIZE_ICON: Element = {
  type: "element",
  tagName: "svg",
  properties: {
    xmlns: "http://www.w3.org/2000/svg",
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: ["svg-icon", "lucide-maximize-2"],
  },
  children: ["M15 3h6v6", "m21 3-7 7", "m3 21 7-7", "M9 21H3v-6"].map((d) => ({
    type: "element",
    tagName: "path",
    properties: { d },
    children: [],
  })),
}

/**
 * Obsidian's embed markup around transcluded content, so Obsidian themes' embed
 * styles apply: the title (the note's, for a whole-note embed), then the content in a
 * rendered view, then Quartz's link to the original, then Obsidian's icon link to it
 * (`.markdown-embed-link`), which Quartz hides and Obsidian's styles show.
 */
function obsidianEmbed(title: string, content: ElementContent[], link: Element): ElementContent[] {
  const embedLink: Element = {
    type: "element",
    tagName: "a",
    properties: {
      href: link.properties.href,
      className: ["markdown-embed-link"],
      ariaLabel: (link.children[0] as { value?: string } | undefined)?.value,
      dataNoPopover: true,
    },
    children: [structuredClone(MAXIMIZE_ICON)],
  }
  return [
    {
      type: "element",
      tagName: "div",
      properties: { className: ["embed-title", "markdown-embed-title"] },
      children: title ? [{ type: "text", value: title }] : [],
    },
    {
      type: "element",
      tagName: "div",
      properties: { className: ["markdown-embed-content"] },
      children: [
        {
          type: "element",
          tagName: "div",
          properties: { className: ["markdown-preview-view", "markdown-rendered"] },
          children: content,
        },
      ],
    },
    link,
    embedLink,
  ]
}

/** @internal Exported for testing only. */
export function renderTranscludes(
  root: Root,
  cfg: GlobalConfiguration,
  slug: FullSlug,
  componentData: QuartzComponentProps,
  visited: Set<FullSlug>,
) {
  // a prefix per transclusion, unique on the page, for the ids inside it
  const scopeFor = createIdScopes()

  // Walk the tree manually instead of using visit() so we can track the
  // ancestor chain for cycle detection. visit() runs the callback before
  // descending into replaced children, so a Set-based guard there falsely
  // rejects sibling transclusions of the same target.
  function walk(node: Element | Root) {
    const children = (node as Root).children ?? []
    for (let i = 0; i < children.length; i++) {
      const child = children[i]
      if (child?.type !== "element") continue
      const el = child as Element

      // Transclusions are <div class="transclude"> (Quartz 5.2+; <blockquote> before).
      const classNames = (el.properties?.className ?? []) as string[]
      if (
        (el.tagName !== "div" && el.tagName !== "blockquote") ||
        !classNames.includes("transclude")
      ) {
        walk(el)
        continue
      }

      const inner = el.children[0] as Element
      const linkToOriginal = (): Element => ({
        type: "element",
        tagName: "a",
        properties: {
          href: inner.properties?.href,
          class: ["internal", "internal-link", "transclude-src"],
        },
        children: [{ type: "text", value: i18n(cfg.locale).components.transcludes.linkToOriginal }],
      })
      const transcludeTarget = (inner.properties["data-slug"] ?? slug) as FullSlug
      if (visited.has(transcludeTarget)) {
        console.warn(
          styleText(
            "yellow",
            `Warning: Skipping circular transclusion: ${slug} -> ${transcludeTarget}`,
          ),
        )
        el.children = [
          {
            type: "element",
            tagName: "p",
            properties: { style: "color: var(--secondary);" },
            children: [
              {
                type: "text",
                value: `Circular transclusion detected: ${transcludeTarget}`,
              },
            ],
          },
        ]
        continue
      }

      visited.add(transcludeTarget)

      let page = componentData.allFiles.find((f) => f.slug === transcludeTarget)
      if (!page) {
        const dotIdx = transcludeTarget.lastIndexOf(".")
        const slashIdx = transcludeTarget.lastIndexOf("/")
        if (dotIdx > slashIdx + 1) {
          const stripped = transcludeTarget.slice(0, dotIdx) as FullSlug
          page = componentData.allFiles.findLast((f) => f.slug === stripped)
        }
      }
      if (!page) {
        visited.delete(transcludeTarget)
        continue
      }

      let blockRef = el.properties.dataBlock as string | undefined
      if (blockRef?.startsWith("#^")) {
        // block transclude: `data.blocks` is keyed by the block's name, lowercased (`para-1`); the
        // block element's id is `^para-1` (rehype-obsidian), its anchor `#^para-1`
        blockRef = blockRef.slice("#^".length).toLowerCase()
        let blockNode = page.blocks?.[blockRef]
        if (blockNode) {
          if (blockNode.tagName === "li") {
            blockNode = {
              type: "element",
              tagName: "ul",
              properties: {},
              children: [blockNode],
            }
          }

          el.children = obsidianEmbed(
            "",
            [normalizeHastElement(blockNode, slug, transcludeTarget)],
            linkToOriginal(),
          )
        }
      } else if (blockRef?.startsWith("#") && page.htmlAst) {
        // header transclude
        blockRef = blockRef.slice(1)
        let startIdx = undefined
        let startDepth = undefined
        let endIdx = undefined
        for (const [i, child] of page.htmlAst.children.entries()) {
          // The heading, inside its block wrapper if it has one (`div.el-h2 > h2`).
          const htmlEl = blockOf(child as ElementContent)
          if (!(htmlEl.type === "element" && htmlEl.tagName.match(headerRegex))) continue
          const depth = Number(htmlEl.tagName.substring(1))

          if (startIdx === undefined || startDepth === undefined) {
            if (headingHasId(htmlEl, blockRef)) {
              startIdx = i
              startDepth = depth
            }
          } else if (depth <= startDepth) {
            endIdx = i
            break
          }
        }

        if (startIdx === undefined) {
          visited.delete(transcludeTarget)
          continue
        }

        el.children = obsidianEmbed(
          "",
          sliceWithFootnotes(page.htmlAst.children as ElementContent[], startIdx, endIdx).map((c) =>
            normalizeHastElement(c as Element, slug, transcludeTarget),
          ),
          linkToOriginal(),
        )
      } else if (page.htmlAst) {
        // page transclude
        el.children = obsidianEmbed(
          page.frontmatter?.title ??
            i18n(cfg.locale).components.transcludes.transcludeOf({
              targetSlug: page.slug!,
            }),
          (page.htmlAst.children as ElementContent[]).map((c) =>
            normalizeHastElement(c as Element, slug, transcludeTarget),
          ),
          linkToOriginal(),
        )
      }

      // Recurse into the replaced children to resolve nested transclusions,
      // then remove from visited so sibling embeds of the same target work.
      walk(el)
      // its ids (headings, footnotes) are unique on the page, and links inside it go to them
      scopeTranscludedIds(el, scopeFor(transcludeTarget), inner.properties?.href as string)
      visited.delete(transcludeTarget)
    }
  }

  walk(root)
}

const CUSTOM_BOX_TYPES = new Set([
  "ocbox",
  "taxobox",
  "infobox",
  "sub-box",
  "libbox",
  "foldbox",
  "refer",
  "figbox",
  "gallery",
  "zaju",
])

function hastText(node: ElementContent): string {
  if (node.type === "text") return node.value
  if (node.type === "element") return node.children.map(hastText).join("")
  return ""
}

function normalizeCalloutDefaultTitle(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, "-")
}

function elementHasClass(node: Element, className: string): boolean {
  return ([] as unknown[]).concat(node.properties?.className ?? []).includes(className)
}

/**
 * Convert a `<ul>` whose `<li>` items all match `- **Label**: value` (or `：`)
 * into a two-column `<table class="box-kv-table">` (narrow label left, wide value right).
 */
function convertKeyValueListToTable(ul: Element): Element | null {
  const rows: Element[] = []
  for (const child of ul.children) {
    if (child.type === "text" && child.value.trim() === "") continue
    if (child.type !== "element" || child.tagName !== "li") return null

    // Ignore leading whitespace and Obsidian's empty <span class="list-bullet"></span>
    const content = child.children.filter((c) => {
      if (c.type === "element" && c.tagName === "span" && elementHasClass(c, "list-bullet")) {
        return false
      }
      return true
    })
    let start = 0
    while (start < content.length) {
      const c = content[start]
      if (c.type === "text" && c.value.trim() === "") {
        start++
      } else {
        break
      }
    }
    const labelNode = content[start]
    if (!labelNode || labelNode.type !== "element" || labelNode.tagName !== "strong") {
      return null
    }

    const valueNodes = content.slice(start + 1)
    let labelChildren: ElementContent[] = labelNode.children
    let cleanedValueNodes: ElementContent[]

    const firstVal = valueNodes[0]
    const outsideColonMatch =
      firstVal && firstVal.type === "text" ? firstVal.value.match(/^\s*[:：]\s*/) : null

    if (outsideColonMatch) {
      const trimmedFirst = firstVal.type === "text" ? firstVal.value.slice(outsideColonMatch[0].length) : ""
      cleanedValueNodes = trimmedFirst
        ? [{ type: "text", value: trimmedFirst }, ...valueNodes.slice(1)]
        : valueNodes.slice(1)
    } else {
      // Also accept `**Label:** value` / `**Label：** value` where the colon sits inside <strong>
      const lastLabelChild = labelNode.children[labelNode.children.length - 1]
      if (!lastLabelChild || lastLabelChild.type !== "text") return null
      const insideColonMatch = lastLabelChild.value.match(/\s*[:：]\s*$/)
      if (!insideColonMatch) return null
      const trimmedLabel = lastLabelChild.value.slice(0, -insideColonMatch[0].length)
      labelChildren = trimmedLabel
        ? [...labelNode.children.slice(0, -1), { type: "text", value: trimmedLabel }]
        : labelNode.children.slice(0, -1)
      if (firstVal && firstVal.type === "text") {
        const trimmedFirst = firstVal.value.replace(/^\s+/, "")
        cleanedValueNodes = trimmedFirst
          ? [{ type: "text", value: trimmedFirst }, ...valueNodes.slice(1)]
          : valueNodes.slice(1)
      } else {
        cleanedValueNodes = valueNodes
      }
    }

    rows.push({
      type: "element",
      tagName: "tr",
      properties: {},
      children: [
        {
          type: "element",
          tagName: "th",
          properties: { scope: "row" },
          children: labelChildren,
        },
        {
          type: "element",
          tagName: "td",
          properties: {},
          children: cleanedValueNodes,
        },
      ],
    })
  }

  if (rows.length === 0) return null
  return {
    type: "element",
    tagName: "table",
    properties: { className: ["box-kv-table"] },
    children: [
      {
        type: "element",
        tagName: "tbody",
        properties: {},
        children: rows,
      },
    ],
  }
}

function transformCustomBoxes(root: Root): void {
  const walk = (node: Element | Root): void => {
    if (!("children" in node)) return
    for (const child of node.children) {
      if (child.type !== "element") continue
      const calloutType =
        typeof child.properties?.dataCallout === "string"
          ? child.properties.dataCallout.toLowerCase()
          : ""
      if (CUSTOM_BOX_TYPES.has(calloutType)) {
        for (const inner of child.children) {
          if (inner.type !== "element") continue
          if (elementHasClass(inner, "callout-title")) {
            for (const titlePart of inner.children) {
              if (titlePart.type !== "element") continue
              if (!elementHasClass(titlePart, "callout-title-inner")) continue
              const text = normalizeCalloutDefaultTitle(hastText(titlePart))
              if (text === normalizeCalloutDefaultTitle(calloutType)) {
                titlePart.children = []
              }
            }
          } else if (calloutType !== "zaju" && elementHasClass(inner, "callout-content")) {
            for (let i = 0; i < inner.children.length; i++) {
              const block = inner.children[i]
              if (block.type === "element" && block.tagName === "ul") {
                const table = convertKeyValueListToTable(block)
                if (table) inner.children[i] = table
              }
            }
          }
        }
      }
      walk(child)
    }
  }
  walk(root)
}

/**
 * A page's content as it is rendered: a copy of its tree with the transformers' `before`
 * transforms applied, transclusions inlined, then the page types' `treeTransforms` and the
 * transformers' `after` transforms applied.
 */
export function transformPageContent(
  cfg: GlobalConfiguration,
  slug: FullSlug,
  componentData: QuartzComponentProps,
  transforms?: TreeTransform[] | PageTreeTransforms,
): Root {
  const { before, treeTransforms, after } = Array.isArray(transforms)
    ? { before: [], treeTransforms: transforms, after: [] }
    : (transforms ?? { before: [], treeTransforms: [], after: [] })

  // make a deep copy of the tree so we don't remove the transclusion references
  // for the file cached in contentMap in build.ts
  const root = clone(componentData.tree) as Root

  // transformers' render-time transforms that need the content before it is filled in
  for (const transform of before) transform(root, slug, componentData)

  const visited = new Set<FullSlug>([slug])
  renderTranscludes(root, cfg, slug, componentData, visited)

  // Run plugin-provided tree transforms (e.g. resolving inline bases codeblocks)
  for (const transform of treeTransforms) transform(root, slug, componentData)

  // transformers' render-time transforms of the finished content (e.g. encrypting it)
  for (const transform of after) transform(root, slug, componentData)

  // Strip auto-generated default titles and convert `- **Label**: value` lists into 2-col tables
  // inside custom boxes (ocbox, taxobox, infobox, sub-box, libbox, foldbox).
  transformCustomBoxes(root)
  return root
}

export function renderPage(
  cfg: GlobalConfiguration,
  slug: FullSlug,
  componentData: QuartzComponentProps,
  components: RenderComponents,
  pageResources: StaticResources,
  transforms?: TreeTransform[] | PageTreeTransforms,
): string {
  const root = transformPageContent(cfg, slug, componentData, transforms)

  // set componentData.tree to the edited html that has transclusions rendered
  componentData.tree = root

  const {
    head: Head,
    header,
    beforeBody,
    pageBody: Content,
    afterBody,
    left,
    right,
    footer,
    frame: frameName,
    sidebars,
  } = components
  const Body = BodyConstructor()
  const frame = resolveFrame(frameName)

  const lang = componentData.fileData.frontmatter?.lang ?? cfg.locale?.split("-")[0] ?? "en"
  const direction = i18n(cfg.locale).direction ?? "ltr"
  // Under --serve the dev server serves the site below --baseDir (not baseUrl's path)
  const basePath = siteBasePath(componentData.ctx.argv, cfg.baseUrl)
  const doc = (
    <html lang={lang} dir={direction}>
      <Head {...componentData} />
      <body data-slug={slug} data-basepath={basePath}>
        {frame.css && <style dangerouslySetInnerHTML={{ __html: frame.css }} />}
        <div id="quartz-root" class="page" data-frame={frame.name}>
          <Body {...componentData}>
            {[
              frame.render({
                componentData,
                head: Head,
                header,
                beforeBody,
                pageBody: Content,
                afterBody,
                left,
                right,
                footer,
                sidebars: { left: sidebars?.left ?? "fit", right: sidebars?.right ?? "fit" },
              }),
            ]}
          </Body>
        </div>
      </body>
      {pageResources.js
        .filter((resource) => resource.loadTime === "afterDOMReady")
        .map((res) => JSResourceToScriptElement(res, true))}
      <script
        data-persist="true"
        dangerouslySetInnerHTML={{
          __html: `
          (function () {
            var mq = window.matchMedia("(max-width: 800px)");
            function getOrCreateLeftScrollArea(leftSidebar) {
              var area = leftSidebar.querySelector(":scope > .left-scroll-area");
              if (!area) {
                area = document.createElement("div");
                area.className = "left-scroll-area";
                leftSidebar.appendChild(area);
              }
              return area;
            }

            function syncMobileToc() {
              var toc = document.querySelector(".toc");
              var explorer = document.querySelector(".explorer");
              var explorerContent = explorer && explorer.querySelector(".explorer-content");
              var explorerList = explorerContent && explorerContent.querySelector(".explorer-ul");
              var leftSidebar = document.querySelector("aside.left");
              if (!explorer || !explorerContent || !explorerList || !leftSidebar) return;

              if (mq.matches) {
                // 手機版：把目錄移進探索漢堡選單（放在探索清單上方）
                if (toc && toc.parentElement !== explorerContent) {
                  explorerContent.insertBefore(toc, explorerList);
                }
                var existingArea = leftSidebar.querySelector(":scope > .left-scroll-area");
                if (existingArea && explorer.parentElement === existingArea) {
                  leftSidebar.appendChild(explorer);
                }
              } else {
                // 電腦版：站名與搜尋固定於上方，目錄與探索放進同一個可捲動區塊（無 sticky / 自動收合）
                var area = getOrCreateLeftScrollArea(leftSidebar);
                if (toc && toc.parentElement !== area) {
                  area.insertBefore(toc, area.firstChild);
                }
                if (explorer.parentElement !== area) {
                  area.appendChild(explorer);
                }
                if (toc && explorer && toc.nextElementSibling !== explorer) {
                  area.insertBefore(toc, explorer);
                }
              }
            }
            document.addEventListener("nav", syncMobileToc);
            document.addEventListener("nav", function () {
              // SPA 換頁時若沒有指定 #錨點，立即捲回頂端（避免沿用上一頁的捲動位置）
              if (!window.location.hash) {
                window.scrollTo({ top: 0, left: 0, behavior: "instant" });
              }
            });
            mq.addEventListener("change", syncMobileToc);
            if (document.readyState === "loading") {
              document.addEventListener("DOMContentLoaded", syncMobileToc);
            } else {
              syncMobileToc();
            }

            // Lightweight image lightbox (click to zoom, captions, Esc/backdrop/✕ close, SPA nav)
            var lbOverlay = null;
            var lbImg = null;
            var lbCaption = null;
            var prevOverflow = "";

            function getImageCaption(img) {
              var alt = (img.getAttribute("alt") || "").trim();
              if (alt) return alt;
              var figure = img.closest("figure");
              if (figure) {
                var figcap = figure.querySelector("figcaption");
                if (figcap && figcap.textContent.trim()) return figcap.textContent.trim();
              }
              var p = img.closest("p");
              if (p) {
                var startNode = img.closest(".image-embed") || img;
                var parts = [];
                var node = startNode.nextSibling;
                while (node) {
                  if (node.nodeType === 1 && (node.tagName === "IMG" || (node.classList && node.classList.contains("image-embed")))) break;
                  if (node.nodeType === 1 && node.tagName === "BR") {
                    parts.push(" ");
                  } else if (node.textContent) {
                    parts.push(node.textContent);
                  }
                  node = node.nextSibling;
                }
                var text = parts.join("").replace(/\s+/g, " ").trim();
                if (text) return text;
              }
              return "";
            }

            function ensureLightbox() {
              if (lbOverlay) return;
              lbOverlay = document.createElement("div");
              lbOverlay.className = "img-lightbox";
              lbOverlay.setAttribute("role", "dialog");
              lbOverlay.setAttribute("aria-modal", "true");
              lbOverlay.setAttribute("aria-label", "圖片放大檢視");
              lbOverlay.hidden = true;

              var closeBtn = document.createElement("button");
              closeBtn.type = "button";
              closeBtn.className = "img-lightbox-close";
              closeBtn.setAttribute("aria-label", "關閉");
              closeBtn.textContent = "✕";

              var inner = document.createElement("div");
              inner.className = "img-lightbox-inner";

              lbImg = document.createElement("img");
              lbImg.className = "img-lightbox-img";
              lbImg.alt = "";

              lbCaption = document.createElement("div");
              lbCaption.className = "img-lightbox-caption";

              inner.appendChild(lbImg);
              inner.appendChild(lbCaption);
              lbOverlay.appendChild(closeBtn);
              lbOverlay.appendChild(inner);
              document.body.appendChild(lbOverlay);

              closeBtn.addEventListener("click", closeLightbox);
              lbOverlay.addEventListener("click", function (e) {
                if (e.target === lbOverlay || e.target === inner) {
                  closeLightbox();
                }
              });
            }

            function openLightbox(img) {
              ensureLightbox();
              lbImg.src = img.getAttribute("data-full-src") || img.currentSrc || img.src;
              lbImg.alt = img.alt || "";
              var caption = getImageCaption(img);
              lbCaption.textContent = caption;
              lbCaption.hidden = !caption;
              prevOverflow = document.body.style.overflow;
              document.body.style.overflow = "hidden";
              lbOverlay.hidden = false;
              lbOverlay.scrollTop = 0;
            }

            function closeLightbox() {
              if (!lbOverlay || lbOverlay.hidden) return;
              lbOverlay.hidden = true;
              lbImg.removeAttribute("src");
              document.body.style.overflow = prevOverflow;
            }

            document.addEventListener("click", function (e) {
              var target = e.target;
              if (mq.matches && target && target.closest) {
                var tocLink = target.closest(".explorer-content > .toc a");
                if (tocLink) {
                  var explorer = tocLink.closest(".explorer");
                  if (explorer && !explorer.classList.contains("collapsed")) {
                    var toggleBtn = explorer.querySelector("button.mobile-explorer");
                    if (toggleBtn) toggleBtn.click();
                  }
                  return;
                }
              }
              if (!target || target.tagName !== "IMG") return;
              if (!target.closest("article")) return;
              if (target.closest("a")) return;
              if (target.classList.contains("img-lightbox-img")) return;
              openLightbox(target);
            });

            document.addEventListener("keydown", function (e) {
              if (e.key === "Escape") closeLightbox();
            });

            document.addEventListener("nav", closeLightbox);

            // SPA 換頁時，依新頁面主標題動態載入該標題用到的 Noto Serif TC 字型子集（不擋畫面）
            function ensureTitleSerifSubset() {
              var h1 = document.querySelector("h1.article-title");
              if (!h1) return;
              var raw = (h1.textContent || "").replace(/\s+/g, "");
              if (!raw) return;
              var seen = {};
              var chars = "";
              for (var i = 0; i < raw.length; i++) {
                var ch = raw[i];
                if (!seen[ch]) {
                  seen[ch] = true;
                  chars += ch;
                }
              }
              if (!chars) return;
              var href = "https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&text=" + encodeURIComponent(chars) + "&display=swap";
              var existing = document.head.querySelectorAll('link[data-title-font="true"]');
              for (var j = 0; j < existing.length; j++) {
                if (existing[j].getAttribute("href") === href) return;
              }
              var link = document.createElement("link");
              link.rel = "stylesheet";
              link.href = href;
              link.setAttribute("data-title-font", "true");
              document.head.appendChild(link);
            }
            document.addEventListener("nav", ensureTitleSerifSubset);
          })();
          `,
        }}
      />
    </html>
  )

  // the components' icons draw from the shared icon file (util/icons.ts)
  const ctx = componentData.ctx
  // offline builds link to the pages' .html files (util/offline.ts)
  const html = renderWithIconSprite(ctx.iconSprite, iconSpriteHref(ctx, slug), () =>
    isOffline(ctx.argv)
      ? withOfflineLinks(true, slug, pageSlugs(ctx), () => render(doc))
      : render(doc),
  )
  // Rewrite bundled @quartz-community/tag-page & folder-page zh-TW copy without editing node_modules/
  // and inject apple-touch-icon + non-blocking per-page Noto Serif TC subset for h1.article-title.
  const rawTitleText = String(componentData.fileData.frontmatter?.title ?? cfg.pageTitle ?? "").replace(/\s+/g, "")
  const titleSubsetChars = Array.from(new Set(Array.from(rawTitleText))).join("")
  const titleSerifHref = titleSubsetChars
    ? `https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&amp;text=${encodeURIComponent(titleSubsetChars)}&amp;display=swap`
    : ""
  const titleSerifTag = titleSerifHref
    ? `<link rel="preload" as="style" href="${titleSerifHref}" data-title-font="true" onload="this.onload=null;this.rel='stylesheet'"/><noscript><link rel="stylesheet" href="${titleSerifHref}"/></noscript>`
    : ""
  const localizedHtml = html
    .replace(/(此(?:資料夾|標籤)下有 \d+ )條筆記。/g, "$1個頁面。")
    .replace(
      /(<link rel="icon" href="([^"]*)static\/icon\.png"[^>]*\/>)/,
      `$1<meta name="theme-color" content="#284b63"/><link rel="apple-touch-icon" sizes="180x180" href="$2static/apple-touch-icon.png"/>${titleSerifTag}`,
    )
  return "<!DOCTYPE html>\n" + localizedHtml
}
