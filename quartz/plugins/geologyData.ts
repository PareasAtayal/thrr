// 魅河百科：初曲地質年代單一資料來源模組
// 讀取 content/geography/geology/初曲地質年代表.md 裡的第一個 ```yaml 區塊，
// 供化石時間條（{{fossil: ...}}）、地質年代導航框（{{geotime}} / {{geotime: ...}}）
// 以及年代表條目本身的完整表格共用。

import fs from "fs"
import path from "path"
import yaml from "yaml"
import { resolveRelative, slugifyFilePath, type FilePath, type FullSlug } from "../util/path"

// 方便未來搬家，只需修改這個常數
export const GEOLOGY_SOURCE_PATH = "content/geography/geological/初曲地質年代表.md"
export const GEOLOGY_PAGE_SLUG = "geography/geological/初曲地質年代表"

export const FOSSIL_BAR_CONFIG = {
  width: 286,
  height: 23.4,
  precambrianWidth: 47.96,
  minVisible: 2,
}

export interface RawGeoNode {
  name: string
  start?: number | null
  earth?: number | null
  ratio?: number | null
  abbr?: string
  color?: string
  link?: string
  bar?: string
  aliases?: string[]
  children?: RawGeoNode[]
}

export interface GeoNode {
  name: string
  level: number // 0=宙, 1=代, 2=紀, 3=世
  abbr?: string
  color?: string
  link?: string
  bar?: string
  aliases: string[]
  earth: number | null
  ratio: number | null
  /** 初曲起點（較早、數值較大）；null 表示未定 */
  start: number | null
  /** 初曲終點（較新、數值較小） */
  end: number | null
  explicitStart: number | null
  children: GeoNode[]
  parent: GeoNode | null
}

export interface FossilBarPeriod {
  name: string
  abbr: string
  from: number | null // 初曲起點（Ma，較大）
  to: number // 初曲終點（Ma，較小）
  left: number
  width: number
  color: string | null // null 表示使用前寒武紀漸層
  link?: string
  isPrecambrian: boolean
}

export interface GeologyDataset {
  roots: GeoNode[]
  byNameOrAlias: Map<string, GeoNode>
  fossilPeriods: FossilBarPeriod[]
  warnings: string[]
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v)
}

function nearlyEqual(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) <= eps
}

function extractFirstYamlBlock(md: string): string | null {
  const m = md.match(/```yaml\s*\r?\n([\s\S]*?)\r?\n```/)
  return m ? m[1] : null
}

function buildNodes(
  rawList: RawGeoNode[],
  parent: GeoNode | null,
  level: number,
  warnings: string[],
  byNameOrAlias: Map<string, GeoNode>,
): GeoNode[] {
  const nodes: GeoNode[] = []
  let prevStart: number | null = parent?.end ?? 0

  for (const raw of rawList) {
    if (!raw || typeof raw.name !== "string" || !raw.name.trim()) {
      warnings.push("[Geology] 略過缺少 name 的項目")
      continue
    }
    const name = raw.name.trim()
    const explicitStart = raw.start === null || raw.start === undefined ? null : isFiniteNum(raw.start) ? raw.start : null
    const end = prevStart

    const node: GeoNode = {
      name,
      level,
      abbr: typeof raw.abbr === "string" && raw.abbr.trim() ? raw.abbr.trim() : undefined,
      color: typeof raw.color === "string" && raw.color.trim() ? raw.color.trim() : undefined,
      link: typeof raw.link === "string" && raw.link.trim() ? raw.link.trim() : undefined,
      bar: typeof raw.bar === "string" && raw.bar.trim() ? raw.bar.trim() : undefined,
      aliases: Array.isArray(raw.aliases)
        ? raw.aliases.filter((a): a is string => typeof a === "string" && a.trim() !== "").map((a) => a.trim())
        : [],
      earth: isFiniteNum(raw.earth) ? raw.earth : null,
      ratio: isFiniteNum(raw.ratio) ? raw.ratio : null,
      start: explicitStart,
      end,
      explicitStart,
      children: [],
      parent,
    }

    // 註冊名稱與別名，檢查重複
    if (byNameOrAlias.has(name)) {
      warnings.push(`[Geology] 名稱重複：「${name}」`)
    } else {
      byNameOrAlias.set(name, node)
    }
    for (const alias of node.aliases) {
      if (byNameOrAlias.has(alias)) {
        warnings.push(`[Geology] 別名與現有名稱重複：「${alias}」（屬於「${name}」）`)
      } else {
        byNameOrAlias.set(alias, node)
      }
    }

    if (Array.isArray(raw.children) && raw.children.length > 0) {
      node.children = buildNodes(raw.children, node, level + 1, warnings, byNameOrAlias)
      // 有下一層時，起點取最早（數值最大）那個下一層的起點
      let maxChildStart: number | null = null
      for (const ch of node.children) {
        if (ch.start !== null && (maxChildStart === null || ch.start > maxChildStart)) {
          maxChildStart = ch.start
        }
      }
      if (node.explicitStart !== null && maxChildStart !== null && !nearlyEqual(node.explicitStart, maxChildStart)) {
        warnings.push(
          `[Geology] 「${name}」同時填了 start=${node.explicitStart} 與下一層，但最早子層起點為 ${maxChildStart}，數字對不上`,
        )
      }
      node.start = maxChildStart ?? node.explicitStart
      if (node.explicitStart !== null && maxChildStart !== null && maxChildStart > node.explicitStart + 1e-6) {
        warnings.push(`[Geology] 「${name}」的下一層起點 (${maxChildStart}) 超出上層範圍 (${node.explicitStart})`)
      }
    }

    // 檢查與較新相鄰項目的銜接（是否有重疊或空檔）
    if (nodes.length > 0) {
      const newer = nodes[nodes.length - 1]
      if (newer.start !== null && node.end !== null && !nearlyEqual(newer.start, node.end)) {
        const kind = newer.start > node.end ? "重疊" : "空檔"
        warnings.push(
          `[Geology] 「${newer.name}」（起點 ${newer.start} Ma）與「${node.name}」（終點 ${node.end} Ma）之間有${kind}`,
        )
      }
    }

    // 檢查子層是否超出上層終點（newer）
    if (node.end !== null && node.start !== null && node.start < node.end - 1e-6) {
      warnings.push(`[Geology] 「${name}」的起點 (${node.start} Ma) 比終點 (${node.end} Ma) 還新，發生年代重疊`)
    }

    nodes.push(node)
    prevStart = node.start
  }

  return nodes
}

// 依據縮寫字數估算時間條最小格子寬度（px）
function minPeriodWidth(abbr: string): number {
  const len = Array.from(abbr).length
  if (len <= 1) return 12
  if (len === 2) return 18
  return len * 7 + 5
}

// 依初曲長度等比例分配剩餘寬度；低於最小寬度者先補足，其餘重新等比例分配
function computeDynamicWidths(
  items: { name: string; abbr: string; duration: number }[],
  totalWidth: number,
): number[] {
  const n = items.length
  if (n === 0) return []
  const mins = items.map((it) => minPeriodWidth(it.abbr))
  const widths = new Array<number>(n).fill(0)
  const locked = new Array<boolean>(n).fill(false)

  let remainingWidth = totalWidth
  for (let round = 0; round < n; round++) {
    let remainingDuration = 0
    for (let i = 0; i < n; i++) {
      if (!locked[i]) remainingDuration += Math.max(items[i].duration, 0)
    }
    if (remainingDuration <= 0) {
      const unlockedCount = locked.filter((x) => !x).length
      const share = unlockedCount > 0 ? remainingWidth / unlockedCount : 0
      for (let i = 0; i < n; i++) {
        if (!locked[i]) widths[i] = share
      }
      break
    }

    let clampedAny = false
    for (let i = 0; i < n; i++) {
      if (locked[i]) continue
      const share = (Math.max(items[i].duration, 0) / remainingDuration) * remainingWidth
      if (share < mins[i]) {
        widths[i] = mins[i]
        locked[i] = true
        remainingWidth -= mins[i]
        clampedAny = true
      }
    }
    if (!clampedAny) {
      for (let i = 0; i < n; i++) {
        if (!locked[i]) {
          widths[i] = (Math.max(items[i].duration, 0) / remainingDuration) * remainingWidth
        }
      }
      break
    }
  }

  return widths
}

function buildFossilPeriods(roots: GeoNode[], warnings: string[]): FossilBarPeriod[] {
  // 收集時間條上的項目：紀層（level === 2）以及頂層無子層但有 abbr 的項目（例如前寒武紀）
  const rawPeriods: GeoNode[] = []
  function walk(list: GeoNode[]) {
    for (const node of list) {
      if (node.level === 2 || (node.level === 0 && node.children.length === 0 && node.abbr)) {
        rawPeriods.push(node)
      } else {
        walk(node.children)
      }
    }
  }
  walk(roots)

  // 處理 bar 欄位（例如第四紀併進新近紀）
  const mergedBounds = new Map<string, { from: number | null; to: number }>()
  for (const p of rawPeriods) {
    if (!p.bar) continue
    const target = rawPeriods.find((x) => x.name === p.bar)
    if (!target) {
      warnings.push(`[Geology] 「${p.name}」的 bar 指向不存在的項目「${p.bar}」`)
      continue
    }
    const prev = mergedBounds.get(target.name) ?? {
      from: target.start,
      to: target.end ?? 0,
    }
    if (p.start !== null && (prev.from === null || p.start > prev.from)) prev.from = p.start
    if (p.end !== null && p.end < prev.to) prev.to = p.end
    mergedBounds.set(target.name, prev)
  }

  const visibleNewestFirst = rawPeriods.filter((p) => !p.bar)
  // 時間條由左（老）到右（新）排列
  const oldestFirst = [...visibleNewestFirst].reverse()

  const pre = oldestFirst.filter((p) => p.start === null)
  const scaled = oldestFirst.filter((p) => p.start !== null)

  const preWidthTotal = pre.length > 0 ? FOSSIL_BAR_CONFIG.precambrianWidth : 0
  const scaledTotalWidth = FOSSIL_BAR_CONFIG.width - preWidthTotal

  const scaledItems = scaled.map((p) => {
    const b = mergedBounds.get(p.name)
    const from = b?.from ?? p.start!
    const to = b?.to ?? (p.end ?? 0)
    return {
      node: p,
      name: p.name,
      abbr: p.abbr ?? p.name,
      from,
      to,
      duration: Math.max(from - to, 0),
    }
  })

  const scaledWidths = computeDynamicWidths(scaledItems, scaledTotalWidth)
  const result: FossilBarPeriod[] = []
  let x = 0

  for (const p of pre) {
    const w = FOSSIL_BAR_CONFIG.precambrianWidth / pre.length
    const newestScaled = scaledItems[0]
    result.push({
      name: p.name,
      abbr: p.abbr ?? p.name,
      from: null,
      to: newestScaled ? newestScaled.from : 0,
      left: x,
      width: w,
      color: null, // 前寒武紀沿用原本左淡右深漸層
      link: p.link,
      isPrecambrian: true,
    })
    x += w
  }

  for (let i = 0; i < scaledItems.length; i++) {
    const it = scaledItems[i]
    const w = scaledWidths[i]
    result.push({
      name: it.name,
      abbr: it.abbr,
      from: it.from,
      to: it.to,
      left: x,
      width: w,
      color: it.node.color ?? null,
      link: it.node.link,
      isPrecambrian: false,
    })
    x += w
  }

  return result
}

export function parseGeologyYaml(yamlText: string): GeologyDataset {
  const warnings: string[] = []
  const byNameOrAlias = new Map<string, GeoNode>()
  let parsed: unknown
  try {
    parsed = yaml.parse(yamlText)
  } catch (err) {
    warnings.push(`[Geology] YAML 解析失敗：${String(err)}`)
    return { roots: [], byNameOrAlias, fossilPeriods: [], warnings }
  }
  if (!Array.isArray(parsed)) {
    warnings.push("[Geology] YAML 頂層必須是陣列")
    return { roots: [], byNameOrAlias, fossilPeriods: [], warnings }
  }

  const roots = buildNodes(parsed as RawGeoNode[], null, 0, warnings, byNameOrAlias)
  const fossilPeriods = buildFossilPeriods(roots, warnings)
  return { roots, byNameOrAlias, fossilPeriods, warnings }
}

// 檔案快取（依 mtimeMs + size 自動更新，--serve 改檔後立即重讀）
let cachedKey = ""
let cachedDataset: GeologyDataset | null = null
let lastWarnedKey = ""

export function loadGeologyDataset(sourcePath = GEOLOGY_SOURCE_PATH): GeologyDataset {
  const abs = path.resolve(process.cwd(), sourcePath)
  try {
    const stat = fs.statSync(abs)
    const key = `${abs}:${stat.mtimeMs}:${stat.size}`
    if (cachedDataset && cachedKey === key) {
      return cachedDataset
    }
    const md = fs.readFileSync(abs, "utf8")
    const block = extractFirstYamlBlock(md)
    if (!block) {
      const warn = `[Geology] 在 ${sourcePath} 找不到 \`\`\`yaml 程式碼區塊`
      if (lastWarnedKey !== key) {
        console.warn(warn)
        lastWarnedKey = key
      }
      cachedKey = key
      cachedDataset = { roots: [], byNameOrAlias: new Map(), fossilPeriods: [], warnings: [warn] }
      return cachedDataset
    }
    const ds = parseGeologyYaml(block)
    if (lastWarnedKey !== key) {
      for (const w of ds.warnings) console.warn(w)
      lastWarnedKey = key
    }
    cachedKey = key
    cachedDataset = ds
    return ds
  } catch (err) {
    const warn = `[Geology] 讀取 ${sourcePath} 失敗：${String(err)}`
    console.warn(warn)
    return { roots: [], byNameOrAlias: new Map(), fossilPeriods: [], warnings: [warn] }
  }
}

export function maToBarX(ma: number, periods: FossilBarPeriod[]): number {
  const W = FOSSIL_BAR_CONFIG.width
  if (periods.length === 0) return W
  if (ma <= 0) return W
  for (let i = periods.length - 1; i >= 0; i--) {
    const p = periods[i]
    if (p.from === null) return p.left + p.width
    if (ma <= p.from && ma >= p.to) {
      const span = p.from - p.to
      if (span <= 0) return p.left
      return p.left + ((p.from - ma) / span) * p.width
    }
  }
  const firstScaled = periods.find((p) => p.from !== null)
  return firstScaled ? firstScaled.left : 0
}

export interface GeoLinkInfo {
  href: string
  isInternal: boolean
  isBroken: boolean
  slug?: string
}

export function resolveGeoLinkInfo(
  name: string,
  link: string | undefined,
  fromSlug: string | undefined,
  allSlugs: string[] = [],
): GeoLinkInfo | null {
  const trimmedLink = link?.trim()
  // 原檔未指定 link 時，不產生連結
  if (!trimmedLink) return null
  // 外連網址直接使用
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmedLink)) {
    return { href: trimmedLink, isInternal: false, isBroken: false }
  }

  // 解析 [[站內條目]]
  const wikiMatch = trimmedLink.match(/^\[\[([^\]|]+)(?:\|[^\]]+)?\]\]$/)
  const targetName = (wikiMatch ? wikiMatch[1] : trimmedLink || name).trim()
  const targetSlug = slugifyFilePath((targetName.endsWith(".md") ? targetName : `${targetName}.md`) as FilePath)

  // 依照 Quartz shortest 規則在 allSlugs 裡尋找對應頁面
  let matchedSlug: string | undefined
  for (const s of allSlugs) {
    if (s === targetSlug || s === targetName) {
      matchedSlug = s
      break
    }
    const lastSeg = s.split("/").pop() ?? s
    if (lastSeg === targetSlug || lastSeg === targetName) {
      matchedSlug = s
      break
    }
  }

  const finalSlug = (matchedSlug ?? targetSlug) as FullSlug
  const href = fromSlug
    ? resolveRelative(fromSlug as FullSlug, finalSlug)
    : `./${finalSlug}`

  return {
    href,
    isInternal: true,
    isBroken: !matchedSlug,
    slug: finalSlug,
  }
}

export function resolveGeoHref(
  name: string,
  link?: string,
  fromSlug?: string,
  allSlugs: string[] = [],
): string | null {
  return resolveGeoLinkInfo(name, link, fromSlug, allSlugs)?.href ?? null
}
