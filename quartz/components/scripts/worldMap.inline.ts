// 魅河百科：互動世界地圖腳本（由 map-prototype/index.html 移植）
// 僅在含有 .world-map 的頁面動態載入 Leaflet 1.9.4（JS 與 CSS）及 assets/map/ 檔案。
// 換頁時由 window.addCleanup 完整釋放 Leaflet、WebGL、ResizeObserver、動畫與監聽。

interface ContentIndexEntry {
  slug?: string
  title?: string
  content?: string
}

interface WorldMapWindow extends Window {
  __thrrWorldMapInit?: boolean
  L?: any
  quartzStaticUrl?: string
}

interface WorldConfig {
  file: string
  west: number
  south: number
  east: number
  north: number
  maxZoom: number
}

interface DetailConfig extends WorldConfig {
  name: string
  from: number
}

interface ThemeConfig {
  label: string
  shapes?: string
  names?: string
  opacity?: number
  view?: [[number, number], [number, number]]
  show?: Record<string, [number, number] | ((m: PlaceRecord) => [number, number])>
  lead?: string
  key?: [string, string][]
  note?: string
}

interface EraConfig {
  label: string
  world: WorldConfig
  details: DetailConfig[]
  places: string
  themes: Record<string, ThemeConfig>
}

interface PlaceInput {
  name: string
  lat: number
  lon: number
  type: string
  note?: string
  text?: string
  from?: number
  to?: number
  near?: number
  far?: [number, number]
  area?: [number, number, number, number]
  line?: [number, number][]
  nolink?: boolean
  query?: string
  group?: string
  theme?: string
}

interface PlaceRecord extends PlaceInput {
  e: HTMLSpanElement
  name_only?: boolean
  ll: any
  turn?: number
  at?: any
  w: number
  z?: number
  mk?: any
  near: number
}

interface SvgShape {
  p: Path2D
  m: DOMMatrix
  sw: number
  fill: string | null
  stroke: string | null
  rule: CanvasFillRule
  cap: CanvasLineCap
  join: CanvasLineJoin
  alpha: number
  x0: number
  x1: number
  y0: number
  y1: number
}

interface SvgArt {
  vb: number[]
  shapes: SvgShape[]
}

interface EraData {
  worldArt: SvgArt
  places: PlaceInput[]
  detailArts: SvgArt[]
  themeNames: Record<string, PlaceInput[]>
}

;(function () {
  const win = window as WorldMapWindow
  if (win.__thrrWorldMapInit) return
  win.__thrrWorldMapInit = true

  /* ========= 設定：之後加年代、換圖、加圖只改這裡 ========= */
  const ERAS: Record<string, EraConfig> = {
    "3000": {
      label: "行皋 3000 年",
      world: { file: "world.svg", west: -180, south: -90, east: 180, north: 90, maxZoom: 7 },
      details: [
        // { name: "細圖", file: "detail.svg", west: -30, south: 10, east: 0, north: 40, from: 2.5, maxZoom: 8 },
      ],
      places: "places.json",
      /* 主題：shapes＝色塊 SVG（畫成不透明），opacity＝整層透明度，names＝只在這個主題出現的名稱 */
      themes: {
        base: { label: "地形" },
        terrain: {
          label: "地形區",
          shapes: "terrain.svg",
          opacity: 0.55,
          show: {
            land1: [2.25, 4.25],
            land2: [3.25, 99],
            small: [4.25, 99],
            cave: [4.25, 99],
            cap: [99, 99],
          },
          key: [
            ["盆地", "#d55e00"],
            ["地下洞穴", "#0072b2"],
            ["鹽漠", "#009e73"],
          ],
        },
        p2900: {
          label: "局勢：行皋 2900 年",
          shapes: "polity-2900.svg",
          names: "polity-2900.json",
          opacity: 0.42,
          view: [
            [15.5, -26],
            [36.5, -7],
          ],
          show: {
            polity: [2.25, 99],
            land1: [99, 99],
            land2: [99, 99],
            small: [99, 99],
            cave: [99, 99],
            cap: (m) => [m.from === 2.25 ? 3 : m.from ? 3.75 : 4.5, 99],
            place: [4.75, 99],
            river1: [4.25, 99],
            river: [5, 99],
            lake: [5, 99],
          },
          lead: "polity",
          key: [
            ["玄武與盟友", "#009e73"],
            ["丹尼索瓦人為主的部落聯盟", "#e69f00"],
            ["殷與友好政權", "#cc79a7"],
            ["幽與其勢力（山地放牧）", "#0072b2"],
          ],
          note: "色塊只是大概位置，不是疆界。盆地內大多奉玄武為共主，盆地外自成體系。",
        },
      },
    },
  }
  const DEFAULT_ERA = Object.keys(ERAS)[0]

  /* 每一類名稱從哪個縮放程度開始出現、放到多大就收起來 */
  /* 個別名稱可以在 places.json 寫 from／to 提早出現或晚點消失 */
  const SHOW: Record<string, [number, number]> = {
    continent: [-9, 3.25],
    isle: [1.75, 4.25],
    ocean: [-9, 99],
    sea: [1.25, 99],
    sunk: [1.75, 99],
    land1: [2.25, 3.25],
    land2: [3.25, 4.25],
    river1: [3.25, 99],
    cap: [4.25, 99],
    place: [4.25, 99],
    lake: [4.25, 99],
    river: [4.25, 99],
    small: [5, 99],
    cave: [5, 99],
    polity: [99, 99],
  }
  const HEIGHTS: [string, string][] = [
    ["0–150 m", "#fcedd6"],
    ["150–300 m", "#f6d299"],
    ["300–600 m", "#ebae5c"],
    ["600–1500 m", "#db822e"],
    ["1500–3000 m", "#bd5011"],
    ["3000 m 以上", "#8f2c04"],
  ]
  const KIND: Record<string, string> = {
    cap: "地名",
    place: "地景",
    river: "河流",
    lake: "湖泊",
    sea: "海域",
    ocean: "大洋",
    continent: "大陸與大島",
    isle: "大陸與大島",
    land1: "大地形",
    land2: "大地形",
    small: "小地形",
    river1: "河流",
    cave: "地下洞穴",
    sunk: "陸橋",
    polity: "政權",
  }
  const LINK_QUERY_OVERRIDE: Record<string, string> = {
    絲卡絲洛河: "絲卡絲洛",
  }

  const LEAFLET_CSS_URL = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"
  const LEAFLET_JS_URL = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"

  let leafletPromise: Promise<any> | null = null
  let contentIndexPromise: Promise<Record<string, ContentIndexEntry>> | null = null
  let activeCleanups: Array<() => void> = []

  function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text?: string,
    cls?: string,
  ): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    if (text) e.textContent = text
    if (cls) e.className = cls
    return e
  }

  function ensureLeafletCss(): void {
    if (document.querySelector('link[data-leaflet-css="true"]')) return
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = LEAFLET_CSS_URL
    link.setAttribute("data-leaflet-css", "true")
    document.head.appendChild(link)
  }

  function loadLeaflet(): Promise<any> {
    if (win.L) return Promise.resolve(win.L)
    if (!leafletPromise) {
      ensureLeafletCss()
      leafletPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>('script[data-leaflet-js="true"]')
        if (existing) {
          existing.addEventListener("load", () => resolve(win.L), { once: true })
          existing.addEventListener("error", () => {
            leafletPromise = null
            reject(new Error("Failed to load Leaflet"))
          }, { once: true })
          return
        }
        const script = document.createElement("script")
        script.src = LEAFLET_JS_URL
        script.async = true
        script.setAttribute("data-leaflet-js", "true")
        script.addEventListener("load", () => {
          if (win.L) resolve(win.L)
          else {
            leafletPromise = null
            reject(new Error("Leaflet did not register window.L"))
          }
        }, { once: true })
        script.addEventListener("error", () => {
          leafletPromise = null
          script.remove()
          reject(new Error("Failed to load Leaflet"))
        }, { once: true })
        document.head.appendChild(script)
      })
    }
    return leafletPromise
  }

  function getSiteRoot(): string {
    // 1) HTTP/HTTPS 下優先使用 Quartz 輸出的 data-basepath（本機為 ""、GitHub Pages 為 "/thrr"）
    const bp = document.body.getAttribute("data-basepath")
    if (bp !== null && /^https?:$/.test(window.location.protocol)) {
      const trimmed = bp.replace(/\/+$/, "")
      return `${window.location.origin}${trimmed}/`
    }
    // 2) Quartz 掛載的靜態目錄 URL（帶 data-persist="true"）
    if (win.quartzStaticUrl) {
      try {
        return new URL("../", win.quartzStaticUrl).href
      } catch {}
    }
    // 3) 備援：依目前頁面的 data-slug 層數反推網站根目錄
    const slug = (document.body.getAttribute("data-slug") || "").replace(/^\/+|\/+$/g, "")
    const parts = slug ? slug.split("/") : []
    const depth = Math.max(0, parts.length - 1)
    const prefix = depth === 0 ? "./" : "../".repeat(depth)
    return new URL(prefix, window.location.href).href
  }

  function loadContentIndex(siteRoot: string): Promise<Record<string, ContentIndexEntry>> {
    if (!contentIndexPromise) {
      const tryGlobal =
        typeof fetchData !== "undefined" && fetchData
          ? fetchData.then((data) => (data && Object.keys(data).length > 0 ? data : null)).catch(() => null)
          : Promise.resolve(null)

      contentIndexPromise = tryGlobal.then(async (data) => {
        if (data) return data
        const r = await fetch(`${siteRoot}static/contentIndex.json`)
        if (!r.ok) return {}
        return (await r.json()) as Record<string, ContentIndexEntry>
      }).catch(() => {
        contentIndexPromise = null
        return {}
      })
    }
    return contentIndexPromise
  }

  function isExcludedSlug(slug: string, currentSlug: string): boolean {
    if (!slug) return true
    if (slug === "404" || slug === "index" || slug.endsWith("/index")) return true
    if (slug === "tags" || slug.startsWith("tags/")) return true
    if (currentSlug && slug === currentSlug) return true
    return false
  }

  // 龜蛇王國傾滅記：不連目錄頁；各回要在 Obsidian 寫了 title 才連。
  // 沒寫 title 時，Quartz 會拿檔名當標題，所以「標題＝檔名」就是還沒寫。
  function isUnlistedChapter(slug: string, title?: string): boolean {
    if (!slug.startsWith("story/xuanwu/")) return false
    const file = slug.split("/").pop() || ""
    if (file === "00_龜蛇王國傾滅記回目") return true
    const plain = (s: string) => s.replace(/[\s_-]/g, "")
    return !title || plain(title) === plain(file)
  }

  function encodeSlugPath(slug: string): string {
    return slug
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/")
  }

  function parseMapConfig(raw: string): Record<string, string[]> {
    const out: Record<string, string[]> = {}
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const idx = trimmed.search(/[:：]/)
      if (idx === -1) continue
      const key = trimmed.slice(0, idx).replace(/\s/g, "")
      const val = trimmed
        .slice(idx + 1)
        .split(/[、,，]/)
        .map((x) => x.trim())
        .filter(Boolean)
      if (key) out[key] = val
    }
    return out
  }

  function resolveEraId(rawValues: string[] | undefined): string {
    const raw = rawValues?.[0]?.trim()
    if (!raw) return DEFAULT_ERA
    if (ERAS[raw]) return raw
    const compact = raw.replace(/\s+/g, "")
    for (const [id, era] of Object.entries(ERAS)) {
      if (era.label === raw || era.label.replace(/\s+/g, "") === compact) return id
    }
    console.warn(`[WorldMap] 地圖設定裡找不到年代：${raw}`)
    return DEFAULT_ERA
  }

  /* 把 SVG 讀成一串可以直接畫在 canvas 上的形狀（支援群組位移、CSS 樣式、線條） */
  async function loadSvg(url: string): Promise<SvgArt> {
    const r = await fetch(url)
    if (!r.ok) throw new Error(url)
    const parsed = new DOMParser().parseFromString(await r.text(), "image/svg+xml").documentElement
    const svg = document.importNode(parsed, true) as unknown as SVGSVGElement
    const vbAttr =
      svg.getAttribute("viewBox") ||
      `0 0 ${parseFloat(svg.getAttribute("width") || "0")} ${parseFloat(svg.getAttribute("height") || "0")}`
    const vb = vbAttr.split(/[\s,]+/).map(Number)
    svg.setAttribute("width", String(vb[2]))
    svg.setAttribute("height", String(vb[3]))
    svg.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;pointer-events:none"
    const host = el("div")
    host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden"
    host.append(svg)
    document.body.append(host)
    const shapes: SvgShape[] = []
    try {
      const ctm = svg.getScreenCTM()
      if (!ctm) throw new Error("SVG getScreenCTM returned null")
      const inv = ctm.inverse()
      for (const n of svg.querySelectorAll("path,polygon,polyline,rect,circle,ellipse,line")) {
        if (n.closest("defs,clipPath,mask,symbol")) continue
        const cs = getComputedStyle(n)
        if (cs.display === "none") continue
        const a = (k: string) => parseFloat(n.getAttribute(k) || "0") || 0
        let p: Path2D
        switch (n.tagName) {
          case "path":
            p = new Path2D(n.getAttribute("d") || "")
            break
          case "rect": {
            const rectEl = n as SVGRectElement
            p = new Path2D()
            p.rect(a("x"), a("y"), rectEl.width.baseVal.value, rectEl.height.baseVal.value)
            break
          }
          case "circle":
            p = new Path2D()
            p.arc(a("cx"), a("cy"), a("r"), 0, 7)
            break
          case "ellipse":
            p = new Path2D()
            p.ellipse(a("cx"), a("cy"), a("rx"), a("ry"), 0, 0, 7)
            break
          case "line":
            p = new Path2D()
            p.moveTo(a("x1"), a("y1"))
            p.lineTo(a("x2"), a("y2"))
            break
          default:
            p = new Path2D("M" + (n.getAttribute("points") || "").trim() + (n.tagName === "polygon" ? "Z" : ""))
        }
        const gEl = n as SVGGraphicsElement
        const nCtm = gEl.getScreenCTM()
        if (!nCtm) continue
        const m = inv.multiply(nCtm)
        const b = gEl.getBBox()
        const sw = cs.stroke !== "none" ? parseFloat(cs.strokeWidth) || 0 : 0
        const xs: number[] = []
        const ys: number[] = []
        const corners: [number, number][] = [
          [b.x - sw, b.y - sw],
          [b.x + b.width + sw, b.y - sw],
          [b.x - sw, b.y + b.height + sw],
          [b.x + b.width + sw, b.y + b.height + sw],
        ]
        for (const [x, y] of corners) {
          xs.push(m.a * x + m.c * y + m.e)
          ys.push(m.b * x + m.d * y + m.f)
        }
        shapes.push({
          p,
          m,
          sw,
          fill: cs.fill === "none" ? null : cs.fill,
          stroke: sw ? cs.stroke : null,
          rule: (cs.fillRule as CanvasFillRule) || "nonzero",
          cap: (cs.strokeLinecap as CanvasLineCap) || "butt",
          join: (cs.strokeLinejoin as CanvasLineJoin) || "miter",
          alpha: +cs.opacity || 0,
          x0: Math.min(...xs),
          x1: Math.max(...xs),
          y0: Math.min(...ys),
          y1: Math.max(...ys),
        })
      }
    } finally {
      host.remove()
    }
    return { vb, shapes }
  }

  function destroyAll(): void {
    const fns = activeCleanups
    activeCleanups = []
    for (const fn of fns) {
      try {
        fn()
      } catch (err) {
        console.warn("[WorldMap] cleanup error:", err)
      }
    }
  }

  function initRoot(root: HTMLElement): () => void {
    const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)
    const box = q<HTMLDivElement>(".mapbox")
    const mapEl = q<HTMLDivElement>(".wm-map")
    const gratEl = q<HTMLDivElement>(".grat")
    const eraWrap = q<HTMLElement>(".wm-era-wrap")
    const eraSel = q<HTMLSelectElement>(".wm-era")
    const themeSel = q<HTMLSelectElement>(".wm-theme")
    const bFull = q<HTMLButtonElement>(".wm-btn-full")
    const bHome = q<HTMLButtonElement>(".wm-btn-home")
    const bGlobe = q<HTMLButtonElement>(".wm-btn-globe")
    const globeHost = q<HTMLDivElement>(".globe")
    const gNames = q<HTMLDivElement>(".wm-g-names")
    const gIn = q<HTMLButtonElement>(".wm-g-in")
    const gOut = q<HTMLButtonElement>(".wm-g-out")
    const gFlat = q<HTMLButtonElement>(".toflat")
    const xyEl = q<HTMLDivElement>(".xy")
    const cardEl = q<HTMLDivElement>(".card")
    const hintEl = q<HTMLDivElement>(".hint")
    const chipsEl = q<HTMLDivElement>(".wm-chips")
    const noteEl = q<HTMLParagraphElement>(".wm-note")
    const keyEl = q<HTMLDivElement>(".key")
    const qInput = q<HTMLInputElement>(".wm-q")
    const hitsEl = q<HTMLDivElement>(".wm-hits")
    const indexEl = q<HTMLDivElement>(".wm-index")

    if (
      !box ||
      !mapEl ||
      !gratEl ||
      !themeSel ||
      !bFull ||
      !bHome ||
      !bGlobe ||
      !globeHost ||
      !gNames ||
      !gIn ||
      !gOut ||
      !gFlat ||
      !xyEl ||
      !cardEl ||
      !hintEl ||
      !chipsEl ||
      !noteEl ||
      !keyEl ||
      !qInput ||
      !hitsEl ||
      !indexEl
    ) {
      return () => {}
    }

    const boxEl = box
    const mapDiv = mapEl
    const gratDiv = gratEl
    const eraWrapEl = eraWrap
    const eraSelect = eraSel
    const themeSelect = themeSel
    const btnFull = bFull
    const btnHome = bHome
    const btnGlobe = bGlobe
    const gHost = globeHost
    const gNamesDiv = gNames
    const gInBtn = gIn
    const gOutBtn = gOut
    const gFlatBtn = gFlat
    const xyDiv = xyEl
    const cardDiv = cardEl
    const hintDiv = hintEl
    const chipsDiv = chipsEl
    const noteP = noteEl
    const keyDiv = keyEl
    const searchInput = qInput
    const hitsDiv = hitsEl
    const indexDiv = indexEl
    const gCanvas = gHost.querySelector("canvas")
    if (!gCanvas) return () => {}

    const siteRoot = getSiteRoot()
    const mapBaseUrl = `${siteRoot}assets/map/`
    const currentSlug = document.body.getAttribute("data-slug") || ""
    const cfg = parseMapConfig(root.getAttribute("data-config") || "")
    const eraIds = Object.keys(ERAS)

    // 只有一筆年代時隱藏年代選單
    if (eraWrapEl && eraSelect) {
      eraSelect.replaceChildren(
        ...eraIds.map((id) => {
          const o = el("option", ERAS[id].label)
          o.value = id
          return o
        }),
      )
      eraWrapEl.hidden = eraIds.length <= 1
    }

    const ac = new AbortController()
    const { signal } = ac
    const coarse = window.matchMedia("(pointer:coarse)").matches
    const calm = window.matchMedia("(prefers-reduced-motion:reduce)").matches

    let destroyed = false
    let hintTimer: number | undefined
    let eraId = resolveEraId(cfg["年代"])
    let currentEra: EraConfig = ERAS[eraId]
    let theme = Object.keys(currentEra.themes)[0] || "base"
    let eraSeq = 0
    let map: any = null
    let portalEl: HTMLDivElement | null = null
    let placeholderEl: HTMLDivElement | null = null
    let prevHtmlOverflow: string | null = null
    let cardSeq = 0
    let boxObserver: ResizeObserver | null = null
    let globeObserver: ResizeObserver | null = null
    let globeCleanup: (() => void) | null = null

    if (eraSelect) eraSelect.value = eraId

    const say = (t: string) => {
      hintDiv.textContent = t
      hintDiv.classList.add("on")
      if (hintTimer !== undefined) window.clearTimeout(hintTimer)
      hintTimer = window.setTimeout(() => hintDiv.classList.remove("on"), 900)
    }

    // 初始化高度與點位圖例
    keyDiv.replaceChildren()
    for (const [t, c] of HEIGHTS) {
      const d = el("div")
      const s = el("s", "", "h")
      s.style.background = c
      d.append(s, el("span", t))
      keyDiv.append(d)
    }
    for (const [t, c] of [
      ["地名", ""],
      ["地景", "k"],
    ] as [string, string][]) {
      const d = el("div")
      d.append(el("i", "", c), el("span", t))
      keyDiv.append(d)
    }

    const isFull = () => boxEl.classList.contains("full")

    const restoreFromPortal = () => {
      if (placeholderEl && placeholderEl.parentNode) {
        placeholderEl.parentNode.insertBefore(boxEl, placeholderEl)
        placeholderEl.remove()
      }
      placeholderEl = null
      if (portalEl) {
        portalEl.remove()
        portalEl = null
      }
    }

    const moveToPortal = () => {
      if (portalEl) return
      const rect = boxEl.getBoundingClientRect()
      placeholderEl = el("div", "", "wm-placeholder")
      placeholderEl.style.height = `${Math.max(380, Math.round(rect.height))}px`
      boxEl.parentNode?.insertBefore(placeholderEl, boxEl)
      portalEl = el("div", "", "world-map world-map-portal")
      portalEl.appendChild(boxEl)
      document.body.appendChild(portalEl)
    }

    // 防止 lightbox 處理地圖容器裡的任何 <img>（保留一般 <a> 連結換頁）
    boxEl.addEventListener(
      "click",
      (e) => {
        const target = e.target as HTMLElement | null
        if (target && target.tagName === "IMG") {
          e.stopPropagation()
        }
      },
      { capture: true, signal },
    )

    const cleanup = () => {
      if (destroyed) return
      destroyed = true
      cardSeq += 1
      eraSeq += 1
      ac.abort()
      if (hintTimer !== undefined) {
        window.clearTimeout(hintTimer)
        hintTimer = undefined
      }
      if (boxObserver) {
        boxObserver.disconnect()
        boxObserver = null
      }
      if (globeObserver) {
        globeObserver.disconnect()
        globeObserver = null
      }
      if (globeCleanup) {
        globeCleanup()
        globeCleanup = null
      }
      if (prevHtmlOverflow !== null) {
        document.documentElement.style.overflow = prevHtmlOverflow
        prevHtmlOverflow = null
      }
      boxEl.classList.remove("full")
      restoreFromPortal()
      if (map) {
        try {
          map.remove()
        } catch {}
        map = null
      }
    }

    // 開始非同步載入 Leaflet 與地圖資料
    ;(async () => {
      const L = await loadLeaflet()
      if (destroyed) return

      /* 圖磚層：每格只畫看得到的部分，所以放多大都清楚，手機也不會爆記憶體 */
      const SvgLayer = L.GridLayer.extend({
        initialize(cfgWorld: WorldConfig, art: SvgArt, opt: any) {
          this.cfg = cfgWorld
          this.art = art
          L.GridLayer.prototype.initialize.call(this, opt)
        },
        _initTile(t: HTMLCanvasElement) {
          L.GridLayer.prototype._initTile.call(this, t)
          // 多 1px 蓋住圖磚接縫
          t.style.width = t.style.height = "257px"
        },
        createTile(c: { x: number; y: number; z: number }) {
          const cv = document.createElement("canvas")
          const S = 257
          const q = Math.min(3, (window.devicePixelRatio || 1) * 1.25)
          cv.width = cv.height = Math.ceil(S * q)
          const g = cv.getContext("2d")
          if (!g) return cv
          const cfgWorld: WorldConfig = this.cfg
          const art: SvgArt = this.art
          const d = 360 / (512 * 2 ** c.z)
          const [vx, vy, vw, vh] = art.vb
          const ux = vw / (cfgWorld.east - cfgWorld.west)
          const uy = vh / (cfgWorld.north - cfgWorld.south)
          const left = vx + (-180 + c.x * 256 * d - cfgWorld.west) * ux
          const top = vy + (cfgWorld.north - (90 - c.y * 256 * d)) * uy
          const kx = q / (d * ux)
          const ky = q / (d * uy)
          const w = cv.width / kx
          const h = cv.height / ky
          const base = () => g.setTransform(kx, 0, 0, ky, -left * kx, -top * ky)
          base()
          g.beginPath()
          g.rect(vx, vy, vw, vh)
          g.clip()
          for (const s of art.shapes) {
            if (s.x1 < left || s.x0 > left + w || s.y1 < top || s.y0 > top + h) continue
            base()
            g.transform(s.m.a, s.m.b, s.m.c, s.m.d, s.m.e, s.m.f)
            g.globalAlpha = s.alpha
            if (s.fill) {
              g.fillStyle = s.fill
              g.fill(s.p, s.rule)
            }
            if (s.stroke) {
              g.strokeStyle = s.stroke
              g.lineWidth = Math.min(Math.max(s.sw, (0.8 * s.sw ** 0.5 * q) / kx), (5 * s.sw * q) / kx)
              g.lineCap = s.cap
              g.lineJoin = s.join
              g.stroke(s.p)
            }
          }
          return cv
        },
      })

      /* 經緯線 */
      const stepAt = (z: number) => (z < 0.5 ? 60 : z < 1.6 ? 30 : z < 4 ? 10 : z < 5.6 ? 5 : 1)
      const Grat = L.GridLayer.extend({
        createTile(c: { x: number; y: number; z: number }) {
          const cv = document.createElement("canvas")
          const q = window.devicePixelRatio || 1
          cv.width = cv.height = 256 * q
          const g = cv.getContext("2d")
          if (!g) return cv
          const d = 360 / (512 * 2 ** c.z)
          const st = stepAt(c.z)
          const l0 = -180 + c.x * 256 * d
          const t0 = 90 - c.y * 256 * d
          g.scale(q, q)
          g.strokeStyle = "rgba(255,255,255,.6)"
          g.beginPath()
          g.rect(0, 0, 256, Math.min(256, (t0 + 90) / d + 1))
          g.clip()
          const ln = (a: number, b: number, e: number, f: number, w: number) => {
            g.lineWidth = w
            g.beginPath()
            g.moveTo(a, b)
            g.lineTo(e, f)
            g.stroke()
          }
          for (let v = Math.ceil(l0 / st) * st; v < l0 + 256 * d; v += st) {
            const x = (v - l0) / d
            ln(x, 0, x, 256, 1)
          }
          for (let v = Math.floor(t0 / st) * st; v >= -90 && v > t0 - 256 * d; v -= st) {
            const y = (t0 - v) / d
            ln(0, y, 256, y, v === 0 ? 2 : 1)
          }
          return cv
        },
      })

      mapDiv.replaceChildren()
      map = L.map(mapDiv, {
        crs: L.CRS.EPSG4326,
        zoomSnap: 0.25,
        zoomDelta: 1,
        wheelPxPerZoomLevel: 90,
        minZoom: -1,
        maxZoom: currentEra.world.maxZoom,
        worldCopyJump: true,
        maxBounds: [
          [-90, -540],
          [90, 540],
        ],
        maxBoundsViscosity: 1,
        bounceAtZoomLimits: false,
        attributionControl: false,
        dragging: !coarse,
        touchZoom: true,
        zoomControl: false,
      })
      L.control.zoom({ position: "topleft", zoomInTitle: "放大", zoomOutTitle: "縮小" }).addTo(map)
      for (const [n, z] of [
        ["terrain", 240],
        ["overlaymap", 250],
        ["grid", 300],
      ] as [string, number][]) {
        const p: HTMLElement = map.createPane(n)
        p.style.zIndex = String(z)
        p.classList.add(`leaflet-${n}-pane`)
        if (n === "grid") p.style.pointerEvents = "none"
      }

      const fitZoom = () =>
        map.getBoundsZoom([
          [-90, -180],
          [90, 180],
        ])
      const coverZoom = () => Math.max(fitZoom(), Math.log2(Math.max(1, map.getSize().y) / 256))
      const home = (anim: boolean) => {
        map.setMinZoom(fitZoom())
        map.setView([0, -14], fitZoom(), { animate: anim && !calm })
      }
      const goTo = (ll: any, z: number) => {
        if (calm) map.setView(ll, z)
        else map.flyTo(ll, z, { duration: 1.1 })
      }

      map.setMinZoom(Math.min(fitZoom(), 0))
      map.setView([14, -14], Math.min(1.5, coverZoom()))
      map.setMinZoom(fitZoom())

      const inDetail = (d: DetailConfig, c: { lng: number; lat: number }) =>
        c.lng >= d.west && c.lng <= d.east && c.lat >= d.south && c.lat <= d.north
      const detailOn = true

      const sync = () => {
        if (!map || destroyed) return
        const z = map.getZoom()
        const c = map.getCenter()
        const cap = Math.max(
          currentEra.world.maxZoom,
          ...currentEra.details.filter((d) => detailOn && inDetail(d, c)).map((d) => d.maxZoom),
        )
        const next = Math.max(cap, z)
        if (next !== map.options.maxZoom) {
          map.options.maxZoom = next
          map.fire("zoomlevelschange")
        }
        boxEl.classList.toggle(
          "show-detail",
          detailOn && currentEra.details.some((d) => z >= d.from),
        )
      }

      const edges = () => {
        if (!map || destroyed) return
        if (boxEl.classList.contains("no-grat")) {
          gratDiv.replaceChildren()
          return
        }
        const b = map.getBounds()
        const s = map.getSize()
        const kids: HTMLElement[] = []
        const deg = (512 * 2 ** map.getZoom()) / 360
        let st = stepAt(Math.round(map.getZoom()))
        while (st * deg < 46) st += st
        const f = (v: number, p: string, n: string) =>
          v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? p : n}`
        for (let v = Math.ceil(b.getWest() / st) * st; v <= b.getEast(); v += st) {
          const x = map.latLngToContainerPoint([0, v]).x
          if (x < 70 || x > s.x - 110) continue
          const w = (((v + 540) % 360) + 360) % 360 - 180
          const e = el("span", Math.abs(w) === 180 ? "180°" : f(w, "E", "W"))
          e.style.cssText = `left:${x + 3}px;top:4px`
          kids.push(e)
        }
        for (
          let v = Math.ceil(Math.max(-90, b.getSouth()) / st) * st;
          v <= Math.min(90, b.getNorth());
          v += st
        ) {
          const y = map.latLngToContainerPoint([v, 0]).y
          if (y < 120 || y > s.y - 20) continue
          const e = el("span", f(v, "N", "S"))
          e.style.cssText = `right:6px;top:${y + 1}px`
          kids.push(e)
        }
        gratDiv.replaceChildren(...kids)
      }

      /* 會流動的名稱 */
      let land: Uint8Array | null = null
      const makeLand = (art: SvgArt) => {
        const c = document.createElement("canvas")
        c.width = 1800
        c.height = 900
        const g = c.getContext("2d", { willReadFrequently: true })
        if (!g) return
        const k = 1800 / art.vb[2]
        for (const a of art.shapes.slice(1)) {
          if (a.fill) {
            g.setTransform(
              k * a.m.a,
              k * a.m.b,
              k * a.m.c,
              k * a.m.d,
              k * (a.m.e - art.vb[0]),
              k * (a.m.f - art.vb[1]),
            )
            g.fill(a.p, a.rule)
          }
        }
        const d = g.getImageData(0, 0, 1800, 900).data
        land = new Uint8Array(1800 * 900)
        for (let i = 0; i < land.length; i++) land[i] = d[i * 4 + 3] > 100 ? 1 : 0
      }

      const isLand = (q: { lng: number; lat: number }) => {
        const x = Math.floor(((((q.lng + 180) % 360) + 360) % 360) * 5)
        const y = Math.floor((90 - q.lat) * 5)
        return y >= 0 && y < 900 && land && land[y * 1800 + Math.min(x, 1799)] === 1
      }

      const flow = (
        m: PlaceRecord,
        z: number,
        S: { x: number; y: number },
        hit: (r: number[]) => boolean,
      ): number[] | null => {
        const w = m.w
        const rectAt = (x: number, y: number) => [x - w / 2, y - 11, x + w / 2, y + 11]
        const free = (r: number[], sea: boolean) =>
          r[0] > 8 &&
          r[2] < S.x - 46 &&
          r[1] > 24 &&
          r[3] < S.y - 8 &&
          !(r[0] < 66 && r[1] < 120) &&
          !(r[2] > S.x - 122 && r[1] < 176) &&
          !hit(r) &&
          !(
            sea &&
            [0, 0.25, 0.5, 0.75, 1].some((a) =>
              [0, 0.5, 1].some((b) =>
                isLand(
                  map.containerPointToLatLng([
                    r[0] + (r[2] - r[0]) * a,
                    r[1] + (r[3] - r[1]) * b,
                  ]),
                ),
              ),
            )
          )
        const go = (q: [number, number]) => {
          m.mk.setLatLng(map.containerPointToLatLng(q))
          m.z = z
          return rectAt(q[0], q[1])
        }
        if (m.z === z) {
          const q = map.latLngToContainerPoint(m.mk.getLatLng())
          const r = rectAt(q.x, q.y)
          if (free(r, !!m.area)) return r
        }
        const turn = m.turn ?? 0
        const homePt = map.latLngToContainerPoint(
          m.far && z < 1.75 ? [m.far[0], m.far[1] + turn] : m.at,
        )
        const P = (la: number, lo: number) => map.latLngToContainerPoint([la, lo + turn])
        const c: [number, number][] = []
        if (m.area) {
          const [a, b, e, f] = m.area
          c.push([homePt.x, homePt.y])
          for (let i = 0; i <= 10; i++) {
            for (let j = 0; j <= 6; j++) {
              const q = P(b + ((f - b) * j) / 6, a + ((e - a) * i) / 10)
              c.push([q.x, q.y])
            }
          }
        } else if (m.line) {
          for (let i = 1; i < m.line.length; i++) {
            const a = P(m.line[i - 1][0], m.line[i - 1][1])
            const b = P(m.line[i][0], m.line[i][1])
            const dx = b.x - a.x
            const dy = b.y - a.y
            const len = Math.hypot(dx, dy)
            const n = Math.min(12, Math.max(1, Math.ceil(len / 40)))
            const steep = Math.abs(dy) > Math.abs(dx) * 0.6
            for (let k = 0; k < n; k++) {
              const t = (k + 0.5) / n
              const x = a.x + dx * t
              const y = a.y + dy * t
              if (x < -60 || y < -60 || x > S.x + 60 || y > S.y + 60) continue
              if (steep) c.push([x + w / 2 + 6, y], [x - w / 2 - 6, y])
              else c.push([x, y - 15], [x, y + 15])
            }
          }
        }
        c.sort(
          (a, b) =>
            Math.hypot(a[0] - homePt.x, a[1] - homePt.y) -
            Math.hypot(b[0] - homePt.x, b[1] - homePt.y),
        )
        const found = c.find((pt) => free(rectAt(pt[0], pt[1]), !!m.area))
        return found ? go(found) : null
      }

      const all: PlaceRecord[] = []
      const first = new Map<string, PlaceRecord>()
      const activeLayers: any[] = []
      const themeLayerCache: Record<string, Record<string, any>> = {}
      const eraCache: Record<string, EraData> = {}

      const getThemeCfg = (): ThemeConfig | undefined => currentEra.themes[theme]

      const layout = () => {
        if (!map || destroyed) return
        const z = map.getZoom()
        const S = map.getSize()
        const tCfg = getThemeCfg()
        const marks = all.filter((m) => {
          const tw = tCfg?.show?.[m.type]
          const range = (typeof tw === "function" ? tw(m) : tw) || [
            m.from ?? SHOW[m.type][0],
            m.to ?? SHOW[m.type][1],
          ]
          const [from, to] = range
          const p = map.latLngToContainerPoint(m.at)
          const on = z >= from && z < to && (!!m.area || !!m.line || (p.x > -80 && p.x < S.x + 80))
          m.e.classList.toggle("off", !on)
          return on
        })
        const used: number[][] = []
        const hit = (r: number[]) =>
          used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])
        boxEl.classList.toggle("mid", z >= 2.25)
        for (const m of marks) {
          if (m.type === "continent") m.w = m.name.length * (z >= 2.25 ? 15 : 18) + 4
        }
        const lead = tCfg?.lead
        const town = (m: PlaceRecord) => m.type === "cap" || m.type === "place"
        boxEl.classList.toggle("small-place", !!lead)
        if (lead) marks.sort((a, b) => Number(b.type === lead) - Number(a.type === lead))
        const pts = marks.map((m) => map.latLngToContainerPoint(m.at))
        marks.forEach((m, i) => {
          if (!m.name_only && !lead) {
            used.push([pts[i].x - 6, pts[i].y - 6, pts[i].x + 6, pts[i].y + 6])
          }
        })
        marks.forEach((m, i) => {
          if (m.area || m.line) {
            const r = flow(m, z, S, hit)
            m.e.classList.add("c")
            m.e.classList.toggle("hide", !r)
            if (r) used.push(r)
            return
          }
          const { x, y } = pts[i]
          const w = lead && town(m) ? m.name.length * 12 + 3 : m.w
          if (lead && town(m)) {
            const d = [x - 5, y - 5, x + 5, y + 5]
            if (hit(d)) {
              m.e.classList.add("off")
              return
            }
            used.push(d)
          }
          const opt: Record<string, number[]> = m.name_only
            ? { c: [x - w / 2, y - 10, x + w / 2, y + 10] }
            : {
                r: [x + 8, y - 10, x + 10 + w, y + 10],
                l: [x - 10 - w, y - 10, x - 8, y + 10],
                b: [x - w / 2, y + 7, x + w / 2, y + 27],
                t: [x - w / 2, y - 27, x + w / 2, y - 7],
              }
          const k = Object.keys(opt).find((key) => !hit(opt[key]))
          m.e.classList.remove("r", "l", "t", "b", "c", "hide")
          if (k) {
            used.push(opt[k])
            m.e.classList.add(k)
          } else {
            m.e.classList.add(m.name_only ? "c" : "r", "hide")
          }
        })
      }

      const fmt = (ll: { lat: number; lng: number }) => {
        const w = L.Util.wrapNum(ll.lng, [-180, 180], true)
        return `${Math.abs(ll.lat).toFixed(1)}°${ll.lat < 0 ? "S" : "N"} ${Math.abs(w).toFixed(1)}°${w < 0 ? "W" : "E"}`
      }

      const above = (ll: any, z: number) =>
        window.innerWidth < 600
          ? map.unproject(map.project(ll, z).add([0, cardDiv.offsetHeight / 2]), z)
          : ll

      const openCard = (m: PlaceRecord | null) => {
        cardSeq += 1
        const seq = cardSeq
        all.forEach((k) => k.e.classList.toggle("on", !!m && k.name === m.name))
        cardDiv.hidden = !m
        xyDiv.hidden = true
        if (!m) return

        const x = el("button", "✕")
        x.type = "button"
        x.setAttribute("aria-label", "關閉")
        x.onclick = () => openCard(null)
        cardDiv.replaceChildren(
          el("strong", m.name),
          el("small", `${KIND[m.type] || m.type}${m.note ? `（${m.note}）` : ""}　${fmt(m.ll)}`),
          x,
        )
        if (m.text) cardDiv.append(el("div", m.text))
        cardDiv.scrollTop = 0

        if (m.nolink) return

        const needle = LINK_QUERY_OVERRIDE[m.name] ?? m.query ?? m.name
        const max = window.innerWidth < 600 && !isFull() ? 3 : 5
        const status = el("div", "查詢相關頁面中…")
        cardDiv.append(status)

        loadContentIndex(siteRoot).then((index) => {
          if (destroyed || seq !== cardSeq) return
          status.remove()
          const matches: [string, string, boolean][] = []
          for (const [slug, entry] of Object.entries(index)) {
            if (isExcludedSlug(slug, currentSlug)) continue
            if (isUnlistedChapter(slug, entry?.title)) continue
            const title = (entry?.title || slug.split("/").pop() || slug).replace(/_/g, " ")
            const content = entry?.content || ""
            const inTitle = title.includes(needle)
            if (inTitle || content.includes(needle)) {
              matches.push([title, slug, inTitle])
            }
          }
          matches.sort((a, b) => {
            if (a[2] !== b[2]) return a[2] ? -1 : 1
            return a[1].localeCompare(b[1], "zh-Hant-TW", { numeric: true })
          })
          if (matches.length > 0) {
            const u = el("ul")
            cardDiv.append(el("small", "提到這個名稱的頁面"))
            for (const [t, s] of matches.slice(0, max)) {
              const li = el("li")
              const a = el("a", t)
              a.href = `${siteRoot}${encodeSlugPath(s)}`
              a.setAttribute("data-no-popover", "true")
              li.append(a)
              u.append(li)
            }
            if (matches.length > max) {
              u.append(el("li", `還有 ${matches.length - max} 頁`))
            }
            cardDiv.append(u)
          } else {
            cardDiv.append(el("div", "還沒有頁面提到這裡。"))
          }
        })
      }

      map.on("move zoom", () => {
        sync()
        edges()
      })
      map.on("zoomend moveend resize", layout)
      map.on("click", (e: any) => {
        openCard(null)
        xyDiv.hidden = false
        xyDiv.textContent = fmt(e.latlng)
      })
      if (!coarse) {
        map.on("mousemove", (e: any) => {
          if (cardDiv.hidden) {
            xyDiv.hidden = false
            xyDiv.textContent = fmt(e.latlng)
          }
        })
      }

      // 防止頁面捲動被地圖搶走
      mapDiv.addEventListener(
        "wheel",
        (e) => {
          if (isFull() || e.ctrlKey || e.metaKey) return
          e.stopImmediatePropagation()
          say(
            /Mac/.test(navigator.platform)
              ? "按住 ⌘ 再滾動，就能縮放地圖"
              : "按住 Ctrl 再滾動，就能縮放地圖",
          )
        },
        { capture: true, passive: true, signal },
      )
      if (coarse) {
        mapDiv.addEventListener(
          "touchmove",
          (e) => {
            if (e.touches.length === 1 && !isFull()) say("用兩指移動和縮放地圖")
            else hintDiv.classList.remove("on")
          },
          { passive: true, signal },
        )
      }

      const full = (on: boolean) => {
        if (!map || on === isFull()) return
        const c = map.getCenter()
        const z = map.getZoom()
        if (on) {
          prevHtmlOverflow = document.documentElement.style.overflow
          moveToPortal()
          boxEl.classList.add("full")
          document.documentElement.style.overflow = "hidden"
        } else {
          boxEl.classList.remove("full")
          restoreFromPortal()
          document.documentElement.style.overflow = prevHtmlOverflow ?? ""
          prevHtmlOverflow = null
        }
        btnFull.textContent = on ? "離開全螢幕" : "全螢幕"
        if (coarse) map.dragging[on ? "enable" : "disable"]()
        map.invalidateSize({ animate: false })
        map.setMinZoom(fitZoom())
        map.setView(c, Math.max(z, fitZoom()), { animate: false })
        layout()
        edges()
        Globe.ask()
      }

      /* ========= 星球：正射投影 ========= */
      const Globe = (() => {
        const D = Math.PI / 180
        const MAX = 3
        const st = { on: false, lon: -14, lat: 20, k: 1, moved: false, W: 0 }
        let gl: WebGL2RenderingContext | null = null
        let prog: WebGLProgram | null = null
        let tex: WebGLTexture | null = null
        let buf: WebGLBuffer | null = null
        const U: Record<string, WebGLUniformLocation | null> = {}
        let art: SvgArt | null = null
        let list: PlaceRecord[] = []
        let queued = false
        let drawRaf = 0
        let spinRaf = 0

        const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`
        const FS = `#version 300 es
precision highp float; uniform vec2 size; uniform float R, lon0, lat0, lod, grat; uniform sampler2D map; out vec4 o;
const float PI = 3.14159265;
void main(){
  vec2 p = (gl_FragCoord.xy - size * .5) / R; float r = length(p), edge = clamp((1. - r) * R + .5, 0., 1.);
  if (edge <= 0.) { float a = exp(-(r - 1.) * 16.) * .28; o = vec4(vec3(.074,.133,.165) + a * vec3(.45,.62,.66), 1.); return; }
  p /= max(1., r); float z = sqrt(max(0., 1. - dot(p, p)));
  float y = p.y * cos(lat0) + z * sin(lat0), zz = z * cos(lat0) - p.y * sin(lat0);
  float lat = asin(clamp(y, -1., 1.)), lon = lon0 + atan(p.x, zz);
  vec3 c = textureLod(map, vec2(lon / (2. * PI) + .5, .5 - lat / PI), lod).rgb;
  float s = PI / 6., px = 1. / R, a = abs(mod(lat + s * .5, s) - s * .5), b = abs(mod(lon + s * .5, s) - s * .5) * cos(lat);
  float w = abs(lat) < .1 ? 1.6 : .8, g = max(1. - smoothstep(w * px * .5, (w + 1.) * px, a), (1. - smoothstep(.4 * px, 1.8 * px, b)) * step(abs(lat), PI * .47));
  c = mix(c, vec3(1.), g * .45 * grat);
  c *= mix(.55, 1., pow(z, .55));
  o = vec4(mix(vec3(.2,.3,.34), c, edge), 1.);
}`

        const uploadTexture = () => {
          if (!gl || !art || gl.isContextLost()) return
          const W = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE))
          const t = document.createElement("canvas")
          t.width = W
          t.height = W / 2
          st.W = W
          const g = t.getContext("2d")
          if (g) {
            const k = W / art.vb[2]
            for (const a of art.shapes) {
              g.setTransform(
                k * a.m.a,
                k * a.m.b,
                k * a.m.c,
                k * a.m.d,
                k * (a.m.e - art.vb[0]),
                k * (a.m.f - art.vb[1]),
              )
              g.globalAlpha = a.alpha
              if (a.fill) {
                g.fillStyle = a.fill
                g.fill(a.p, a.rule)
              }
              if (a.stroke) {
                g.strokeStyle = a.stroke
                g.lineWidth = Math.max(a.sw, 1 / k)
                g.lineJoin = "round"
                g.stroke(a.p)
              }
            }
          }
          if (tex) gl.deleteTexture(tex)
          tex = gl.createTexture()
          gl.bindTexture(gl.TEXTURE_2D, tex)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t)
          gl.generateMipmap(gl.TEXTURE_2D)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
          t.width = t.height = 0
        }

        const setup = (): boolean => {
          if (!art) return false
          gl = gCanvas.getContext("webgl2", { antialias: false })
          if (!gl) return false
          prog = gl.createProgram()
          if (!prog) return false
          for (const [t, src] of [
            [gl.VERTEX_SHADER, VS],
            [gl.FRAGMENT_SHADER, FS],
          ] as [number, string][]) {
            const h = gl.createShader(t)
            if (!h) continue
            gl.shaderSource(h, src)
            gl.compileShader(h)
            if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) {
              console.error(gl.getShaderInfoLog(h))
            }
            gl.attachShader(prog, h)
            gl.deleteShader(h)
          }
          gl.linkProgram(prog)
          gl.useProgram(prog)
          buf = gl.createBuffer()
          gl.bindBuffer(gl.ARRAY_BUFFER, buf)
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
          const l = gl.getAttribLocation(prog, "p")
          gl.enableVertexAttribArray(l)
          gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0)
          for (const n of ["size", "R", "lon0", "lat0", "lod", "grat"]) {
            U[n] = gl.getUniformLocation(prog, n)
          }
          uploadTexture()
          return true
        }

        const radius = () => (Math.min(gHost.clientWidth, gHost.clientHeight) / 2) * 0.93 * st.k

        const draw = () => {
          queued = false
          drawRaf = 0
          if (destroyed || !st.on || !gl || gl.isContextLost()) return
          const w = gHost.clientWidth
          const h = gHost.clientHeight
          if (w <= 0 || h <= 0) return
          const q = Math.min(3, window.devicePixelRatio || 1)
          const R = radius()
          if (gCanvas.width !== Math.round(w * q) || gCanvas.height !== Math.round(h * q)) {
            gCanvas.width = Math.round(w * q)
            gCanvas.height = Math.round(h * q)
          }
          gl.viewport(0, 0, gCanvas.width, gCanvas.height)
          gl.uniform2f(U.size, gCanvas.width, gCanvas.height)
          gl.uniform1f(U.R, R * q)
          gl.uniform1f(U.lon0, st.lon * D)
          gl.uniform1f(U.lat0, st.lat * D)
          gl.uniform1f(U.lod, Math.max(0, Math.log2(st.W / (2 * Math.PI * R * q)) + 0.2))
          gl.uniform1f(U.grat, boxEl.classList.contains("no-grat") ? 0 : 1)
          gl.drawArrays(gl.TRIANGLES, 0, 3)

          const used: number[][] = []
          const sl = Math.sin(st.lat * D)
          const cl = Math.cos(st.lat * D)
          for (const m of list) {
            const [la, lo] = m.far && st.k < 1.4 ? m.far : [m.lat, m.lon]
            const a = la * D
            const b = (lo - st.lon) * D
            const z = sl * Math.sin(a) + cl * Math.cos(a) * Math.cos(b)
            let show = z > 0.22 && st.k >= m.near
            if (show) {
              const x = w / 2 + R * Math.cos(a) * Math.sin(b)
              const y = h / 2 - R * (cl * Math.sin(a) - sl * Math.cos(a) * Math.cos(b))
              const dot = m.type === "cap"
              const r = dot
                ? [x - 6, y - 10, x + 12 + m.w, y + 10]
                : [x - m.w / 2, y - 10, x + m.w / 2, y + 10]
              show =
                r[2] > 0 &&
                r[0] < w &&
                !used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])
              if (show) {
                used.push(r)
                m.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
                m.e.style.opacity = Math.min(1, (z - 0.22) * 6).toFixed(2)
              }
            }
            m.e.classList.toggle("off", !show)
          }
          gInBtn.disabled = st.k >= MAX
          gOutBtn.disabled = st.k <= 1
          gFlatBtn.hidden = st.k < MAX - 0.05
        }

        const ask = () => {
          if (destroyed || queued) return
          queued = true
          drawRaf = requestAnimationFrame(draw)
        }

        const turn = (dx: number, dy: number) => {
          const R = Math.max(1, radius())
          st.lon = L.Util.wrapNum(
            st.lon - dx / R / D / Math.max(0.35, Math.cos(st.lat * D)),
            [-180, 180],
          )
          st.lat = Math.max(-90, Math.min(90, st.lat + dy / R / D))
          st.moved = true
          ask()
        }

        const zoom = (k: number) => {
          st.k = Math.max(1, Math.min(MAX, k))
          st.moved = true
          ask()
        }

        const spin = (lon: number, lat: number, k = st.k) => {
          if (spinRaf) cancelAnimationFrame(spinRaf)
          const a = { ...st }
          const dl = L.Util.wrapNum(lon - a.lon, [-180, 180], true)
          const t0 = performance.now()
          const T = calm ? 1 : 700
          st.moved = true
          const f = (t: number) => {
            if (destroyed || !st.on) {
              spinRaf = 0
              return
            }
            const u = Math.min(1, (t - t0) / T)
            const e = u * u * (3 - 2 * u)
            st.lon = L.Util.wrapNum(a.lon + dl * e, [-180, 180], true)
            st.lat = a.lat + (lat - a.lat) * e
            st.k = a.k + (k - a.k) * e
            draw()
            if (u < 1 && st.on) spinRaf = requestAnimationFrame(f)
            else spinRaf = 0
          }
          spinRaf = requestAnimationFrame(f)
        }

        const toggle = (on: boolean, plus = 0) => {
          if (on === st.on) return
          const flatZoom = Math.log2(Math.max(1, radius()) * D / (512 / 360)) + plus
          if (on) {
            const c = map.getCenter()
            st.lon = L.Util.wrapNum(c.lng, [-180, 180], true)
            st.lat = Math.max(-60, Math.min(60, c.lat))
            st.k = 1
            st.moved = false
            gHost.hidden = false
            xyDiv.hidden = true
            if (!gl && !setup()) {
              gHost.hidden = true
              say("這個瀏覽器不能顯示星球")
              return
            }
          } else {
            if (spinRaf) {
              cancelAnimationFrame(spinRaf)
              spinRaf = 0
            }
            gHost.hidden = true
          }
          st.on = on
          boxEl.classList.toggle("is-globe", on)
          btnGlobe.textContent = on ? "看平面圖" : "看星球"
          themeSelect.disabled = on
          openCard(null)
          if (on) {
            draw()
            gHost.focus({ preventScroll: true })
          } else if (st.moved) {
            map.setView(
              [st.lat, st.lon],
              Math.max(map.getMinZoom(), Math.round(flatZoom * 4) / 4),
              { animate: false },
            )
          }
        }

        // 操作：單指左右滑轉動，上下滑還給頁面；兩指往任何方向轉動和縮放
        let T: { n: number; x: number; y: number; d: number; mode: string | null } | null = null
        const pt = (e: TouchEvent) => {
          const a = Array.from(e.touches)
          return {
            n: a.length,
            x: a.reduce((s, t) => s + t.clientX, 0) / a.length,
            y: a.reduce((s, t) => s + t.clientY, 0) / a.length,
            d: a.length > 1 ? Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY) : 0,
          }
        }
        const start = (e: TouchEvent) => {
          if (!e.touches.length) {
            T = null
            return
          }
          T = { ...pt(e), mode: e.touches.length > 1 || isFull() ? "turn" : null }
          if (T.n > 1) e.preventDefault()
        }
        gHost.addEventListener("touchstart", start, { passive: false, signal })
        gHost.addEventListener("touchend", start, { signal })
        gHost.addEventListener("touchcancel", () => { T = null }, { signal })
        gHost.addEventListener(
          "touchmove",
          (e) => {
            if (!T || T.mode === "page") return
            const p = pt(e)
            if (p.n !== T.n) {
              T = { ...p, mode: "turn" }
              return
            }
            const dx = p.x - T.x
            const dy = p.y - T.y
            if (!T.mode) {
              if (Math.hypot(dx, dy) < 6) return
              if (Math.abs(dy) > Math.abs(dx)) {
                T.mode = "page"
                return
              }
              T.mode = "turn"
            }
            e.preventDefault()
            if (p.d && T.d) st.k = Math.max(1, Math.min(MAX, (st.k * p.d) / T.d))
            turn(dx, dy)
            T = { ...p, mode: "turn" }
          },
          { passive: false, signal },
        )

        let M: [number, number] | null = null
        gHost.addEventListener(
          "mousedown",
          (e) => {
            const target = e.target as HTMLElement | null
            if (e.button || target?.closest("button")) return
            M = [e.clientX, e.clientY]
            gHost.classList.add("drag")
            e.preventDefault()
            gHost.focus({ preventScroll: true })
          },
          { signal },
        )
        window.addEventListener(
          "mousemove",
          (e) => {
            if (!M) return
            turn(e.clientX - M[0], e.clientY - M[1])
            M = [e.clientX, e.clientY]
          },
          { signal },
        )
        window.addEventListener(
          "mouseup",
          () => {
            M = null
            gHost.classList.remove("drag")
          },
          { signal },
        )
        gHost.addEventListener(
          "wheel",
          (e) => {
            if (!(isFull() || e.ctrlKey || e.metaKey)) {
              say(
                /Mac/.test(navigator.platform)
                  ? "按住 ⌘ 再滾動，就能縮放"
                  : "按住 Ctrl 再滾動，就能縮放",
              )
              return
            }
            e.preventDefault()
            zoom(st.k * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006))
          },
          { passive: false, signal },
        )
        gHost.addEventListener(
          "keydown",
          (e) => {
            const moveMap: Record<string, [number, number]> = {
              ArrowLeft: [40, 0],
              ArrowRight: [-40, 0],
              ArrowUp: [0, 40],
              ArrowDown: [0, -40],
            }
            const k = moveMap[e.key]
            if (k) {
              e.preventDefault()
              turn(k[0], k[1])
            } else if (e.key === "+" || e.key === "=") {
              zoom(st.k * 1.3)
            } else if (e.key === "-") {
              zoom(st.k / 1.3)
            }
          },
          { signal },
        )
        gInBtn.addEventListener("click", () => zoom(st.k * 1.5), { signal })
        gOutBtn.addEventListener("click", () => zoom(st.k / 1.5), { signal })
        gFlatBtn.addEventListener("click", () => toggle(false, 1), { signal })
        btnGlobe.addEventListener("click", () => toggle(!st.on), { signal })

        gCanvas.addEventListener("webglcontextlost", (e) => e.preventDefault(), { signal })
        gCanvas.addEventListener(
          "webglcontextrestored",
          () => {
            if (!destroyed) {
              setup()
              ask()
            }
          },
          { signal },
        )

        globeObserver = new ResizeObserver(ask)
        globeObserver.observe(gHost)

        globeCleanup = () => {
          if (drawRaf) {
            cancelAnimationFrame(drawRaf)
            drawRaf = 0
          }
          if (spinRaf) {
            cancelAnimationFrame(spinRaf)
            spinRaf = 0
          }
          queued = false
          gHost.classList.remove("drag")
          gNamesDiv.replaceChildren()
          if (gl) {
            try {
              if (!gl.isContextLost()) {
                if (tex) gl.deleteTexture(tex)
                if (buf) gl.deleteBuffer(buf)
                if (prog) gl.deleteProgram(prog)
                gl.getExtension("WEBGL_lose_context")?.loseContext()
              }
            } catch {}
            gl = null
            tex = null
            buf = null
            prog = null
          }
        }

        return {
          st,
          ask,
          spin,
          toggle,
          home: () => spin(-14, 20, 1),
          init(a: SvgArt, ps: PlaceInput[]) {
            art = a
            gNamesDiv.replaceChildren()
            const nearMap: Record<string, number> = {
              continent: 1,
              isle: 1,
              ocean: 1,
              sunk: 1.4,
              land1: 1.4,
              sea: 1.4,
            }
            const order = ["continent", "ocean", "isle", "land1", "sunk", "cap", "sea"]
            const wideMap: Record<string, number> = { ocean: 19, continent: 16, land1: 16 }
            list = ps
              .filter((p) => nearMap[p.type] || (p.from !== undefined && p.from <= 2.25))
              .map((p) => {
                const e = el("span", "", `pl ${p.type} off ${p.type === "cap" ? "r" : "c"}`)
                if (p.type === "cap") e.append(el("i"))
                e.append(el("b", p.name))
                const m: PlaceRecord = {
                  ...p,
                  e,
                  near: p.near || nearMap[p.type] || 2,
                  ll: L.latLng(p.lat, p.lon),
                  w: p.name.length * (wideMap[p.type] || 15),
                }
                e.onclick = () => openCard(m)
                gNamesDiv.append(e)
                return m
              })
              .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
            if (gl && !gl.isContextLost()) {
              uploadTexture()
              ask()
            }
          },
        }
      })()

      const grat = new Grat({
        pane: "grid",
        minZoom: -3,
        minNativeZoom: -1,
        updateWhenZooming: false,
      }).addTo(map)

      const wideMap: Record<string, number> = {
        continent: 18,
        isle: 15,
        ocean: 23,
        sea: 17,
        sunk: 15,
        land1: 21,
        land2: 18,
        river: 16,
        river1: 16,
        polity: 15,
      }
      const addName = (p: PlaceInput) => {
        const nameOnly = !["cap", "place"].includes(p.type)
        const wide = wideMap[p.type] || 15
        let m: PlaceRecord | undefined
        for (const turn of [0, -360, 360]) {
          // 世界左右相連，所以左右各多放一份
          const e = el("span", "", `pl ${p.type}`)
          if (!nameOnly) e.append(el("i"))
          e.append(el("b", p.name))
          const k: PlaceRecord = {
            ...p,
            e,
            name_only: nameOnly,
            ll: L.latLng(p.lat, p.lon),
            turn,
            at: L.latLng(p.lat, p.lon + turn),
            w: p.name.length * wide + 4,
            near: p.near ?? 2,
          }
          k.mk = L.marker(k.at, {
            icon: L.divIcon({ html: e, className: "", iconSize: [0, 0] }),
            title: p.name,
            alt: p.name,
            keyboard: !turn,
          })
            .addTo(map)
            .on("click", () => {
              openCard(k)
              const at = k.mk.getLatLng()
              const pt = map.latLngToContainerPoint(at)
              if (
                pt.y > map.getSize().y - cardDiv.offsetHeight - 24 &&
                (window.innerWidth < 600 || pt.x < 400)
              ) {
                map.panTo(window.innerWidth < 600 ? above(at, map.getZoom()) : at, {
                  animate: !calm,
                })
              }
            })
          all.push(k)
          if (!m) m = k
        }
        if (m) first.set(p.name, m)
      }

      const NEAR: Record<string, number> = {
        continent: 1.75,
        isle: 2.5,
        ocean: 1.5,
        sea: 2.5,
        sunk: 2.75,
        land1: 2.5,
        land2: 3.5,
        river1: 4,
        river: 4.75,
        lake: 4.75,
        small: 5.25,
        cave: 5.25,
        polity: 4.75,
      }

      const setTheme = async (id: string, move = true) => {
        const t = currentEra.themes[id]
        if (!t || destroyed) return
        const eraThemes = (themeLayerCache[eraId] ??= {})
        const old = eraThemes[theme]
        if (t.shapes && !eraThemes[id]) {
          const art = await loadSvg(`${mapBaseUrl}${t.shapes}`)
          if (destroyed || !currentEra.themes[id]) return
          eraThemes[id] = new SvgLayer(currentEra.world, art, {
            minZoom: -3,
            minNativeZoom: -1,
            updateWhenZooming: false,
            keepBuffer: 1,
            pane: "terrain",
          })
        }
        if (old) old.remove()
        if (eraThemes[id]) eraThemes[id].addTo(map)
        theme = id
        // 透明度設在整層，圖磚接縫才不會變深
        map.getPane("terrain").style.opacity = String(t.opacity ?? 1)
        themeSelect.value = id
        openCard(null)
        boxEl.classList.toggle("gray-base", id !== "base")
        keyDiv.classList.toggle("gray", id !== "base")
        noteP.textContent = t.note || ""
        keyDiv.querySelectorAll(".t").forEach((e) => e.remove())
        keyDiv.prepend(
          ...(t.key || []).map(([n, c]) => {
            const d = el("div", "", "t")
            const s = el("s")
            s.style.background = c
            d.append(s, el("span", n))
            return d
          }),
        )
        if (move && t.view) map.fitBounds(t.view, { animate: false })
        sync()
        edges()
        layout()
      }

      const jump = async (m: PlaceRecord) => {
        boxEl.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" })
        if (Globe.st.on) {
          if (["continent", "isle", "ocean", "sea"].includes(m.type)) {
            openCard(m)
            Globe.spin(m.ll.lng, m.ll.lat)
            return
          }
          Globe.toggle(false)
        }
        const themeShow = getThemeCfg()?.show?.[m.type]
        const hiddenInTheme = Array.isArray(themeShow) && themeShow[0] === 99
        const need = m.theme || (theme !== "base" && hiddenInTheme ? "base" : theme)
        if (need !== theme && currentEra.themes[need]) await setTheme(need, false)
        if (destroyed) return
        openCard(m)
        const z = NEAR[m.type] || 5
        goTo(above(m.ll, z), z)
      }

      const find = () => {
        const term = searchInput.value.trim()
        return term
          ? Array.from(first.values())
              .filter((m) => m.name.includes(term))
              .sort((a, b) => a.name.indexOf(term) - b.name.indexOf(term) || a.name.length - b.name.length)
              .slice(0, 10)
          : []
      }

      const renderHits = () => {
        const r = find()
        hitsDiv.replaceChildren(
          ...r.map((m) => {
            const b = el("button", m.name)
            b.type = "button"
            b.append(el("small", KIND[m.type] || m.type))
            b.onclick = () => {
              jump(m).catch((err) => console.error(err))
            }
            return b
          }),
          ...(!r.length && searchInput.value.trim() ? [el("span", "地圖上沒有這個名稱。")] : []),
        )
      }

      const clearEraLayers = () => {
        for (const layer of activeLayers) {
          try {
            layer.remove()
          } catch {}
        }
        activeLayers.length = 0
        const prevThemes = themeLayerCache[eraId]
        if (prevThemes) {
          for (const layer of Object.values(prevThemes)) {
            try {
              layer.remove()
            } catch {}
          }
        }
        for (const m of all) {
          try {
            m.mk?.remove()
          } catch {}
        }
        all.length = 0
        first.clear()
      }

      const loadEraData = async (targetEra: EraConfig, id: string): Promise<EraData> => {
        if (eraCache[id]) return eraCache[id]
        const [worldArt, rawPlaces, ...detailArts] = await Promise.all([
          loadSvg(`${mapBaseUrl}${targetEra.world.file}`),
          fetch(`${mapBaseUrl}${targetEra.places}`).then((r) => {
            if (!r.ok) throw new Error(targetEra.places)
            return r.json() as Promise<PlaceInput[]>
          }),
          ...targetEra.details.map((d) => loadSvg(`${mapBaseUrl}${d.file}`)),
        ])
        const themeNames: Record<string, PlaceInput[]> = {}
        for (const [tid, t] of Object.entries(targetEra.themes)) {
          if (t.names) {
            const r = await fetch(`${mapBaseUrl}${t.names}`)
            if (!r.ok) throw new Error(t.names)
            themeNames[tid] = (await r.json()) as PlaceInput[]
          }
        }
        const data: EraData = { worldArt, places: rawPlaces, detailArts, themeNames }
        eraCache[id] = data
        return data
      }

      const setEra = async (id: string, keepView: boolean) => {
        const targetEra = ERAS[id]
        if (!targetEra || destroyed) return
        eraSeq += 1
        const seq = eraSeq
        const savedCenter = keepView ? map.getCenter() : null
        const savedZoom = keepView ? map.getZoom() : null

        const data = await loadEraData(targetEra, id)
        if (destroyed || seq !== eraSeq) return

        // 套用 ```map 設定（複本，避免污染快取）
        const ps = data.places.map((p) => ({ ...p }))
        for (const [key, from] of [
          ["第2層", 2.25],
          ["第3層", 3.25],
        ] as [string, number][]) {
          for (const n of cfg[key] || []) {
            const p = ps.find((item) => item.name === n)
            if (p) p.from = from
            else if (!keepView) console.warn(`[WorldMap] 地圖設定裡找不到：${n}`)
          }
        }
        const isTown = (p: PlaceInput) => p.type === "cap" || p.type === "place"
        const atIdx = ps.findIndex(isTown)
        if (atIdx >= 0) {
          const tops = ps
            .filter((p) => isTown(p) && p.from !== undefined)
            .sort((a, b) => (a.from ?? 0) - (b.from ?? 0))
          ps.splice(
            0,
            ps.length,
            ...ps.slice(0, atIdx).filter((p) => !tops.includes(p)),
            ...tops,
            ...ps.slice(atIdx).filter((p) => !tops.includes(p)),
          )
        }

        clearEraLayers()
        eraId = id
        currentEra = targetEra
        if (eraSelect) eraSelect.value = id

        // 底圖
        const baseLayer = new SvgLayer(targetEra.world, data.worldArt, {
          minZoom: -3,
          minNativeZoom: -1,
          updateWhenZooming: false,
          keepBuffer: 1,
        }).addTo(map)
        activeLayers.push(baseLayer)

        makeLand(data.worldArt)
        Globe.init(data.worldArt, ps)

        // 細圖
        targetEra.details.forEach((d, i) => {
          const b = [
            [d.south, d.west],
            [d.north, d.east],
          ]
          const frameLayer = new (L.Layer.extend({
            onAdd(m: any) {
              this.e = el("div", "", "frame leaflet-interactive")
              this.e.style.position = "absolute"
              this.e.append(el("span", `${d.name}：點一下放大`))
              m.getPane("markerPane").append(this.e)
              L.DomEvent.on(this.e, "click", (ev: Event) => {
                L.DomEvent.stop(ev)
                goTo(
                  L.latLngBounds(b).getCenter(),
                  Math.min(d.maxZoom, Math.max(d.from + 0.25, m.getBoundsZoom(b))),
                )
              })
              this.pos()
            },
            onRemove() {
              this.e.remove()
            },
            getEvents() {
              return { zoom: this.pos, viewreset: this.pos, zoomend: this.pos }
            },
            pos() {
              const a = map.latLngToLayerPoint([d.north, d.west])
              const z = map.latLngToLayerPoint([d.south, d.east])
              L.DomUtil.setPosition(this.e, a)
              this.e.style.width = `${z.x - a.x}px`
              this.e.style.height = `${z.y - a.y}px`
            },
          }))().addTo(map)
          const detailLayer = new SvgLayer(d, data.detailArts[i], {
            pane: "overlaymap",
            bounds: b,
            noWrap: true,
            minZoom: Math.round(d.from),
            maxZoom: 20,
            updateWhenZooming: false,
            keepBuffer: 1,
          }).addTo(map)
          activeLayers.push(frameLayer, detailLayer)
        })

        // 地名與主題名稱
        ps.forEach(addName)
        themeSelect.replaceChildren()
        for (const [tid, t] of Object.entries(targetEra.themes)) {
          const o = el("option", t.label)
          o.value = tid
          themeSelect.append(o)
          const extra = data.themeNames[tid]
          if (extra) extra.forEach((p) => addName({ ...p, theme: tid }))
        }

        // 主要地名按鈕
        indexDiv.replaceChildren()
        for (const n of cfg["按鈕"] || []) {
          const m = first.get(n)
          if (!m) {
            if (!keepView) console.warn(`[WorldMap] 地圖設定裡找不到：${n}`)
            continue
          }
          const b = el("button", n)
          b.type = "button"
          b.addEventListener(
            "click",
            () => {
              jump(m).catch((err) => console.error(err))
            },
            { signal },
          )
          indexDiv.append(b)
        }

        // 切回新年代的預設主題（保留目前位置與縮放）
        const nextTheme = targetEra.themes["base"] ? "base" : Object.keys(targetEra.themes)[0] || "base"
        theme = nextTheme
        await setTheme(nextTheme, false)
        if (destroyed || seq !== eraSeq) return

        if (savedCenter !== null && savedZoom !== null) {
          map.setMinZoom(fitZoom())
          const maxZ = Math.max(targetEra.world.maxZoom, savedZoom)
          if (maxZ !== map.options.maxZoom) {
            map.options.maxZoom = maxZ
            map.fire("zoomlevelschange")
          }
          map.setView(savedCenter, Math.max(fitZoom(), savedZoom), { animate: false })
        }

        if (searchInput.value.trim()) renderHits()
        sync()
        edges()
        layout()
        Globe.ask()
      }

      // 全域／控制項監聽（只綁定一次，切換年代不重複綁定）
      btnFull.addEventListener("click", () => full(!isFull()), { signal })
      btnHome.addEventListener(
        "click",
        () => {
          openCard(null)
          if (Globe.st.on) Globe.home()
          else home(true)
        },
        { signal },
      )
      window.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Escape") {
            if (!cardDiv.hidden) openCard(null)
            else if (isFull()) full(false)
          }
        },
        { signal },
      )
      window.addEventListener(
        "resize",
        () => {
          if (map && !destroyed) map.setMinZoom(fitZoom())
        },
        { signal },
      )

      // 側欄收合或視窗寬度變動時更新地圖尺寸
      let lastW = 0
      let lastH = 0
      boxObserver = new ResizeObserver(() => {
        if (!map || destroyed) return
        const r = boxEl.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) return
        if (Math.abs(r.width - lastW) < 1 && Math.abs(r.height - lastH) < 1) return
        lastW = r.width
        lastH = r.height
        map.invalidateSize({ animate: false })
        map.setMinZoom(fitZoom())
        layout()
        edges()
        Globe.ask()
      })
      boxObserver.observe(boxEl)

      if (eraSelect) {
        eraSelect.addEventListener(
          "change",
          () => {
            setEra(eraSelect.value, true).catch((err) => {
              eraSelect.value = eraId
              say("年代地圖載入失敗，請重試。")
              console.error(err)
            })
          },
          { signal },
        )
      }

      themeSelect.addEventListener(
        "change",
        () => {
          setTheme(themeSelect.value).catch((err) => {
            say("主題圖層載入失敗，請重試。")
            console.error(err)
          })
        },
        { signal },
      )

      searchInput.addEventListener("input", renderHits, { signal })
      searchInput.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Enter" && !e.isComposing) {
            const r = find()
            if (r[0]) {
              searchInput.blur()
              jump(r[0]).catch((err) => console.error(err))
            }
          }
        },
        { signal },
      )

      chipsDiv.addEventListener(
        "click",
        (ev) => {
          const target = ev.target as HTMLElement | null
          const b = target?.closest("button")
          if (!b) return
          const on = b.getAttribute("aria-pressed") !== "true"
          b.setAttribute("aria-pressed", String(on))
          const cls = b.dataset.c
          if (cls) {
            boxEl.classList.toggle(cls, !on)
            if (cls === "no-grat") {
              if (on) grat.addTo(map)
              else grat.remove()
            }
          }
          sync()
          edges()
          layout()
          Globe.ask()
        },
        { signal },
      )

      await setEra(eraId, false)
    })().catch((e) => {
      if (!destroyed) {
        say("地圖載入失敗，請重新整理。")
        console.error("[WorldMap]", e)
      }
    })

    return cleanup
  }

  function mount(): void {
    destroyAll()
    const roots = document.querySelectorAll<HTMLElement>(".world-map")
    if (!roots.length) return
    for (const root of roots) {
      if (root.classList.contains("world-map-portal")) continue
      activeCleanups.push(initRoot(root))
    }
    if (typeof window.addCleanup === "function") {
      window.addCleanup(destroyAll)
    }
  }

  document.addEventListener("nav", mount)
})()
