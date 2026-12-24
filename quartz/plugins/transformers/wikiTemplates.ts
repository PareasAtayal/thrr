// 魅河百科：化石時間條（{{fossil: ... }}）、地質年代導航框（{{geotime}} / {{geotime: ...}}）、
// 年代表完整表格與保育狀況（{{LC}} 等）Quartz 轉換外掛。
// 地質年代資料統一來自 geologyData.ts 讀取的 content/geography/geology/初曲地質年代表.md。

import type { Root, Element, ElementContent, Text } from "hast"
import type { QuartzTransformerPlugin } from "../types"
import {
  FOSSIL_BAR_CONFIG,
  GEOLOGY_PAGE_SLUG,
  loadGeologyDataset,
  maToBarX,
  resolveGeoLinkInfo,
  type GeoNode,
} from "../geologyData"

// ============================================================
// 第一部分：化石時間條（從單一資料來源動態計算寬度）
// ============================================================

export interface ParsedFossil {
  unsure: [number, number][]
  sure: [number, number][]
  points: number[]
}

// 供外部參考或相容匯出：實際寬度與顏色皆由資料檔動態產生
export const FOSSIL_BAR = FOSSIL_BAR_CONFIG

// 年代（Ma）→ 條上的位置（px）
export function maToX(ma: number): number {
  const ds = loadGeologyDataset()
  return maToBarX(ma, ds.fossilPeriods)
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

function buildFossilBarNode(
  data: ParsedFossil,
  fromSlug?: string,
  allSlugs: string[] = [],
): Element {
  const ds = loadGeologyDataset()
  const periods = ds.fossilPeriods
  const W = FOSSIL_BAR_CONFIG.width
  const H = FOSSIL_BAR_CONFIG.height

  const cells: Element[] = periods.map((p) => {
    const bg = p.isPrecambrian || !p.color
      ? `background-image:linear-gradient(to right, rgba(255,255,255,1), rgba(254,217,106,1) 85%);`
      : `background-color:${p.color};`
    const range = p.from === null ? `${p.to} Ma 以前` : `${p.from}–${p.to} Ma`
    const align = p.isPrecambrian
      ? "text-align:left;padding-left:5px;box-sizing:border-box;"
      : "text-align:center;"
    const linkInfo = resolveGeoLinkInfo(p.name, p.link, fromSlug, allSlugs)
    let labelNode: ElementContent = txt(p.abbr)
    if (linkInfo) {
      const aProps: Record<string, unknown> = {
        href: linkInfo.href,
        style: "text-decoration:none;",
      }
      if (linkInfo.isInternal) {
        aProps.className = linkInfo.isBroken ? ["internal", "broken"] : ["internal"]
        if (linkInfo.slug) aProps["data-slug"] = linkInfo.slug
      }
      labelNode = el("a", aProps, [txt(p.abbr)])
    }
    return el(
      "div",
      {
        title: `${p.name} ${range}`,
        style: `position:absolute;height:100%;left:${fmt(p.left)}px;width:${fmt(p.width)}px;${bg}${align}`,
      },
      [labelNode],
    )
  })

  const bars: Element[] = []
  for (const [a, b] of data.unsure) {
    const x1 = maToBarX(a, periods)
    const x2 = maToBarX(b, periods)
    const w = Math.max(x2 - x1, FOSSIL_BAR_CONFIG.minVisible)
    bars.push(
      el("div", {
        title: `不確定：${a}–${b} Ma`,
        style: `position:absolute;height:10.3px;left:${fmt(x1)}px;width:${fmt(w)}px;background-color:#360;opacity:0.42;`,
      }),
    )
  }

  const arrows: { x: number; title: string }[] = []
  for (const [a, b] of data.sure) {
    const x1 = maToBarX(a, periods)
    const x2 = maToBarX(b, periods)
    if (x2 - x1 < FOSSIL_BAR_CONFIG.minVisible) {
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
    arrows.push({ x: maToBarX(p, periods), title: `${p} Ma` })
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
// 第二部分：地質年代導航框（{{geotime}} / {{geotime: 白堊紀}}）與完整年代表
// ============================================================

function geoLinkEl(node: GeoNode, fromSlug?: string, allSlugs: string[] = []): ElementContent {
  const info = resolveGeoLinkInfo(node.name, node.link, fromSlug, allSlugs)
  if (!info) return txt(node.name)
  const props: Record<string, unknown> = { href: info.href }
  if (info.isInternal) {
    props.className = info.isBroken ? ["internal", "broken"] : ["internal"]
    if (info.slug) props["data-slug"] = info.slug
  }
  return el("a", props, [txt(node.name)])
}

function getAncestors(node: GeoNode | null): Set<GeoNode> {
  const set = new Set<GeoNode>()
  let cur = node?.parent ?? null
  while (cur) {
    set.add(cur)
    cur = cur.parent
  }
  return set
}

function countNavRows(node: GeoNode): number {
  // 表格目前只排到「世」（level 3），避免未來在「世」底下新增「期」時 rowspan 算錯
  if (node.level >= 3 || node.children.length === 0) return 1
  return node.children.reduce((acc, ch) => acc + countNavRows(ch), 0)
}

function cellHighlightClasses(node: GeoNode, current: GeoNode | null, ancestors: Set<GeoNode>): string[] {
  const cls: string[] = []
  if (current && node === current) cls.push("is-current")
  else if (ancestors.has(node)) cls.push("is-ancestor")
  return cls
}

function tdNode(
  node: GeoNode,
  fromSlug: string | undefined,
  opts: {
    rowSpan?: number
    colSpan?: number
    current: GeoNode | null
    ancestors: Set<GeoNode>
    fallbackBg?: string
    allSlugs?: string[]
    extraClasses?: string[]
  },
): Element {
  const cls = [...cellHighlightClasses(node, opts.current, opts.ancestors), ...(opts.extraClasses ?? [])]
  const bg = node.color ?? opts.fallbackBg ?? "#f5f5f5"
  const props: Record<string, unknown> = {
    style: `background-color:${bg};`,
  }
  if (cls.length > 0) props.className = cls
  if (opts.rowSpan && opts.rowSpan > 1) props.rowSpan = opts.rowSpan
  if (opts.colSpan && opts.colSpan > 1) props.colSpan = opts.colSpan
  return el("td", props, [geoLinkEl(node, fromSlug, opts.allSlugs)])
}

interface NavLeafRow {
  root: GeoNode
  era: GeoNode | null
  period: GeoNode | null
  epoch: GeoNode | null
  stage: GeoNode | null
}

function rowMatchesNode(row: NavLeafRow, target: GeoNode): boolean {
  return (
    row.root === target ||
    row.era === target ||
    row.period === target ||
    row.epoch === target ||
    row.stage === target
  )
}

function flattenNavRows(roots: GeoNode[]): NavLeafRow[] {
  const out: NavLeafRow[] = []
  for (const root of roots) {
    if (root.children.length === 0) {
      out.push({ root, era: null, period: null, epoch: null, stage: null })
      continue
    }
    for (const era of root.children) {
      if (era.children.length === 0) {
        out.push({ root, era, period: null, epoch: null, stage: null })
        continue
      }
      for (const period of era.children) {
        if (period.children.length === 0) {
          out.push({ root, era, period, epoch: null, stage: null })
          continue
        }
        for (const epoch of period.children) {
          if (epoch.children.length === 0) {
            out.push({ root, era, period, epoch, stage: null })
            continue
          }
          for (const stage of epoch.children) {
            out.push({ root, era, period, epoch, stage })
          }
        }
      }
    }
  }
  return out
}

function collectOrderedPeriods(roots: GeoNode[]): GeoNode[] {
  const out: GeoNode[] = []
  for (const root of roots) {
    if (root.children.length === 0) {
      out.push(root)
      continue
    }
    for (const era of root.children) {
      if (era.children.length === 0) continue
      for (const period of era.children) {
        out.push(period)
      }
    }
  }
  return out
}

function buildNeighborPeriodRow(
  node: GeoNode,
  fromSlug: string | undefined,
  allSlugs: string[] = [],
  hasStage = false,
): Element {
  const eraColor = node.parent?.color ?? node.color ?? "#f5f5f5"
  const periodColor = node.color ?? eraColor
  return el("tr", { className: ["geotime-neighbor-row"] }, [
    el("td", {
      className: ["geotime-v", "geotime-neighbor-era"],
      style: `background-color:${eraColor};`,
      title: node.parent?.name,
    }, []),
    el("td", {
      colSpan: hasStage ? 3 : 2,
      className: ["geotime-neighbor"],
      style: `background-color:${periodColor};`,
    }, [geoLinkEl(node, fromSlug, allSlugs)]),
  ])
}

// 支援語法：
//   {{geotime}}                       → 完整表格
//   {{geotime: 白堊紀}}               → 只顯示白堊紀（含所屬代／紀與子層世），上下各附相鄰的紀
//   {{geotime: 侏羅紀-新近紀}}         → 只顯示指定區間（順序不限）
//   {{geotime: 侏羅紀-新近紀|白堊紀}}  → 顯示區間並標亮指定時代
export function buildGeotimeNavbox(
  activeRaw?: string,
  fromSlug?: string,
  allSlugs: string[] = [],
): Element {
  const ds = loadGeologyDataset()
  const raw = activeRaw?.trim() ?? ""
  const pipeIdx = raw.indexOf("|")
  const specPart = (pipeIdx === -1 ? raw : raw.slice(0, pipeIdx)).trim()
  const highlightPart = pipeIdx === -1 ? "" : raw.slice(pipeIdx + 1).trim()

  const allLeafRows = flattenNavRows(ds.roots)
  let selectedRows = allLeafRows
  let singlePeriodTarget: GeoNode | null = null

  if (specPart) {
    const dashParts = specPart.split(/\s*[-–—]\s*/).filter(Boolean)
    if (dashParts.length === 2) {
      const aNode = ds.byNameOrAlias.get(dashParts[0]) ?? null
      const bNode = ds.byNameOrAlias.get(dashParts[1]) ?? null
      if (!aNode || !bNode) {
        console.warn(`[Geology] {{geotime: ${raw}}} 找不到對應的區間端點（含 aliases）`)
      } else {
        let minIdx = allLeafRows.length
        let maxIdx = -1
        for (let i = 0; i < allLeafRows.length; i++) {
          if (rowMatchesNode(allLeafRows[i], aNode) || rowMatchesNode(allLeafRows[i], bNode)) {
            if (i < minIdx) minIdx = i
            if (i > maxIdx) maxIdx = i
          }
        }
        if (maxIdx >= minIdx) {
          selectedRows = allLeafRows.slice(minIdx, maxIdx + 1)
        }
      }
    } else if (dashParts.length === 1) {
      const target = ds.byNameOrAlias.get(dashParts[0]) ?? null
      if (!target) {
        console.warn(`[Geology] {{geotime: ${raw}}} 找不到對應的地質年代（含 aliases）`)
      } else {
        selectedRows = allLeafRows.filter((r) => rowMatchesNode(r, target))
        if (target.level === 2 || (target.level === 0 && target.children.length === 0)) {
          singlePeriodTarget = target
        }
      }
    } else {
      console.warn(`[Geology] {{geotime: ${raw}}} 格式無法辨識`)
    }
  }

  const current = highlightPart ? ds.byNameOrAlias.get(highlightPart) ?? null : null
  if (highlightPart && !current) {
    console.warn(`[Geology] {{geotime: ${raw}}} 找不到標亮對象「${highlightPart}」（含 aliases）`)
  }
  const ancestors = getAncestors(current)
  const hasStage = selectedRows.some((r) => r.stage !== null)

  // 動態計算目前區間內每層的 rowspan，確保任何範圍裁切都對齊
  const rows: Element[] = []

  // 單一指定「紀」時，上下各加一條相鄰的紀（參考維基百科地質時間表）
  let prevNeighbor: GeoNode | null = null
  let nextNeighbor: GeoNode | null = null
  if (singlePeriodTarget) {
    const orderedPeriods = collectOrderedPeriods(ds.roots)
    const idx = orderedPeriods.indexOf(singlePeriodTarget)
    if (idx > 0) prevNeighbor = orderedPeriods[idx - 1]
    if (idx >= 0 && idx < orderedPeriods.length - 1) nextNeighbor = orderedPeriods[idx + 1]
  }
  if (prevNeighbor) {
    rows.push(buildNeighborPeriodRow(prevNeighbor, fromSlug, allSlugs, hasStage))
  }

  let i = 0
  while (i < selectedRows.length) {
    const r = selectedRows[i]
    if (!r.era) {
      // 前寒武紀等頂層無細分項目：紀、世（與期）欄分別顯示「-」
      const cls = [...cellHighlightClasses(r.root, current, ancestors), "geotime-v"]
      const bg = r.root.color ?? "#f5f5f5"
      const trCells: Element[] = [
        el("td", { className: cls, style: `background-color:${bg};` }, [geoLinkEl(r.root, fromSlug, allSlugs)]),
        el("td", { className: ["geotime-tbd", "geotime-period"], style: `background-color:${bg};` }, [txt("-")]),
        el("td", { className: hasStage ? ["geotime-tbd", "geotime-epoch"] : ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]),
      ]
      if (hasStage) {
        trCells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]))
      }
      rows.push(el("tr", {}, trCells))
      i++
      continue
    }

    const cells: Element[] = []
    const prev = i > 0 ? selectedRows[i - 1] : null
    if (!prev || prev.era !== r.era) {
      let eraSpan = 1
      while (i + eraSpan < selectedRows.length && selectedRows[i + eraSpan].era === r.era) {
        eraSpan++
      }
      cells.push(tdNode(r.era, fromSlug, { rowSpan: eraSpan, current, ancestors, allSlugs, extraClasses: ["geotime-v"] }))
    }

    if (!r.period) {
      const bg = r.era.color ?? "#f5f5f5"
      cells.push(el("td", { className: ["geotime-tbd", "geotime-period"], style: `background-color:${bg};` }, [txt("-")]))
      cells.push(el("td", { className: hasStage ? ["geotime-tbd", "geotime-epoch"] : ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]))
      if (hasStage) {
        cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]))
      }
      rows.push(el("tr", {}, cells))
      i++
      continue
    }

    if (!prev || prev.period !== r.period) {
      let periodSpan = 1
      while (i + periodSpan < selectedRows.length && selectedRows[i + periodSpan].period === r.period) {
        periodSpan++
      }
      cells.push(
        tdNode(r.period, fromSlug, {
          rowSpan: periodSpan,
          current,
          ancestors,
          fallbackBg: r.era.color,
          allSlugs,
          extraClasses: ["geotime-period"],
        }),
      )
    }

    if (!r.epoch) {
      const bg = r.period.color ?? r.era.color ?? "#f5f5f5"
      cells.push(el("td", { className: hasStage ? ["geotime-tbd", "geotime-epoch"] : ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]))
      if (hasStage) {
        cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]))
      }
    } else {
      if (!prev || prev.epoch !== r.epoch) {
        let epochSpan = 1
        while (i + epochSpan < selectedRows.length && selectedRows[i + epochSpan].epoch === r.epoch) {
          epochSpan++
        }
        cells.push(
          tdNode(r.epoch, fromSlug, {
            rowSpan: epochSpan,
            current,
            ancestors,
            fallbackBg: r.period.color ?? r.era.color,
            allSlugs,
            extraClasses: hasStage ? ["geotime-epoch"] : undefined,
          }),
        )
      }
      if (hasStage) {
        if (!r.stage) {
          const bg = r.epoch.color ?? r.period.color ?? r.era.color ?? "#f5f5f5"
          cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${bg};` }, [txt("-")]))
        } else {
          cells.push(
            tdNode(r.stage, fromSlug, {
              current,
              ancestors,
              fallbackBg: r.epoch.color ?? r.period.color ?? r.era.color,
              allSlugs,
            }),
          )
        }
      }
    }
    rows.push(el("tr", {}, cells))
    i++
  }

  if (nextNeighbor) {
    rows.push(buildNeighborPeriodRow(nextNeighbor, fromSlug, allSlugs, hasStage))
  }

  const colNodes: Element[] = [
    el("col", { style: "width:1.45rem;" }),
    el("col", { style: "width:3.6rem;" }),
  ]
  if (hasStage) {
    colNodes.push(el("col", { style: "width:3.6rem;" }))
  }
  colNodes.push(el("col", {}))

  return el("div", { className: ["geotime-navbox", "geotime-table-wrap"] }, [
    el("table", { className: hasStage ? ["geotime-navbox-table", "has-stage"] : ["geotime-navbox-table"] }, [
      el("colgroup", {}, colNodes),
      el("tbody", {}, rows),
    ]),
  ])
}

export function buildGeologyFullTable(fromSlug?: string, allSlugs: string[] = []): Element {
  const ds = loadGeologyDataset()
  const allRows = flattenNavRows(ds.roots)
  const hasStage = allRows.some((r) => r.stage !== null)
  const rows: Element[] = []

  let i = 0
  while (i < allRows.length) {
    const r = allRows[i]
    const prev = i > 0 ? allRows[i - 1] : null
    const cells: Element[] = []
    const eonBg = r.root.color ?? "#f5f5f5"

    if (!prev || prev.root !== r.root) {
      let rootSpan = 1
      while (i + rootSpan < allRows.length && allRows[i + rootSpan].root === r.root) rootSpan++
      cells.push(el("td", { rowSpan: rootSpan, className: ["geotime-v"], style: `background-color:${eonBg};` }, [geoLinkEl(r.root, fromSlug, allSlugs)]))
    }

    if (!r.era) {
      cells.push(el("td", { className: ["geotime-tbd", "geotime-v"], style: `background-color:${eonBg};` }, [txt("-")]))
      cells.push(el("td", { className: ["geotime-tbd", "geotime-period"], style: `background-color:${eonBg};` }, [txt("-")]))
      cells.push(el("td", { className: hasStage ? ["geotime-tbd", "geotime-epoch"] : ["geotime-tbd"], style: `background-color:${eonBg};` }, [txt("-")]))
      if (hasStage) cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${eonBg};` }, [txt("-")]))
      rows.push(el("tr", {}, cells))
      i++
      continue
    }

    const eraBg = r.era.color ?? eonBg
    if (!prev || prev.era !== r.era) {
      let eraSpan = 1
      while (i + eraSpan < allRows.length && allRows[i + eraSpan].era === r.era) eraSpan++
      cells.push(el("td", { rowSpan: eraSpan, className: ["geotime-v"], style: `background-color:${eraBg};` }, [geoLinkEl(r.era, fromSlug, allSlugs)]))
    }

    if (!r.period) {
      cells.push(el("td", { className: ["geotime-tbd", "geotime-period"], style: `background-color:${eraBg};` }, [txt("-")]))
      cells.push(el("td", { className: hasStage ? ["geotime-tbd", "geotime-epoch"] : ["geotime-tbd"], style: `background-color:${eraBg};` }, [txt("-")]))
      if (hasStage) cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${eraBg};` }, [txt("-")]))
      rows.push(el("tr", {}, cells))
      i++
      continue
    }

    const periodBg = r.period.color ?? eraBg
    if (!prev || prev.period !== r.period) {
      let periodSpan = 1
      while (i + periodSpan < allRows.length && allRows[i + periodSpan].period === r.period) periodSpan++
      cells.push(el("td", { rowSpan: periodSpan, className: ["geotime-period"], style: `background-color:${periodBg};` }, [geoLinkEl(r.period, fromSlug, allSlugs)]))
    }

    if (!r.epoch) {
      cells.push(el("td", { className: hasStage ? ["geotime-tbd", "geotime-epoch"] : ["geotime-tbd"], style: `background-color:${periodBg};` }, [txt("-")]))
      if (hasStage) cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${periodBg};` }, [txt("-")]))
      rows.push(el("tr", {}, cells))
      i++
      continue
    }

    const epochBg = r.epoch.color ?? periodBg
    if (!prev || prev.epoch !== r.epoch) {
      let epochSpan = 1
      while (i + epochSpan < allRows.length && allRows[i + epochSpan].epoch === r.epoch) epochSpan++
      cells.push(
        el("td", { rowSpan: epochSpan, className: hasStage ? ["geotime-epoch"] : undefined, style: `background-color:${epochBg};` }, [
          geoLinkEl(r.epoch, fromSlug, allSlugs),
        ]),
      )
    }

    if (hasStage) {
      if (!r.stage) {
        cells.push(el("td", { className: ["geotime-tbd"], style: `background-color:${epochBg};` }, [txt("-")]))
      } else {
        const stageBg = r.stage.color ?? epochBg
        cells.push(el("td", { style: `background-color:${stageBg};` }, [geoLinkEl(r.stage, fromSlug, allSlugs)]))
      }
    }

    rows.push(el("tr", {}, cells))
    i++
  }

  const headerCells: Element[] = [
    el("th", {}, [txt("宙")]),
    el("th", {}, [txt("代")]),
    el("th", {}, [txt("紀")]),
    el("th", {}, [txt("世")]),
  ]
  if (hasStage) headerCells.push(el("th", {}, [txt("期")]))

  return el("div", { className: ["geotime-table-wrap"] }, [
    el("table", { className: hasStage ? ["geotime-full-table", "has-stage"] : ["geotime-full-table"] }, [
      el("thead", {}, [el("tr", {}, headerCells)]),
      el("tbody", {}, rows),
    ]),
  ])
}

function isYamlCodeBlock(node: Element): boolean {
  if (node.tagName === "pre") {
    return node.children.some((c) => {
      if (c.type !== "element" || c.tagName !== "code") return false
      const props = c.properties ?? {}
      const lang = String(props.dataLanguage ?? props["data-language"] ?? "").toLowerCase()
      const classes = ([] as unknown[]).concat(props.className ?? []).map(String)
      return lang === "yaml" || lang === "yml" || classes.includes("language-yaml") || classes.includes("language-yml")
    })
  }
  if (node.tagName === "figure") {
    const props = node.properties ?? {}
    if ("dataRehypePrettyCodeFigure" in props || "data-rehype-pretty-code-figure" in props) {
      return node.children.some((c) => c.type === "element" && isYamlCodeBlock(c))
    }
  }
  return false
}

function replaceFirstYamlBlockWithTable(
  node: Element | Root,
  fromSlug: string,
  allSlugs: string[] = [],
): boolean {
  if (!("children" in node)) return false
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]
    if (child.type !== "element") continue
    if (isYamlCodeBlock(child)) {
      node.children[i] = buildGeologyFullTable(fromSlug, allSlugs)
      return true
    }
    if (replaceFirstYamlBlockWithTable(child, fromSlug, allSlugs)) return true
  }
  return false
}

// ============================================================
// HAST 轉換外掛：跳過 <pre> / <code>，於原位置輸出化石時間條、地質年代導航框與保育狀況
// ============================================================

const TEMPLATE_RE = /\{\{\s*(fossil\s*:[^}]*|geotime(?:\s*:[^}]*)?|[A-Za-z]{2})\s*\}\}/g
const SKIP_TAGS = new Set(["pre", "code", "script", "style"])

function replaceTemplatesInNode(
  node: Element | Root,
  fromSlug?: string,
  allSlugs: string[] = [],
): void {
  if (!("children" in node)) return
  const nextChildren: ElementContent[] = []

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]

    if (child.type === "element") {
      if (SKIP_TAGS.has(child.tagName)) {
        nextChildren.push(child)
        continue
      }
      replaceTemplatesInNode(child, fromSlug, allSlugs)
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
            nextChildren.push(buildFossilBarNode(parsed, fromSlug, allSlugs))
            insertedBlock = true
          } else {
            nextChildren.push(buildFossilErrorNode())
          }
        } else if (/^geotime(?:\s*:|$)/i.test(inner)) {
          const colonIdx = inner.indexOf(":")
          const activeName = colonIdx === -1 ? "" : inner.slice(colonIdx + 1).trim()
          // 不帶參數的 {{geotime}} 顯示完整年代表（含「宙」與表頭）；有指定範圍時維持導航框版面
          nextChildren.push(
            activeName
              ? buildGeotimeNavbox(activeName, fromSlug, allSlugs)
              : buildGeologyFullTable(fromSlug, allSlugs),
          )
          insertedBlock = true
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
    htmlPlugins(ctx) {
      const allSlugs = (ctx?.allSlugs ?? []).map(String)
      return [
        () => (tree: Root, file) => {
          const slug = String(file.data.slug ?? "")
          // 在 初曲地質年代表 條目頁，將第一個 YAML 區塊替換成完整年代表
          if (slug === GEOLOGY_PAGE_SLUG || slug.endsWith("/初曲地質年代表")) {
            replaceFirstYamlBlockWithTable(tree, slug, allSlugs)
          }
          replaceTemplatesInNode(tree, slug, allSlugs)
          convertFootnotePopoversToPlainText(tree)
          markLongRuby(tree)
        },
      ]
    },
  }
}
