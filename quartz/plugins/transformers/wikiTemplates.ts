// 魅河百科：化石時間條（{{fossil: ... }}）與保育狀況（{{LC}} 等）Quartz 轉換外掛
// 由原型 fossil-bar.js 與 conservation-status.js 移植而成。
// 之後改年代表、色塊寬度、顏色或連結，只需改最上方的 FOSSIL_BAR / IUCN 設定物件。

import type { Root, Element, ElementContent, Text } from "hast"
import type { QuartzTransformerPlugin } from "../types"

// ============================================================
// 第一部分：化石時間條（初曲年代表）設定與函式
// ============================================================

export interface FossilPeriod {
  label: string
  name: string
  from: number | null
  to: number
  left: number
  width: number
  color: string | null
  url: string
}

export const FOSSIL_BAR: {
  width: number
  height: number
  periods: FossilPeriod[]
  minVisible: number
} = {
  width: 286,      // 整條寬度（px）
  height: 23.4,    // 色塊高度（px）
  // 每一格：標籤、名稱、初曲起點與終點（Ma）、在條上的左端與寬度（px）、顏色、連結
  // 寬度沿用現有時間條，原則是每格都塞得進標籤文字；不是按時間等比例。
  periods: [
    { label: "PreЄ", name: "前寒武紀", from: null, to: 325, left: 0,       width: 47.96,  color: null,               url: "https://zh.wikipedia.org/zh-tw/前寒武紀" },
    { label: "Є",    name: "寒武紀",   from: 325,  to: 290, left: 47.96,   width: 24.464, color: "rgb(129,170,114)", url: "https://zh.wikipedia.org/zh-tw/寒武紀" },
    { label: "O",    name: "奧陶紀",   from: 290,  to: 270, left: 72.424,  width: 18.304, color: "rgb(0,169,138)",   url: "https://zh.wikipedia.org/zh-tw/奧陶紀" },
    { label: "S",    name: "志留紀",   from: 270,  to: 250, left: 90.728,  width: 10.824, color: "rgb(166,223,197)", url: "https://zh.wikipedia.org/zh-tw/志留紀" },
    { label: "D",    name: "泥盆紀",   from: 250,  to: 216, left: 101.552, width: 26.532, color: "rgb(221,150,81)",  url: "https://zh.wikipedia.org/zh-tw/泥盆紀" },
    { label: "C",    name: "石炭紀",   from: 216,  to: 166, left: 128.084, width: 26.4,   color: "rgb(63,174,173)",  url: "https://zh.wikipedia.org/zh-tw/石炭紀" },
    { label: "P",    name: "二疊紀",   from: 166,  to: 135, left: 154.484, width: 20.679, color: "rgb(247,88,60)",   url: "https://zh.wikipedia.org/zh-tw/二疊紀" },
    { label: "T",    name: "三疊紀",   from: 135,  to: 110, left: 175.163, width: 22.265, color: "rgb(153,78,150)",  url: "https://zh.wikipedia.org/zh-tw/三疊紀" },
    { label: "J",    name: "侏羅紀",   from: 110,  to: 71,  left: 197.428, width: 24.772, color: "rgb(0,187,231)",   url: "https://zh.wikipedia.org/zh-tw/侏羅紀" },
    { label: "K",    name: "白堊紀",   from: 71,   to: 28,  left: 222.2,   width: 34.76,  color: "rgb(111,200,107)", url: "https://zh.wikipedia.org/zh-tw/白堊紀" },
    { label: "Pg",   name: "古近紀",   from: 28,   to: 9,   left: 256.96,  width: 18.907, color: "rgb(254,161,99)",  url: "https://zh.wikipedia.org/zh-tw/古近紀" },
    { label: "N",    name: "新近紀",   from: 9,    to: 0,   left: 275.867, width: 10.133, color: "rgb(254,221,45)",  url: "https://zh.wikipedia.org/zh-tw/新近紀" },
  ],
  minVisible: 2,   // 確定範圍窄於這個寬度（px）時，改畫 ▼
}

export interface ParsedFossil {
  unsure: [number, number][]
  sure: [number, number][]
  points: number[]
}

// 年代（Ma）→ 條上的位置（px）
export function maToX(ma: number): number {
  const ps = FOSSIL_BAR.periods
  if (ma >= (ps[1].from ?? 325)) return 0
  if (ma <= 0) return FOSSIL_BAR.width
  for (const p of ps) {
    if (p.from === null) continue
    if (ma <= p.from && ma >= p.to) {
      return p.left + ((p.from - ma) / (p.from - p.to)) * p.width
    }
  }
  return FOSSIL_BAR.width
}

// 解析 {{fossil: 不確定 / 確定 / 單點 }}
export function parseFossil(text: string): ParsedFossil | null {
  const m = text.match(/^\s*\{\{\s*fossil\s*:(.*)\}\}\s*$/s)
  if (!m) return null
  const parts = m[1].split("/").map((s) => s.trim())
  if (parts.length > 3) return null
  while (parts.length < 3) parts.push("")
  const parseRanges = (s: string): [number, number][] => {
    if (!s) return []
    return s.split(",").map((r) => {
      const mm = r.trim().match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/)
      if (!mm) throw new Error("bad range")
      const a = parseFloat(mm[1])
      const b = parseFloat(mm[2])
      return [Math.max(a, b), Math.min(a, b)]
    })
  }
  try {
    const unsure = parseRanges(parts[0])
    const sure = parseRanges(parts[1])
    const points = parts[2]
      ? parts[2].split(",").map((p) => {
          const v = p.trim()
          if (!/^\d+(?:\.\d+)?$/.test(v)) throw new Error("bad point")
          return parseFloat(v)
        })
      : []
    return { unsure, sure, points }
  } catch {
    return null
  }
}

// ============================================================
// 第二部分：保育狀況（IUCN）設定
// ============================================================

export interface IucnCodeInfo {
  name: string
  url: string
  color: string
  text: string
}

export const IUCN: {
  version: string
  versionUrl: string
  scale: string[]
  groups: { label: string; from: string; to: string }[]
  codes: Record<string, IucnCodeInfo>
} = {
  version: "IUCN 3.1",
  versionUrl: "https://zh.wikipedia.org/zh-tw/國際自然保護聯盟瀕危物種紅色名錄",
  scale: ["EX", "EW", "CR", "EN", "VU", "NT", "LC"],
  groups: [
    { label: "滅絕", from: "EX", to: "EW" },
    { label: "受威脅", from: "CR", to: "VU" },
    { label: "低危", from: "NT", to: "LC" },
  ],
  codes: {
    EX: { name: "滅絕", url: "https://zh.wikipedia.org/zh-tw/滅絕", color: "#000000", text: "#ff4d4d" },
    EW: { name: "野外滅絕", url: "https://zh.wikipedia.org/zh-tw/野外滅絕", color: "#542344", text: "#ffffff" },
    CR: { name: "極危", url: "https://zh.wikipedia.org/zh-tw/極危物種", color: "#d81e05", text: "#ffffff" },
    EN: { name: "瀕危", url: "https://zh.wikipedia.org/zh-tw/瀕危物種", color: "#fc7f3f", text: "#000000" },
    VU: { name: "易危", url: "https://zh.wikipedia.org/zh-tw/易危物種", color: "#f9e814", text: "#000000" },
    NT: { name: "近危", url: "https://zh.wikipedia.org/zh-tw/近危物種", color: "#cce226", text: "#000000" },
    LC: { name: "無危", url: "https://zh.wikipedia.org/zh-tw/無危物種", color: "#60c659", text: "#000000" },
    DD: { name: "資料缺乏", url: "https://zh.wikipedia.org/zh-tw/數據缺乏", color: "#d1d1c6", text: "#000000" },
    NE: { name: "未評估", url: "https://zh.wikipedia.org/zh-tw/未評估", color: "#ffffff", text: "#000000" },
  },
}

// ============================================================
// HAST 節點建構輔助函式（零外部依賴）
// ============================================================

function el(
  tagName: string,
  properties: Record<string, string | number | string[] | undefined>,
  children: ElementContent[] = [],
): Element {
  return { type: "element", tagName, properties, children }
}

function txt(value: string): Text {
  return { type: "text", value }
}

function fmt(n: number): string {
  return n.toFixed(3)
}

function buildFossilBarNode(data: ParsedFossil): Element {
  const W = FOSSIL_BAR.width
  const H = FOSSIL_BAR.height

  const cells: Element[] = FOSSIL_BAR.periods.map((p) => {
    const bg = p.color
      ? `background-color:${p.color};`
      : `background-image:linear-gradient(to right, rgba(255,255,255,1), rgba(254,217,106,1) 85%);`
    const range = p.from === null ? `${p.to} Ma 以前` : `${p.from}–${p.to} Ma`
    const align = p.color
      ? "text-align:center;"
      : "text-align:left;padding-left:5px;box-sizing:border-box;"
    return el(
      "div",
      {
        title: `${p.name} ${range}`,
        style: `position:absolute;height:100%;left:${fmt(p.left)}px;width:${fmt(p.width)}px;${bg}${align}`,
      },
      [el("a", { href: p.url, style: "color:blue;text-decoration:none;" }, [txt(p.label)])],
    )
  })

  const bars: Element[] = []
  for (const [a, b] of data.unsure) {
    const x1 = maToX(a)
    const x2 = maToX(b)
    const w = Math.max(x2 - x1, FOSSIL_BAR.minVisible)
    bars.push(
      el("div", {
        title: `不確定：${a}–${b} Ma`,
        style: `position:absolute;height:10.3px;left:${fmt(x1)}px;width:${fmt(w)}px;background-color:#360;opacity:0.42;`,
      }),
    )
  }

  const arrows: { x: number; title: string }[] = []
  for (const [a, b] of data.sure) {
    const x1 = maToX(a)
    const x2 = maToX(b)
    if (x2 - x1 < FOSSIL_BAR.minVisible) {
      arrows.push({ x: (x1 + x2) / 2, title: `${a}–${b} Ma` })
      continue
    }
    bars.push(
      el("div", {
        title: `${a}–${b} Ma`,
        style: `position:absolute;height:10.3px;left:${fmt(x1)}px;width:${fmt(x2 - x1)}px;background-color:#360;`,
      }),
    )
    bars.push(
      el("div", {
        style: `position:absolute;height:7.3px;top:1.3px;left:${fmt(x1 + 1)}px;width:${fmt(Math.max(x2 - x1 - 2, 0))}px;background-color:#6c3;`,
      }),
    )
  }
  for (const p of data.points) {
    arrows.push({ x: maToX(p), title: `${p} Ma` })
  }

  const arrowNodes: Element[] = arrows.map((a) =>
    el(
      "div",
      {
        title: a.title,
        style: `position:absolute;left:${fmt(a.x - 6)}px;top:-15px;width:12px;text-align:center;font-size:12px;line-height:12px;color:currentColor;`,
      },
      [txt("▼")],
    ),
  )

  return el(
    "div",
    { className: ["fossil-bar"], style: `margin:16px auto 6px;width:${W}px;max-width:100%;` },
    [
      el(
        "div",
        {
          style: `clear:both;width:${W}px;height:${H}px;overflow:visible;white-space:nowrap;border:1px #666;border-style:solid none;position:relative;z-index:0;font-size:97%;line-height:${H}px;font-family:sans-serif;`,
        },
        [
          ...cells,
          el("div", {
            style: `position:absolute;height:100%;background-color:#666;width:1.3px;left:${fmt(W - 1.3)}px;`,
          }),
          ...arrowNodes,
          el(
            "div",
            {
              style: `margin:0 auto;line-height:0;width:${W}px;height:8px;position:relative;top:-4px;z-index:100;`,
            },
            bars,
          ),
        ],
      ),
    ],
  )
}

function buildFossilErrorNode(): Element {
  return el(
    "span",
    { className: ["fossil-error"], style: "color:#d33;font-size:85%;" },
    [txt("fossil 模板格式錯誤")],
  )
}

function buildStatusSvgNode(code: string): Element {
  const info = IUCN.codes[code]
  const R = 12
  const inScale = IUCN.scale.includes(code)

  if (!inScale) {
    return el(
      "svg",
      {
        className: ["iucn-status"],
        viewBox: "0 0 40 40",
        width: "40",
        height: "40",
        role: "img",
        ariaLabel: info.name,
        style: "font-family:sans-serif;",
      },
      [
        el("circle", {
          cx: "20",
          cy: "20",
          r: String(R + 2),
          fill: info.color,
          stroke: "currentColor",
          "stroke-width": "1.5",
        }),
        el(
          "text",
          {
            x: "20",
            y: "23.5",
            "font-size": "10",
            "font-weight": "bold",
            "text-anchor": "middle",
            fill: info.text,
          },
          [txt(code)],
        ),
      ],
    )
  }

  const W = 230
  const gap = (W - 2 * R - 4) / 6
  const cy = 38
  const x0 = R + 2
  const xs = IUCN.scale.map((_, i) => x0 + i * gap)
  const xOf = (c: string) => xs[IUCN.scale.indexOf(c)]

  const children: Element[] = []
  for (const g of IUCN.groups) {
    const a = xOf(g.from) - R
    const b = xOf(g.to) + R
    const mid = (a + b) / 2
    children.push(
      el(
        "text",
        {
          x: String(mid),
          y: "10",
          "font-size": "10",
          "text-anchor": "middle",
          fill: "currentColor",
        },
        [txt(g.label)],
      ),
    )
    children.push(
      el("path", {
        d: `M${a} 19 V15 H${b} V19`,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1",
        opacity: "0.6",
      }),
    )
  }

  children.push(
    el("line", {
      x1: String(xs[0]),
      y1: String(cy),
      x2: String(xs[6]),
      y2: String(cy),
      stroke: "currentColor",
      "stroke-width": "1",
      opacity: "0.4",
    }),
  )

  IUCN.scale.forEach((c, i) => {
    const on = c === code
    const item = IUCN.codes[c]
    if (on) {
      children.push(
        el("circle", {
          cx: String(xs[i]),
          cy: String(cy),
          r: String(R),
          fill: item.color,
          stroke: "currentColor",
          "stroke-width": "1.5",
        }),
      )
      children.push(
        el(
          "text",
          {
            x: String(xs[i]),
            y: String(cy + 3.5),
            "font-size": "10",
            "font-weight": "bold",
            "text-anchor": "middle",
            fill: item.text,
          },
          [txt(c)],
        ),
      )
    } else {
      children.push(
        el("circle", {
          cx: String(xs[i]),
          cy: String(cy),
          r: String(R),
          fill: "var(--light, #fff)",
          stroke: "currentColor",
          "stroke-width": "1",
          opacity: "0.9",
        }),
      )
      children.push(
        el(
          "text",
          {
            x: String(xs[i]),
            y: String(cy + 3.5),
            "font-size": "10",
            "text-anchor": "middle",
            fill: "currentColor",
            opacity: "0.45",
          },
          [txt(c)],
        ),
      )
    }
  })

  return el(
    "svg",
    {
      className: ["iucn-status"],
      viewBox: `0 0 ${W} 56`,
      width: String(W),
      height: "56",
      role: "img",
      ariaLabel: info.name,
      style: "max-width:100%;color:inherit;font-family:sans-serif;",
    },
    children,
  )
}

function buildConservationNode(code: string): Element {
  const info = IUCN.codes[code]
  return el("div", { className: ["iucn-field"], style: "text-align:center;" }, [
    el("div", {}, [buildStatusSvgNode(code)]),
    el("div", { style: "font-size:90%;" }, [
      el("a", { href: info.url }, [txt(info.name)]),
      txt("（"),
      el("a", { href: IUCN.versionUrl, style: "font-size:90%;" }, [txt(IUCN.version)]),
      txt("）"),
    ]),
  ])
}

function buildConservationErrorNode(): Element {
  return el(
    "span",
    { className: ["iucn-error"], style: "color:#d33;font-size:85%;" },
    [txt("保育狀況代碼錯誤")],
  )
}

// ============================================================
// HAST 轉換外掛：跳過 <pre> / <code>，於原位置輸出化石時間條與保育狀況
// ============================================================

const TEMPLATE_RE = /\{\{\s*(fossil\s*:[^}]*|[A-Za-z]{2})\s*\}\}/g
const SKIP_TAGS = new Set(["pre", "code", "script", "style"])

function replaceTemplatesInNode(node: Element | Root): void {
  if (!("children" in node)) return
  const nextChildren: ElementContent[] = []

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]

    if (child.type === "element") {
      if (SKIP_TAGS.has(child.tagName)) {
        nextChildren.push(child)
        continue
      }
      replaceTemplatesInNode(child)
      nextChildren.push(child)
      continue
    }

    if (child.type === "text" && child.value.includes("{{")) {
      const value = child.value
      let lastIndex = 0
      let matched = false
      let insertedBlock = false
      TEMPLATE_RE.lastIndex = 0

      let m: RegExpExecArray | null
      while ((m = TEMPLATE_RE.exec(value)) !== null) {
        matched = true
        if (m.index > lastIndex) {
          nextChildren.push(txt(value.slice(lastIndex, m.index)))
        }
        const raw = m[0]
        const inner = m[1]
        if (/^fossil\s*:/i.test(inner)) {
          const parsed = parseFossil(raw)
          if (parsed) {
            nextChildren.push(buildFossilBarNode(parsed))
            insertedBlock = true
          } else {
            nextChildren.push(buildFossilErrorNode())
          }
        } else {
          const code = inner.trim().toUpperCase()
          if (IUCN.codes[code]) {
            nextChildren.push(buildConservationNode(code))
            insertedBlock = true
          } else {
            nextChildren.push(buildConservationErrorNode())
          }
        }
        lastIndex = m.index + raw.length
      }

      if (!matched) {
        nextChildren.push(child)
        continue
      }
      if (lastIndex < value.length) {
        const rest = insertedBlock ? value.slice(lastIndex).replace(/^\s+/, "") : value.slice(lastIndex)
        if (rest) nextChildren.push(txt(rest))
      }
      // 區塊元素（fossil-bar / iucn-field）本身會換行，移除緊接著的 <br> 避免多出空白行
      if (insertedBlock && i + 1 < node.children.length) {
        const nextSibling = node.children[i + 1]
        if (nextSibling.type === "element" && nextSibling.tagName === "br") {
          i++
        }
      }
      continue
    }

    nextChildren.push(child)
  }

  node.children = nextChildren
}

function hastPlainText(node: ElementContent): string {
  if (node.type === "text") return node.value
  if (node.type === "element") {
    const props = node.properties ?? {}
    if ("dataFootnoteBackref" in props || "data-footnote-backref" in props) return ""
    if (node.tagName === "br") return " "
    return node.children.map(hastPlainText).join("")
  }
  return ""
}

// 註解連結（[^1]）停用整頁預覽（data-no-popover="true"），改用純文字 title 提示顯示該則註解內容
function convertFootnotePopoversToPlainText(root: Root): void {
  const footnotes = new Map<string, string>()

  const collect = (node: Element | Root): void => {
    if (!("children" in node)) return
    for (const child of node.children) {
      if (child.type !== "element") continue
      const props = child.properties ?? {}
      const id =
        typeof props.id === "string"
          ? props.id
          : typeof props.dataFootnoteId === "string"
            ? props.dataFootnoteId
            : ""
      if (child.tagName === "li" && id.startsWith("user-content-fn-")) {
        const text = hastPlainText(child).replace(/\s+/g, " ").trim()
        if (text) footnotes.set(id, text)
      }
      collect(child)
    }
  }

  const apply = (node: Element | Root): void => {
    if (!("children" in node)) return
    for (const child of node.children) {
      if (child.type !== "element") continue
      if (child.tagName === "a") {
        const props = child.properties ?? {}
        const isRef = "dataFootnoteRef" in props || "data-footnote-ref" in props
        const isBackref = "dataFootnoteBackref" in props || "data-footnote-backref" in props
        if (isRef || isBackref) {
          props.dataNoPopover = "true"
          if (isRef && typeof props.href === "string" && props.href.startsWith("#")) {
            const targetId = props.href.slice(1)
            const noteText = footnotes.get(targetId)
            if (noteText) props.dataFootnotePreview = noteText
          }
          child.properties = props
        }
      }
      apply(child)
    }
  }

  collect(root)
  apply(root)
}

// 長句 <ruby>（含標點或底文超過 10 字）加上 class="ruby-long"，讓它在 box 或正文內可正常換行，不影響短詞注音
const LONG_RUBY_PUNCT_RE = /[，。！？；：、,.!?;:]/

function markLongRuby(root: Root): void {
  const walk = (node: Element | Root): void => {
    if (!("children" in node)) return
    for (const child of node.children) {
      if (child.type !== "element") continue
      if (child.tagName === "ruby") {
        let baseText = ""
        for (const part of child.children) {
          if (part.type === "element" && (part.tagName === "rt" || part.tagName === "rp")) continue
          baseText += hastPlainText(part)
        }
        const trimmed = baseText.trim()
        if (trimmed.length > 10 || LONG_RUBY_PUNCT_RE.test(trimmed)) {
          const props = child.properties ?? {}
          const classes = ([] as unknown[]).concat(props.className ?? []).map(String)
          if (!classes.includes("ruby-long")) {
            props.className = [...classes, "ruby-long"]
            child.properties = props
          }
        }
      }
      walk(child)
    }
  }
  walk(root)
}

export const WikiTemplates: QuartzTransformerPlugin = () => {
  return {
    name: "WikiTemplates",
    htmlPlugins() {
      return [
        () => (tree: Root) => {
          replaceTemplatesInNode(tree)
          convertFootnotePopoversToPlainText(tree)
          markLongRuby(tree)
        },
      ]
    },
  }
}
