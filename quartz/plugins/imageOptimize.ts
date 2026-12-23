// 魅河百科：站內圖片最佳化外掛（Transformer + Emitter）
// - 沿用專案既有的 sharp（無需安裝新套件）
// - 建置時將 JPEG / PNG / WebP 產生 480 / 960 / 1600 像素寬的 WebP 縮圖（不放大超過原圖寬度）
// - 原圖完整保留於網站輸出（public/），lightbox 點圖放大時透過 data-full-src 載入原圖
// - 略過 GIF、SVG 與外部網址圖片
// - 以原圖 SHA-256 雜湊快取於 .image-opt-cache/，原圖未變即沿用舊縮圖，原圖刪除時不輸出對應縮圖

import fs from "fs"
import path from "path"
import crypto from "crypto"
import sharp from "sharp"
import { visit } from "unist-util-visit"
import type { Root, Element } from "hast"
import type { QuartzEmitterPlugin, QuartzTransformerPlugin } from "./types"
import type { FilePath } from "../util/path"
import { joinSegments, slugifyFilePath } from "../util/path"

export const CACHE_DIR = path.resolve(process.cwd(), ".image-opt-cache")
const META_PATH = path.join(CACHE_DIR, "meta.json")
const TARGET_WIDTHS = [480, 960, 1600] as const
const RASTER_EXT_RE = /\.(jpe?g|png|webp)$/i
const SKIP_EXT_RE = /\.(gif|svg)$/i
const WEBP_QUALITY = 80

interface CachedVariant {
  width: number
  height: number
  file: string // filename inside .image-opt-cache/
}

interface CachedMetaEntry {
  width: number
  height: number
  variants: CachedVariant[]
}

type CacheMeta = Record<string, CachedMetaEntry>

// Keyed by published site path (e.g. "assets/21042499.480w.webp") -> absolute cache file path
const activeVariants = new Map<string, string>()
// Keyed by published site path (e.g. "assets/21042499.jpeg") -> absolute source file path
const activeOriginals = new Map<string, string>()
// Dedup concurrent sharp jobs per hash
const pendingJobs = new Map<string, Promise<CachedMetaEntry>>()

let cachedMeta: CacheMeta | null = null
let metaDirty = false

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true })
  }
}

function loadCacheMeta(): CacheMeta {
  if (cachedMeta) return cachedMeta
  ensureCacheDir()
  try {
    if (fs.existsSync(META_PATH)) {
      const raw = fs.readFileSync(META_PATH, "utf8")
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object") {
        cachedMeta = parsed as CacheMeta
        return cachedMeta
      }
    }
  } catch {
    // 損毀時重新建立
  }
  cachedMeta = {}
  return cachedMeta
}

function flushCacheMeta() {
  if (!metaDirty || !cachedMeta) return
  ensureCacheDir()
  try {
    fs.writeFileSync(META_PATH, JSON.stringify(cachedMeta, null, 2), "utf8")
    metaDirty = false
  } catch {
    // ignore cache write failure
  }
}

function isExternalOrSpecial(raw: string): boolean {
  return (
    !raw ||
    /^[a-z][a-z0-9+.-]*:/i.test(raw) ||
    raw.startsWith("//") ||
    raw.startsWith("#") ||
    raw.startsWith("data:")
  )
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function resolveContentImage(
  rawSrc: string,
  pageLocation: string,
  contentDir: string,
): { absPath: string; sitePath: string } | null {
  const clean = safeDecode(rawSrc.split("?")[0].split("#")[0])
  if (!clean || SKIP_EXT_RE.test(clean) || !RASTER_EXT_RE.test(clean)) return null

  const baseDir = path.posix.dirname(pageLocation) === "." ? "" : path.posix.dirname(pageLocation)
  let siteRel = clean.startsWith("/") ? clean.slice(1) : path.posix.join(baseDir, clean)
  siteRel = path.posix.normalize(siteRel).replace(/^\.\//, "")
  if (!siteRel || siteRel.startsWith("..")) return null

  // 直接對應 content/<siteRel>
  const directAbs = path.join(contentDir, siteRel)
  if (fs.existsSync(directAbs) && fs.statSync(directAbs).isFile()) {
    return { absPath: directAbs, sitePath: siteRel }
  }

  // 若是 slugified 檔名，在 content/assets/ 或同目錄下尋找同名檔案
  const baseName = path.posix.basename(siteRel)
  const dirPart = path.posix.dirname(siteRel)
  const searchDirs = [path.join(contentDir, dirPart), path.join(contentDir, "assets")]
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue
    try {
      for (const entry of fs.readdirSync(dir)) {
        const rel = path.posix.join(dirPart === "." ? "" : dirPart, entry)
        if (entry === baseName || slugifyFilePath(rel as FilePath) === siteRel) {
          const candidate = path.join(dir, entry)
          if (fs.statSync(candidate).isFile()) {
            return { absPath: candidate, sitePath: siteRel }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return null
}

async function getOrCreateVariants(absPath: string): Promise<CachedMetaEntry | null> {
  const buf = await fs.promises.readFile(absPath)
  const hash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16)

  const meta = loadCacheMeta()
  const existing = meta[hash]
  if (
    existing &&
    Array.isArray(existing.variants) &&
    existing.variants.length > 0 &&
    existing.variants.every((v) => fs.existsSync(path.join(CACHE_DIR, v.file)))
  ) {
    return existing
  }

  const running = pendingJobs.get(hash)
  if (running) return running

  const job = (async (): Promise<CachedMetaEntry> => {
    ensureCacheDir()
    const img = sharp(buf)
    const info = await img.metadata()
    const origW = info.width ?? 0
    const origH = info.height ?? 0
    if (origW <= 0 || origH <= 0) {
      throw new Error(`Invalid image dimensions for ${absPath}`)
    }

    // 目標寬度：480、960、1600，不放大超過原圖寬度；原圖小於 480 時仍輸出原寬度 WebP
    const widths: number[] = []
    for (const tw of TARGET_WIDTHS) {
      if (tw < origW) widths.push(tw)
    }
    if (widths.length === 0 || origW <= 1600) {
      widths.push(origW)
    }
    const uniqueWidths = Array.from(new Set(widths)).sort((a, b) => a - b)

    const variants: CachedVariant[] = []
    for (const w of uniqueWidths) {
      const file = `${hash}-${w}w.webp`
      const outPath = path.join(CACHE_DIR, file)
      const h = Math.round((w * origH) / origW)
      if (!fs.existsSync(outPath)) {
        await sharp(buf)
          .resize({ width: w, withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY })
          .toFile(outPath)
      }
      variants.push({ width: w, height: h, file })
    }

    const entry: CachedMetaEntry = { width: origW, height: origH, variants }
    meta[hash] = entry
    metaDirty = true
    flushCacheMeta()
    return entry
  })()

  pendingJobs.set(hash, job)
  try {
    return await job
  } finally {
    pendingJobs.delete(hash)
  }
}

function makeVariantSitePath(origSitePath: string, width: number): string {
  const parsed = path.posix.parse(origSitePath)
  return path.posix.join(parsed.dir, `${parsed.name}.${width}w.webp`)
}

function computeRelativeUrl(fromPageLocation: string, targetSitePath: string): string {
  const baseDir =
    path.posix.dirname(fromPageLocation) === "." ? "" : path.posix.dirname(fromPageLocation)
  let rel = path.posix.relative(baseDir || ".", targetSitePath)
  if (!rel.startsWith(".") && !rel.startsWith("/")) {
    rel = "./" + rel
  }
  return rel
}

function parseDisplayWidth(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return Math.round(raw)
  if (typeof raw === "string") {
    const m = raw.trim().match(/^(\d+)(?:px)?$/i)
    if (m) {
      const n = parseInt(m[1], 10)
      if (n > 0) return n
    }
  }
  return null
}

function pickMediumVariant(variants: CachedVariant[], displayWidth: number | null): CachedVariant {
  if (displayWidth) {
    const ge = variants.find((v) => v.width >= displayWidth)
    if (ge) return ge
  }
  const v960 = variants.find((v) => v.width === 960)
  if (v960) return v960
  if (variants.length >= 2) return variants[Math.floor((variants.length - 1) / 2)]
  return variants[variants.length - 1]
}

export const ImageOptimizeTransformer: QuartzTransformerPlugin = () => {
  return {
    name: "ImageOptimizeTransformer",
    htmlPlugins(ctx) {
      const contentDir = path.resolve(ctx.argv.directory)
      return [
        () => async (tree: Root, file) => {
          const pageLocation = String(file.data.slug ?? file.data.relativePath ?? "")
          const targets: Element[] = []
          visit(tree, "element", (node: Element) => {
            if (node.tagName === "img") targets.push(node)
          })
          if (targets.length === 0) return

          let isFirstImage = true
          for (const node of targets) {
            const props = (node.properties ??= {})
            const rawSrc = typeof props.src === "string" ? props.src : ""
            if (isExternalOrSpecial(rawSrc)) continue
            if (SKIP_EXT_RE.test(rawSrc.split("?")[0].split("#")[0])) continue

            const resolved = resolveContentImage(rawSrc, pageLocation, contentDir)
            if (!resolved) continue

            let entry: CachedMetaEntry | null = null
            try {
              entry = await getOrCreateVariants(resolved.absPath)
            } catch (err) {
              console.warn(`[ImageOptimize] Failed to process ${resolved.absPath}:`, err)
              continue
            }
            if (!entry || entry.variants.length === 0) continue

            // 記錄原圖，確保 Emitter 保留原圖供 lightbox 放大載入
            activeOriginals.set(resolved.sitePath, resolved.absPath)

            const displayW = parseDisplayWidth(props.width)
            const medium = pickMediumVariant(entry.variants, displayW)

            const srcsetParts: string[] = []
            for (const v of entry.variants) {
              const variantSitePath = makeVariantSitePath(resolved.sitePath, v.width)
              activeVariants.set(variantSitePath, path.join(CACHE_DIR, v.file))
              const url = computeRelativeUrl(pageLocation, variantSitePath)
              srcsetParts.push(`${url} ${v.width}w`)
            }

            // data-full-src 保留原圖路徑，供 lightbox 點擊放大載入
            props["data-full-src"] = rawSrc
            props.src = computeRelativeUrl(pageLocation, makeVariantSitePath(resolved.sitePath, medium.width))
            props.srcSet = srcsetParts.join(", ")
            props.sizes = displayW
              ? `(max-width: 800px) 100vw, ${displayW}px`
              : `(max-width: 800px) 100vw, min(960px, 72vw)`

            // 補上 width / height 避免載入時版面跳動（保留使用者指定的寬度比例）
            if (displayW) {
              props.width = displayW
              if (!props.height) {
                props.height = Math.max(1, Math.round((displayW * entry.height) / entry.width))
              }
            } else {
              props.width = entry.width
              props.height = entry.height
            }

            // 頁面第一張圖（例如資訊框主圖）不延遲載入，其餘一律 lazy + async
            if (isFirstImage) {
              props.loading = "eager"
              props.fetchPriority = "high"
              isFirstImage = false
            } else {
              props.loading = "lazy"
            }
            props.decoding = "async"
          }
        },
      ]
    },
  }
}

export const ImageOptimizeEmitter: QuartzEmitterPlugin = () => {
  return {
    name: "ImageOptimizeEmitter",
    async *emit(ctx, content) {
      flushCacheMeta()
      const contentDir = path.resolve(ctx.argv.directory)
      const outputDir = ctx.argv.output
      const emitted = new Set<string>()

      // 直接掃描主執行緒收到的 content AST（避免 workerpool 多執行緒下 Map 不共享）
      for (const [tree, file] of content) {
        const pageLocation = String(file.data.slug ?? file.data.relativePath ?? "")
        const imgs: Element[] = []
        visit(tree, "element", (node: Element) => {
          if (node.tagName === "img") imgs.push(node)
        })

        for (const node of imgs) {
          const props = node.properties ?? {}
          const rawFull =
            typeof props["data-full-src"] === "string"
              ? props["data-full-src"]
              : typeof props.src === "string"
                ? props.src
                : ""
          if (isExternalOrSpecial(rawFull)) continue
          if (SKIP_EXT_RE.test(rawFull.split("?")[0].split("#")[0])) continue

          const resolved = resolveContentImage(rawFull, pageLocation, contentDir)
          if (!resolved) continue

          const entry = await getOrCreateVariants(resolved.absPath)
          if (!entry) continue

          // 輸出本次建置所有有被引用且存在的 WebP 縮圖
          for (const v of entry.variants) {
            const variantSitePath = makeVariantSitePath(resolved.sitePath, v.width)
            if (emitted.has(variantSitePath)) continue
            const cacheFile = path.join(CACHE_DIR, v.file)
            if (!fs.existsSync(cacheFile)) continue
            const dest = joinSegments(outputDir, variantSitePath) as FilePath
            await fs.promises.mkdir(path.dirname(dest), { recursive: true })
            await fs.promises.copyFile(cacheFile, dest)
            emitted.add(variantSitePath)
            yield dest
          }

          // 確保原圖照樣保留在網站輸出裡，供 lightbox 點圖放大載入
          if (!emitted.has(resolved.sitePath) && fs.existsSync(resolved.absPath)) {
            const dest = joinSegments(outputDir, resolved.sitePath) as FilePath
            if (!fs.existsSync(dest)) {
              await fs.promises.mkdir(path.dirname(dest), { recursive: true })
              await fs.promises.copyFile(resolved.absPath, dest)
            }
            emitted.add(resolved.sitePath)
            yield dest
          }
        }
      }
    },
    async *partialEmit(ctx, content, resources, changeEvents) {
      yield* this.emit!(ctx, content, resources)
    },
  }
}

// 供測試或重置狀態使用
export function resetImageOptimizeState() {
  activeVariants.clear()
  activeOriginals.clear()
}
