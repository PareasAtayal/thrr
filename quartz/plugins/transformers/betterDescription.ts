// 魅河百科：BetterDescription 轉換外掛
// 在內建 Description 外掛之後執行，重新產生更乾淨的分享預覽摘要（file.data.description）：
// 1. frontmatter 有寫 description: 時保留原值不動
// 2. 段落結尾有 Obsidian 區塊 ID「^desc」時，優先從該段擷取
// 3. 否則從 HTML (hast) 找出第一段真正正文（跳過非 zaju 的 callout、標題、目錄、圖說、表格、導覽連結、標語 <sup>）
// 4. 移除註腳上標、合併空白、約 120 字於標點處截斷並加「……」

import type { Root, RootContent, Element, ElementContent } from "hast"
import type { QuartzTransformerPlugin } from "../types"

const MAX_LEN = 120
const MIN_PUNCT_CUT = 40
const PUNCT_RE = /[。！？；，、.!?;,]/

function elementHasClass(node: Element, className: string): boolean {
  return ([] as unknown[]).concat(node.properties?.className ?? []).includes(className)
}

function isSupFootnoteOrCite(el: Element): boolean {
  if (el.tagName !== "sup") return false
  if (elementHasClass(el, "footnote-ref")) return true
  const hasFnRef = el.children.some(
    (c) =>
      c.type === "element" &&
      c.tagName === "a" &&
      ("dataFootnoteRef" in (c.properties ?? {}) || "data-footnote-ref" in (c.properties ?? {})),
  )
  if (hasFnRef) return true
  const text = extractPlainText(el).trim()
  if (/^\[\s*\d+\s*\]$/.test(text)) return true
  if (/來源請求|citation needed|需要來源/i.test(text)) return true
  return false
}

function extractPlainText(node: ElementContent | RootContent | Root): string {
  if (node.type === "text") return node.value
  if (node.type !== "element" && node.type !== "root") return ""
  if (node.type === "element") {
    if (node.tagName === "script" || node.tagName === "style" || node.tagName === "svg") return ""
    if (node.tagName === "rt" || node.tagName === "rp") return ""
    if (node.tagName === "br") return " "
    if (isSupFootnoteOrCite(node)) return ""
    return node.children.map(extractPlainText).join("")
  }
  return node.children.map(extractPlainText).join("")
}

function cleanAndTruncate(raw: string): string {
  let text = raw
    .replace(/\u3000+/g, " ")
    .replace(/^[＋+.\s]+/, "")
    .replace(/\s*\.\s+(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (!text) return ""
  if (text.length <= MAX_LEN) return text

  const slice = text.slice(0, MAX_LEN)
  let cutIdx = -1
  for (let i = slice.length - 1; i >= MIN_PUNCT_CUT; i--) {
    if (PUNCT_RE.test(slice[i])) {
      cutIdx = i
      break
    }
  }
  if (cutIdx !== -1) {
    return slice.slice(0, cutIdx + 1).replace(/[，、；,\s]+$/, "") + "……"
  }
  return slice.trim() + "……"
}

function isTaglineOnlySup(p: Element): boolean {
  const significant = p.children.filter((c) => !(c.type === "text" && !c.value.trim()))
  return significant.length === 1 && significant[0].type === "element" && significant[0].tagName === "sup"
}

function isNavLinksOnlyParagraph(p: Element): boolean {
  let hasLink = false
  for (const c of p.children) {
    if (c.type === "text") {
      if (c.value.trim() !== "") return false
      continue
    }
    if (c.type === "element") {
      if (c.tagName === "br") continue
      if (c.tagName === "a") {
        hasLink = true
        continue
      }
      return false
    }
  }
  return hasLink
}

function isImageOnlyParagraph(p: Element): boolean {
  let hasImg = false
  for (const c of p.children) {
    if (c.type === "text") {
      if (c.value.trim() !== "") return false
      continue
    }
    if (c.type === "element") {
      if (c.tagName === "br") continue
      if (c.tagName === "img" || elementHasClass(c, "image-embed")) {
        hasImg = true
        continue
      }
      return false
    }
  }
  return hasImg
}

function isDescBlockId(el: Element): boolean {
  const props = el.properties ?? {}
  const id = typeof props.id === "string" ? props.id.toLowerCase() : ""
  const dataBlock =
    typeof props.dataBlock === "string"
      ? props.dataBlock.toLowerCase()
      : typeof props["data-block"] === "string"
        ? String(props["data-block"]).toLowerCase()
        : ""
  if (id === "desc" || id === "^desc" || id === "block-desc" || id.endsWith("^desc")) return true
  if (dataBlock === "desc" || dataBlock === "^desc") return true
  return false
}

const SKIP_TAGS = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "hr",
  "figure",
  "figcaption",
  "img",
  "pre",
  "code",
  "script",
  "style",
  "svg",
])

function findDescAnchor(node: Element | Root): Element | null {
  if (!("children" in node)) return null
  for (const child of node.children) {
    if (child.type !== "element") continue
    if (isDescBlockId(child)) return child
    const found = findDescAnchor(child)
    if (found) return found
  }
  return null
}

function collectFirstProseParagraphs(node: Element | Root, out: string[], limit = 1): void {
  if (out.length >= limit || !("children" in node)) return
  for (const child of node.children) {
    if (out.length >= limit) return
    if (child.type !== "element") continue
    if (SKIP_TAGS.has(child.tagName)) continue
    if (elementHasClass(child, "toc")) continue
    if (elementHasClass(child, "footnotes") || "dataFootnotes" in (child.properties ?? {})) continue
    if (elementHasClass(child, "callout")) {
      const calloutType =
        typeof child.properties?.dataCallout === "string"
          ? child.properties.dataCallout.toLowerCase()
          : ""
      if (calloutType !== "zaju") continue
      collectFirstProseParagraphs(child, out, limit)
      continue
    }
    if (child.tagName === "p") {
      if (isTaglineOnlySup(child)) continue
      if (isNavLinksOnlyParagraph(child)) continue
      if (isImageOnlyParagraph(child)) continue
      const text = extractPlainText(child).replace(/^[＋+.\s\u3000]+/, "").trim()
      if (!text) continue
      out.push(text)
      continue
    }
    collectFirstProseParagraphs(child, out, limit)
  }
}

export function extractBetterDescription(tree: Root): string | null {
  const descEl = findDescAnchor(tree)
  if (descEl) {
    const raw = extractPlainText(descEl)
    const cleaned = cleanAndTruncate(raw)
    if (cleaned) return cleaned
  }
  const paragraphs: string[] = []
  collectFirstProseParagraphs(tree, paragraphs, 1)
  if (paragraphs.length === 0) return null
  const cleaned = cleanAndTruncate(paragraphs[0])
  return cleaned || null
}

export const BetterDescription: QuartzTransformerPlugin = () => {
  return {
    name: "BetterDescription",
    htmlPlugins() {
      return [
        () => (tree: Root, file) => {
          const fm = file.data.frontmatter as Record<string, unknown> | undefined
          if (typeof fm?.description === "string" && fm.description.trim() !== "") {
            return
          }
          const better = extractBetterDescription(tree)
          if (better) {
            file.data.description = better
          }
        },
      ]
    },
  }
}
