// 魅河百科：主標題明體（Noto Serif TC 700）自製子集外掛
// - 建置時收集全站所有頁面主標題（含首頁、資料夾頁、標籤頁、404）與常用標點／數字
// - 以字元清單雜湊快取於 .title-font-cache/（加進 .gitignore，不進 git）
// - 輸出單一帶雜湊檔名的 WOFF2 至 public/static/fonts/title-serif-<hash>.woff2
// - 網站前端零 Google Fonts 請求，改以 preload + @font-face ("Title Serif") 載入
// - 無需安裝額外 npm / Python 套件（建置時直接向官方 Google Fonts 請求單一子集 WOFF2）

import fs from "fs"
import path from "path"
import crypto from "crypto"
import type { QuartzEmitterPlugin } from "../types"
import type { FilePath } from "../../util/path"
import { joinSegments } from "../../util/path"

export const TITLE_FONT_CACHE_DIR = path.resolve(process.cwd(), ".title-font-cache")
export const TITLE_FONT_MANIFEST_PATH = path.join(TITLE_FONT_CACHE_DIR, "current.json")
export const TITLE_FONT_FILENAME = "title-serif.woff2"
// 建置開始時即決定的版本參數（GitHub Actions 用 commit 短雜湊，本機用時間戳），
// 確保 HTML 與字型網址共用同一個 ?v=，不依賴 manifest 產生順序。
export const TITLE_FONT_VERSION =
  process.env.GITHUB_SHA?.slice(0, 8) || Date.now().toString(36)
const FONT_WEIGHT = 700
const EXTRA_CHARS = "，。、：「」『』（）—…0123456789"
const SYSTEM_TITLES = ["魅河百科", "條目尚未完成", "標籤", "所有標籤", "資料夾", "探索", "目錄"]
const CHROME_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

export interface TitleFontManifest {
  filename: string
  hash: string
  charCount: number
  byteSize: number
  weight: number
}

export function collectTitleChars(
  titles: Iterable<string>,
  extra = EXTRA_CHARS,
): { chars: string; hash: string; count: number } {
  const set = new Set<string>()
  for (const ch of extra) {
    if (!/\s/.test(ch)) set.add(ch)
  }
  for (const t of SYSTEM_TITLES) {
    for (const ch of t) {
      if (!/\s/.test(ch)) set.add(ch)
    }
  }
  for (const raw of titles) {
    if (!raw) continue
    for (const ch of raw) {
      if (!/\s/.test(ch)) set.add(ch)
    }
  }
  const sorted = Array.from(set).sort()
  const chars = sorted.join("")
  const hash = crypto
    .createHash("sha256")
    .update(`NotoSerifTC:${FONT_WEIGHT}:${chars}`)
    .digest("hex")
    .slice(0, 8)
  return { chars, hash, count: sorted.length }
}

export function readTitleFontManifest(): TitleFontManifest | null {
  try {
    if (!fs.existsSync(TITLE_FONT_MANIFEST_PATH)) return null
    const parsed = JSON.parse(fs.readFileSync(TITLE_FONT_MANIFEST_PATH, "utf8"))
    if (parsed && typeof parsed.filename === "string" && parsed.filename.endsWith(".woff2")) {
      return parsed as TitleFontManifest
    }
  } catch {
    // ignore
  }
  return null
}

function ensureCacheDir() {
  if (!fs.existsSync(TITLE_FONT_CACHE_DIR)) {
    fs.mkdirSync(TITLE_FONT_CACHE_DIR, { recursive: true })
  }
}

async function fetchSubsetWoff2(chars: string): Promise<Buffer> {
  const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@${FONT_WEIGHT}&text=${encodeURIComponent(chars)}&display=swap`
  const cssRes = await fetch(cssUrl, {
    headers: { "User-Agent": CHROME_UA },
  })
  if (!cssRes.ok) {
    throw new Error(`Google Fonts CSS HTTP ${cssRes.status}`)
  }
  const cssText = await cssRes.text()
  // Google Fonts 搭配 text= 參數時，回傳的網址通常是 /l/font?kit=...（不含 .woff2 副檔名）
  const match =
    cssText.match(/url\(["']?(https:\/\/fonts\.gstatic\.com\/[^"')]+)["']?\)\s*format\(["']?woff2["']?\)/i) ||
    cssText.match(/url\(["']?(https:\/\/fonts\.gstatic\.com\/[^"')]+)["']?\)/i)
  if (!match) {
    throw new Error(`Could not find WOFF2 URL in Google Fonts CSS response: ${cssText.slice(0, 200)}`)
  }
  const fontRes = await fetch(match[1])
  if (!fontRes.ok) {
    throw new Error(`Google Fonts WOFF2 HTTP ${fontRes.status}`)
  }
  return Buffer.from(await fontRes.arrayBuffer())
}

async function generateOrReuseSubset(
  content: Array<[unknown, { data: { frontmatter?: { title?: unknown }; slug?: unknown } }]>,
  outputDir: string,
): Promise<{ dest: FilePath; manifest: TitleFontManifest } | null> {
  const titles: string[] = []
  const folderNames = new Set<string>()
  const tagNames = new Set<string>()

  for (const [, file] of content) {
    const fm = file.data?.frontmatter
    if (fm && typeof fm.title === "string" && fm.title.trim()) {
      titles.push(fm.title.trim())
    }
    const slug = String(file.data?.slug ?? "")
    for (const seg of slug.split("/")) {
      if (seg && seg !== "index") folderNames.add(seg)
    }
    const tags = (fm as { tags?: unknown } | undefined)?.tags
    if (Array.isArray(tags)) {
      for (const tg of tags) {
        if (typeof tg === "string" && tg.trim()) tagNames.add(tg.trim())
      }
    }
  }
  for (const f of folderNames) titles.push(f)
  for (const tg of tagNames) titles.push(tg)

  const { chars, hash, count } = collectTitleChars(titles)
  const cacheFilename = `title-serif-${hash}.woff2`
  const cacheFile = path.join(TITLE_FONT_CACHE_DIR, cacheFilename)
  const dest = joinSegments(outputDir, `static/fonts/${TITLE_FONT_FILENAME}`) as FilePath

  ensureCacheDir()
  let buf: Buffer | null = null
  if (fs.existsSync(cacheFile)) {
    buf = await fs.promises.readFile(cacheFile)
    console.log(`[TitleSerifFont] 使用快取子集 ${TITLE_FONT_FILENAME}（${count} 字，${(buf.length / 1024).toFixed(1)} KB）`)
  } else {
    try {
      buf = await fetchSubsetWoff2(chars)
      await fs.promises.writeFile(cacheFile, buf)
      console.log(`[TitleSerifFont] 已產生子集 ${TITLE_FONT_FILENAME}（${count} 字，${(buf.length / 1024).toFixed(1)} KB）`)
    } catch (err) {
      console.error(`[TitleSerifFont] 警告：無法取得 Noto Serif TC 子集（${TITLE_FONT_FILENAME}）：${String(err)}`)
      const prev = readTitleFontManifest()
      const prevCache = prev ? path.join(TITLE_FONT_CACHE_DIR, prev.filename) : ""
      if (prev && prevCache && fs.existsSync(prevCache)) {
        console.warn(`[TitleSerifFont] 暫時沿用上一版快取字型：${prev.filename}`)
        await fs.promises.mkdir(path.dirname(dest), { recursive: true })
        await fs.promises.copyFile(prevCache, dest)
        return { dest, manifest: prev }
      }
      console.error(`[TitleSerifFont] 警告：沒有可用的快取字型，${dest} 將不會輸出（瀏覽器將退回系統明體）`)
      return null
    }
  }

  const manifest: TitleFontManifest = {
    filename: cacheFilename,
    hash,
    charCount: count,
    byteSize: buf.length,
    weight: FONT_WEIGHT,
  }
  await fs.promises.writeFile(TITLE_FONT_MANIFEST_PATH, JSON.stringify(manifest, null, 2), "utf8")

  await fs.promises.mkdir(path.dirname(dest), { recursive: true })
  await fs.promises.copyFile(cacheFile, dest)
  return { dest, manifest }
}

export const TitleSerifFontEmitter: QuartzEmitterPlugin = () => {
  return {
    name: "TitleSerifFontEmitter",
    async *emit(ctx, content) {
      const res = await generateOrReuseSubset(content as any, ctx.argv.output)
      if (res) yield res.dest
    },
    async *partialEmit(ctx, content) {
      const res = await generateOrReuseSubset(content as any, ctx.argv.output)
      if (res) yield res.dest
    },
  }
}
