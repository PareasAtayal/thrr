import { PET_FACTORIES, type PetKind } from "./pets"
import type { BellyItem, PetContext, PetSpecies, PetState, Point, RoomBounds } from "./pets/types"

declare global {
  interface Window {
    __thrrPetInit?: boolean
  }
}

interface AnimEntry {
  g: number
  t: number
  ms: number
  fn: (p: number, dt: number) => boolean | void
  res: () => void
  rej: (reason?: unknown) => void
}

interface ThemeRecord {
  dark: boolean
  rawStorage: string | null
  at: number
  going: boolean
}

interface WhitelistEntry {
  kind: "foldbox" | "theme" | "roll"
  selector: string
}

;(function () {
  if (window.__thrrPetInit) return
  window.__thrrPetInit = true

  /* ---- 可調的設定 ---- */
  const IDLE = 180e3 // 閒置多久自動出現（三分鐘）
  const QUIET_AFTER_TOUCH = 24 * 60 * 60 * 1000 // 操作桌寵後多久內不自動出現（24 小時）
  const MIN = 800 // 視窗寬度 <= 此值時不啟用桌寵
  const SHOO_AUTO: [number, number] = [2, 60e3] // 自己跑出來的：60 秒內點兩下就回家
  const SHOO_CALLED: [number, number] = [4, 120e3] // 用按鈕叫出來的：120 秒內點四下才回家
  const CALM_SWIM = 10e3 // 讀者操作後，幾秒內只在原地漂
  const CALM_PRANK = 20e3 // 幾秒內不吃字、不按任何按鈕（這之前可以游泳）
  const THEME_BACK: [number, number] = [4e3, 10e3] // 按了深淺色：4 秒後回去切回來，最晚 10 秒一定恢復
  const THEME_GAP = 30e3 // 恢復後，至少隔多久才能再按深淺色
  const SWAP_MAX = 300 // 畫面上最多幾個「呱／唧／點亮的字」，超過就把最早的變回原字
  const DOT_MAX = 60 // 最多幾隻小螢火蟲
  const CHARS = 4 // 身體高度＝幾個內文字

  const TOUCHED_KEY = "thrr-pet-touched-at"
  const KIND_KEY = "thrr-pet-kind"
  const DARK_STORAGE_KEY = "theme" // @quartz-community/darkmode 實際使用的 localStorage key
  const EVENT_ROLL = "thrr:pet-roll"
  const EVENT_COLLAPSE_LEFT = "thrr:pet-collapse-left"
  const PET_BTN_SELECTOR = ".left-rail-pet-btn"
  const NO_HOVER_MQ = window.matchMedia("(hover: none)")

  /* 按按鈕白名單（設定陣列）：只針對看得到的按鈕 */
  const BUTTON_WHITELIST: WhitelistEntry[] = [
    { kind: "foldbox", selector: '.callout[data-callout="foldbox"].is-collapsible > .callout-title' },
    { kind: "theme", selector: "button.darkmode, .left-rail-darkmode-btn" },
    { kind: "roll", selector: ".left-random-btn, .left-rail-random-btn" },
  ]

  /* 吃字排除的選擇器 */
  const EAT_EXCLUDE =
    "a, .callout, .sz, code, pre, .footnote-ref, .footnotes, .sidenotes-layer, .sidenotes-sheet, [data-sidenotes-layer], .toc, #comments, .waline-comments, #waline, .popover, .popover-inner, .world-map, [hidden]"

  /* ---- 工具函式 ---- */
  const rnd = (a: number, b: number) => a + Math.random() * (b - a)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const pick = <T,>(a: T[]): T => a[(Math.random() * a.length) | 0]
  const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * Math.pow(1 - t, 2))
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  const STOP = {}

  function isEnabledViewport(): boolean {
    return window.innerWidth > MIN && !NO_HOVER_MQ.matches
  }

  function isTouchedRecently(): boolean {
    try {
      const raw = localStorage.getItem(TOUCHED_KEY)
      if (!raw) return false
      const ts = parseInt(raw, 10)
      if (isNaN(ts) || ts < 1000000000000) return false
      return Date.now() - ts < QUIET_AFTER_TOUCH
    } catch {
      return false
    }
  }

  function markTouched(): void {
    try {
      localStorage.setItem(TOUCHED_KEY, String(Date.now()))
    } catch {}
  }

  function isReaderBusy(): boolean {
    const ae = document.activeElement as HTMLElement | null
    if (ae) {
      const tag = ae.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ae.isContentEditable) {
        return true
      }
    }
    if (document.querySelector(".search-container.active")) return true
    const lb = document.querySelector<HTMLElement>(".img-lightbox")
    if (lb && !lb.hidden) return true
    return false
  }

  /* ---- 掛載在 <html> 底下，不受 Quartz SPA micromorph(document.body) 影響 ---- */
  let svgEl: SVGSVGElement | null = null
  let inkEl: SVGGElement | null = null
  let auraEl: SVGCircleElement | null = null
  let haloEl: SVGPathElement | null = null
  let fillEl: SVGPathElement | null = null
  let lampEl: SVGPathElement | null = null
  let bodyEl: SVGPathElement | null = null
  let bitsRoot: HTMLDivElement | null = null

  function ensurePetDOM(): void {
    if (!svgEl || !document.documentElement.contains(svgEl)) {
      document.getElementById("pet")?.remove()
      const NS = "http://www.w3.org/2000/svg"
      svgEl = document.createElementNS(NS, "svg")
      svgEl.setAttribute("id", "pet")
      svgEl.setAttribute("aria-hidden", "true")
      svgEl.style.display = "none"

      inkEl = document.createElementNS(NS, "g")
      inkEl.setAttribute("id", "pet-ink")
      inkEl.setAttribute("fill", "currentColor")

      const defs = document.createElementNS(NS, "defs")
      const grad = document.createElementNS(NS, "radialGradient")
      grad.setAttribute("id", "pet-glow")
      const stops: [string, string][] = [
        ["0", "0.6"],
        ["0.35", "0.27"],
        ["1", "0"],
      ]
      for (const [offset, opacity] of stops) {
        const stop = document.createElementNS(NS, "stop")
        stop.setAttribute("offset", offset)
        stop.setAttribute("stop-color", "var(--pet-glow)")
        stop.setAttribute("stop-opacity", opacity)
        grad.appendChild(stop)
      }
      defs.appendChild(grad)

      auraEl = document.createElementNS(NS, "circle")
      auraEl.setAttribute("id", "pet-aura")
      auraEl.setAttribute("fill", "url(#pet-glow)")
      auraEl.setAttribute("opacity", "0")

      haloEl = document.createElementNS(NS, "path")
      haloEl.setAttribute("id", "pet-halo")
      haloEl.setAttribute("stroke", "var(--light)")

      fillEl = document.createElementNS(NS, "path")
      fillEl.setAttribute("id", "pet-fill")
      fillEl.style.fill = "var(--light)"

      lampEl = document.createElementNS(NS, "path")
      lampEl.setAttribute("id", "pet-lamp")
      lampEl.style.fill = "var(--pet-glow)"
      lampEl.setAttribute("opacity", "0")

      bodyEl = document.createElementNS(NS, "path")
      bodyEl.setAttribute("id", "pet-body")
      bodyEl.setAttribute("stroke", "currentColor")

      svgEl.appendChild(inkEl)
      svgEl.appendChild(defs)
      svgEl.appendChild(auraEl)
      svgEl.appendChild(haloEl)
      svgEl.appendChild(fillEl)
      svgEl.appendChild(lampEl)
      svgEl.appendChild(bodyEl)
      document.documentElement.appendChild(svgEl)
    }
    if (!bitsRoot || !document.documentElement.contains(bitsRoot)) {
      document.getElementById("pet-bits")?.remove()
      bitsRoot = document.createElement("div")
      bitsRoot.id = "pet-bits"
      bitsRoot.setAttribute("aria-hidden", "true")
      document.documentElement.appendChild(bitsRoot)
    }
  }

  function ensureInkEl(): SVGGElement {
    ensurePetDOM()
    return inkEl!
  }

  function ensureBitsRoot(): HTMLDivElement {
    ensurePetDOM()
    return bitsRoot!
  }

  function ensureAuraEl(): SVGCircleElement {
    ensurePetDOM()
    return auraEl!
  }

  function ensureLampEl(): SVGPathElement {
    ensurePetDOM()
    return lampEl!
  }

  /* ---- 尺寸與狀態 ---- */
  let S = 64
  function measure(): void {
    const p = document.querySelector("article p")
    let fs = p ? parseFloat(getComputedStyle(p).fontSize) : 16
    if (!fs || isNaN(fs)) fs = 16
    S = CHARS * fs
  }
  measure()
  const size = () => S

  const pet: PetState = {
    x: window.innerWidth * 0.72,
    y: window.innerHeight * 0.3,
    vx: 0,
    vy: 0,
    a: 0,
    sq: 0,
    gulp: 0,
    stretch: 0,
    t: 0,
    arms: [],
    ext: 0,
    aim: null,
    face: null,
    h: 0,
    ph: 0,
    press: 0,
    dash: 1,
    w: 1,
    z: 1,
  }

  /* ---- 時間軸：所有動作都是可中斷的 anim ---- */
  let gen = 0
  let busy = false
  let next = 0
  let anims: AnimEntry[] = []
  let on = false
  let leaving = false
  let shrink = 1
  let idleAt = 0
  let rafId = 0
  let lastFrame = 0
  let sp: PetSpecies

  function anim(ms: number, fn: (p: number, dt: number) => boolean | void, free?: boolean): Promise<void> {
    return new Promise((res, rej) => {
      anims.push({ g: free ? 0 : gen, t: 0, ms, fn, res, rej })
    })
  }
  const wait = (ms: number) => anim(ms, () => {})

  function xf(x: number, y: number): Point {
    const s = (size() / 1000) * shrink * pet.z
    const g = 1 + pet.gulp * 0.16
    const C = sp.C
    const lx = (x - C[0]) * s * (1 - 0.2 * pet.sq) * g
    const ly = (y - C[1]) * s * (1 + 0.14 * pet.sq) * (2 - g)
    const c = Math.cos(pet.a)
    const n = Math.sin(pet.a)
    return [pet.x + lx * c - ly * n, pet.y + lx * n + ly * c]
  }
  const mouth = (): Point => xf(sp.mouth[0], sp.mouth[1])
  const P = (pt: Point) => pt[0].toFixed(1) + " " + pt[1].toFixed(1)
  const L = (...pts: Point[]) => "M" + pts.map((pt) => P(xf(pt[0], pt[1]))).join("L")

  function draw(): void {
    if (!bodyEl || !haloEl || !fillEl || !auraEl || !lampEl) return
    const d = sp.path(pet.t, pet.stretch)
    const w = size() * 0.036 * shrink * Math.sqrt(pet.z)
    bodyEl.setAttribute("d", d)
    bodyEl.setAttribute("stroke-width", String(w))
    haloEl.setAttribute("d", d)
    haloEl.setAttribute("stroke-width", String(w + 5))
    // 潛水時淡出；螢熄燈時乘上 dim
    const op = String(clamp((pet.z - 0.25) / 0.5, 0, 1) * (sp.dim ?? 1))
    if (sp.lamp) {
      sp.lamp()
    } else {
      auraEl.setAttribute("opacity", "0")
      lampEl.setAttribute("opacity", "0")
    }
    bodyEl.setAttribute("opacity", op)
    haloEl.setAttribute("opacity", op)
    // 蓋住字時肚子變不透明
    fillEl.setAttribute("d", sp.belly && pet.press > 0 ? sp.belly() : "")
    fillEl.setAttribute("opacity", String(Math.min(1, pet.press * 1.4)))
  }

  let themeRec: ThemeRecord | null = null
  let themeDone = -1e9

  function frame(now: number): void {
    rafId = 0
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000)
    lastFrame = now
    pet.t += dt
    pet.ph += dt * (2.2 + 3.2 * pet.stretch)

    const run = anims
    anims = []
    for (const a of run) {
      if (a.g && a.g !== gen) {
        a.rej(STOP)
        continue
      }
      a.t += dt * 1000
      const p = Math.min(1, a.t / a.ms)
      if (a.fn(p, dt) === true || p === 1) a.res()
      else anims.push(a)
    }

    const f = Math.exp(-1.9 * dt)
    const v = Math.hypot(pet.vx, pet.vy)
    pet.x += pet.vx * dt
    pet.y += pet.vy * dt
    pet.vx *= f
    pet.vy *= f
    pet.sq *= Math.exp(-4 * dt)
    pet.stretch = lerp(pet.stretch, clamp(v / 170, 0, 1), 1 - Math.exp(-6 * dt))

    // face：伸手時把嘴（字的下端）轉向目標，手就不必反折
    sp.tick?.(dt)
    const targetA = pet.face ? pet.face() : sp.pitch ? sp.pitch(v) : v > 38 ? Math.atan2(pet.vx, -pet.vy) : 0
    let da = targetA - pet.a
    da = Math.atan2(Math.sin(da), Math.cos(da))
    pet.a += da * (1 - Math.exp(-(pet.face || v > 38 ? 7 : 3) * dt))
    if (!busy && !sp.still) pet.y += Math.sin(pet.t * 1.6) * 6 * dt

    if (!on) {
      lastFrame = 0
      return
    }

    draw()
    follow()

    if (!busy && sp.idle && now > idleAt && !isReaderBusy()) {
      idleAt = now + rnd(8e3, 15e3)
      sp.idle()
    }
    if (!busy && now > next && !themeRec && quiet(CALM_SWIM) && !isReaderBusy()) {
      act(quiet(CALM_PRANK) ? pick([swim, swim, eat, eat, press]) : swim)
    }
    if (themeRec && !leaving) {
      const age = now - themeRec.at
      if (age > THEME_BACK[1]) themeBack()
      else if (age > THEME_BACK[0] && !themeRec.going) {
        themeRec.going = true
        act(undoTheme)
      }
    }
    rafId = requestAnimationFrame(frame)
  }

  /* ---- 行為 ---- */
  function room(): RoomBounds {
    const m = size() * 0.7
    return { l: m, r: window.innerWidth - m, t: m, b: window.innerHeight - size() * 0.95 }
  }

  async function swimTo(x: number, y: number, free?: boolean): Promise<void> {
    const r = room()
    if (!free) {
      x = clamp(x, r.l, r.r)
      y = clamp(y, r.t, Math.max(r.t, r.b))
    }
    await sp.swimTo(x, y)
  }

  async function reach(arms: number[], aim: (i: number) => Point, ms = sp.reachMs): Promise<void> {
    pet.arms = arms
    pet.aim = aim
    await anim(ms, (p) => {
      pet.ext = ease(p)
    })
  }

  async function turn(at: () => Point): Promise<void> {
    pet.face = () => {
      const q = at()
      return Math.atan2(pet.x - q[0], q[1] - pet.y)
    }
    await anim(1200, () => Math.abs(Math.sin((pet.face!() - pet.a) / 2)) < 0.03 && Math.hypot(pet.vx, pet.vy) < 25)
  }

  const back = (ms: number) =>
    anim(ms, (p) => {
      pet.ext = Math.min(pet.ext, 1 - ease(p))
    })

  async function swim(): Promise<void> {
    if (sp.roam) return sp.roam()
    const r = room()
    for (let i = 0; i < 2 && (!i || quiet(CALM_SWIM)); i++) {
      await swimTo(rnd(r.l, r.r), rnd(r.t, r.b))
    }
  }

  /* ---- 吃字：只用 CSS Custom Highlight 把字變透明，完全不改文章 DOM ---- */
  const canEat = !!(window.CSS && CSS.highlights && window.Highlight)
  const eaten = canEat ? new Highlight() : null
  const belly: BellyItem[] = []
  if (canEat && eaten) CSS.highlights.set("eaten", eaten)

  function seen(r: DOMRect): boolean {
    return r.width > 0 && r.height > 0 && r.top > 8 && r.bottom < window.innerHeight - 8
  }

  function isEatAllowedNode(node: Node): boolean {
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement
    if (!el || !el.closest("article")) return false
    if (el.closest(EAT_EXCLUDE)) return false
    return true
  }

  function findWord(): Range[] | null {
    const out: [Node, number][] = []
    const paras = document.querySelectorAll("article p:not([hidden])")
    const hanRe = /\p{Script=Han}{3,}/gu
    // 文庫整回是一個超長段落，所以只要有一部分在畫面上就算，再逐段文字篩選
    const inView = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight
    const probe = document.createRange()
    for (let pi = 0; pi < paras.length; pi++) {
      const p = paras[pi]
      if (!isEatAllowedNode(p)) continue
      if (!inView(p.getBoundingClientRect())) continue
      const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
      let n: Node | null
      while ((n = w.nextNode())) {
        if (!isEatAllowedNode(n)) continue
        probe.selectNodeContents(n)
        if (!inView(probe.getBoundingClientRect())) continue
        hanRe.lastIndex = 0
        let m: RegExpExecArray | null
        while ((m = hanRe.exec((n as Text).data)) !== null) {
          for (let i = 0; i + 3 <= m[0].length; i++) {
            out.push([n, m.index + i])
          }
        }
      }
    }
    while (out.length) {
      const pickIdx = (Math.random() * out.length) | 0
      const [tn, ti] = out.splice(pickIdx, 1)[0]
      const rs = [0, 1, 2].map((k) => {
        const r = document.createRange()
        r.setStart(tn, ti + k)
        r.setEnd(tn, ti + k + 1)
        return r
      })
      const b = rs.map((r) => r.getBoundingClientRect())
      const overlap = belly.some((e) => e.r.startContainer === tn && Math.abs(e.r.startOffset - ti) < 3)
      if (b[0].top === b[2].top && b.every(seen) && !overlap) return rs
    }
    return null
  }

  function mid(r: Range): Point {
    const b = r.getBoundingClientRect()
    return [b.left + b.width / 2, b.top + b.height / 2]
  }

  function bit(r: Range): HTMLSpanElement {
    ensurePetDOM()
    const e = document.createElement("span")
    const host = r.startContainer.parentElement || document.body
    const c = getComputedStyle(host)
    e.className = "bit"
    e.setAttribute("aria-hidden", "true")
    e.textContent = r.toString()
    e.style.font = c.font
    e.style.lineHeight = "1"
    e.style.color = c.color
    bitsRoot!.appendChild(e)
    return e
  }

  function put(e: HTMLSpanElement, pt: Point, s = 1, rot = 0): void {
    e.style.transform = `translate(${pt[0]}px,${pt[1]}px) translate(-50%,-50%) scale(${s}) rotate(${rot}deg)`
  }

  let held: HTMLSpanElement | null = null
  const loose: HTMLSpanElement[] = [] // 被震鬆、吸走途中的字
  function setHeld(el: HTMLSpanElement | null): void {
    held = el
  }

  function drop(): void {
    if (held) {
      held.remove()
      held = null
    }
    for (const e of loose.splice(0)) e.remove()
    pet.w = 1
    pet.z = 1
    sp?.reset?.()
    pet.ext = 0
    pet.arms = []
    pet.gulp = 0
    pet.face = null
    pet.press = 0
    pet.dash = 1
  }

  // 換上去的字（呱、唧、點亮的、輾扁的）跟著文章走：只有捲動或版面變了才重量位置，避免耗電
  let followSig = ""
  let followTick = 0
  function follow(): void {
    if (!belly.length) return
    const article = document.querySelector("article")
    if (!article) return
    const m = article.getBoundingClientRect()
    const nowSig = `${m.left},${m.top},${m.width},${m.height}`
    const moved = nowSig !== followSig
    followSig = nowSig
    followTick++
    for (let i = 0; i < belly.length; i++) {
      const b = belly[i]
      if (!b.el) continue
      if (!b.r.startContainer.isConnected) {
        b.el.remove()
        b.el = undefined
        continue
      }
      const pop = b.pop ?? 1
      const hum = !!(b.hum && (sp.sing ?? 0) > 0 && (i * 7 + followTick) % 16 === 0)
      if (moved || !b.q) b.q = mid(b.r)
      if (b.drift) {
        const [A, f, h] = b.drift
        const t = pet.t * f + h
        b.from = [b.q[0] + Math.sin(t) * A + Math.sin(t * 2.3) * A * 0.35, b.q[1] + Math.cos(t * 0.8) * A * 0.7 - A * 0.4]
        if ((i + followTick) % 2 || pop < 1) put(b.el, b.from, pop)
        continue
      }
      if (!moved && pop === b.last && !hum && !(b.off && !(sp.sing ?? 0))) continue
      b.off = hum
      b.last = pop
      put(b.el, hum ? [b.q[0] + rnd(-1.4, 1.4), b.q[1] + rnd(-1.4, 1.4)] : b.q, pop)
    }
  }

  function clearEaten(): void {
    followSig = ""
    followTick = 0
    if (eaten) {
      for (const b of belly) {
        b.el?.remove()
        b.el = undefined
        try {
          eaten.delete(b.r)
        } catch {}
      }
      try {
        eaten.clear()
      } catch {}
    } else {
      for (const b of belly) {
        b.el?.remove()
        b.el = undefined
      }
    }
    belly.length = 0
    for (const e of loose.splice(0)) e.remove()
    if (bitsRoot) bitsRoot.replaceChildren()
  }

  async function eat(): Promise<void> {
    if (!canEat) return swim()
    const w = findWord()
    if (!w) return swim()
    await sp.eat(w)
  }

  function spit(): void {
    const items = belly.splice(0)
    for (const b of items) {
      b.el?.remove()
      b.el = undefined
      try {
        if (!b.r.startContainer.isConnected) {
          eaten?.delete(b.r)
          continue
        }
      } catch {
        eaten?.delete(b.r)
        continue
      }
      const e = bit(b.r)
      const m = b.from || mouth()
      put(e, m, 0.3)
      anim(
        rnd(600, 1000),
        (p) => {
          const q = mid(b.r)
          const k = ease(p)
          put(e, [lerp(m[0], q[0], k), lerp(m[1], q[1], k) - Math.sin(p * Math.PI) * 60], 0.3 + 0.7 * k)
        },
        true,
      ).then(() => {
        eaten?.delete(b.r)
        e.remove()
      })
    }
  }

  /* ---- 按按鈕（白名單） ---- */
  async function tap(b: Element, real: boolean, then: (() => void) | null, force?: boolean): Promise<void> {
    const at = (): Point => {
      const r = b.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height * 0.5]
    }
    const m = at()
    const s = size()
    const up = m[1] - s * 1.1 > room().t
    const standPos: Point = sp.stand
      ? sp.stand(m)
      : [m[0] + (m[0] > window.innerWidth / 2 ? -1 : 1) * s * (up ? 0.6 : 1.3), up ? m[1] - s * 1.1 : m[1] + s * 0.6]
    await swimTo(standPos[0], standPos[1])
    await sp.aimAt(at)
    if (!force && (!quiet(CALM_PRANK) || isReaderBusy()) || !b.isConnected || !seen(b.getBoundingClientRect())) {
      pet.face = null
      return
    }
    const flash = () => {
      b.classList.remove("poked")
      void (b as HTMLElement).offsetWidth
      b.classList.add("poked")
    }
    await sp.hit(at, real ? 1 : 3, flash)
    if (real) {
      if (then) then()
      else (b as HTMLElement).click()
    }
    await sp.unhit()
  }

  function findWhitelistTargets(): { el: Element; kind: WhitelistEntry["kind"] }[] {
    const targets: { el: Element; kind: WhitelistEntry["kind"] }[] = []
    for (const entry of BUTTON_WHITELIST) {
      if (entry.kind === "theme" && performance.now() - themeDone <= THEME_GAP) continue
      const nodes = document.querySelectorAll(entry.selector)
      for (const el of nodes) {
        if (!seen(el.getBoundingClientRect())) continue
        targets.push({ el, kind: entry.kind })
      }
    }
    return targets
  }

  async function press(): Promise<void> {
    const candidates = findWhitelistTargets()
    if (!candidates.length) return swim()
    const target = pick(candidates)
    if (target.kind === "roll") {
      await tap(target.el, true, () => {
        ;(document as unknown as EventTarget).dispatchEvent(new CustomEvent(EVENT_ROLL))
      })
    } else if (target.kind === "theme") {
      await tap(target.el, true, prankTheme)
    } else {
      await tap(target.el, true, null)
    }
  }

  /* ---- 深淺色：記住按下前的值，10 秒內一定恢復，且不污染 localStorage ---- */
  function isDark(): boolean {
    const t = document.documentElement.getAttribute("saved-theme")
    return t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches
  }

  function readDarkStorage(): string | null {
    try {
      return localStorage.getItem(DARK_STORAGE_KEY)
    } catch {
      return null
    }
  }

  function restoreDarkStorage(raw: string | null): void {
    try {
      if (raw === null || raw === undefined) {
        localStorage.removeItem(DARK_STORAGE_KEY)
      } else {
        localStorage.setItem(DARK_STORAGE_KEY, raw)
      }
    } catch {}
  }

  function clickDarkmodeAndPreserveStorage(rawStorage: string | null): void {
    const btn = document.querySelector<HTMLElement>("button.darkmode")
    if (btn) {
      btn.click()
    } else {
      const nextTheme = isDark() ? "light" : "dark"
      document.documentElement.setAttribute("saved-theme", nextTheme)
      document.body.classList.remove("theme-dark", "theme-light")
      document.body.classList.add("theme-" + nextTheme)
      document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: nextTheme } }))
    }
    // 按下後立刻把 localStorage 的 theme 還原成原值，避免中途重新整理／關分頁留下錯的設定
    restoreDarkStorage(rawStorage)
  }

  function prankTheme(): void {
    const raw = readDarkStorage()
    themeRec = { dark: isDark(), rawStorage: raw, at: performance.now(), going: false }
    clickDarkmodeAndPreserveStorage(raw)
  }

  function themeBack(): void {
    if (!themeRec) return
    const rec = themeRec
    themeRec = null
    themeDone = performance.now()
    if (isDark() !== rec.dark) {
      clickDarkmodeAndPreserveStorage(rec.rawStorage)
    }
  }

  async function undoTheme(): Promise<void> {
    if (!themeRec) return
    if (isDark() === themeRec.dark) {
      themeRec = null
      themeDone = performance.now()
      return
    }
    let visibleThemeBtn: Element | null = null
    const nodes = document.querySelectorAll("button.darkmode, .left-rail-darkmode-btn")
    for (const node of nodes) {
      if (seen(node.getBoundingClientRect())) {
        visibleThemeBtn = node
        break
      }
    }
    if (visibleThemeBtn) {
      await tap(visibleThemeBtn, true, themeBack, true)
    } else {
      themeBack()
    }
  }

  /* ---- 動物共用介面 ---- */
  const ctx: PetContext = {
    pet,
    size,
    getShrink: () => shrink,
    xf,
    mouth,
    P,
    L,
    anim,
    wait,
    rnd,
    lerp,
    pick,
    ease,
    clamp,
    swimTo,
    swim,
    reach,
    back,
    turn,
    mid,
    bit,
    put,
    setHeld,
    eaten,
    belly,
    loose,
    spit,
    quiet: (ms: number) => quiet(ms),
    isReaderBusy,
    isEatAllowedNode,
    seen,
    room,
    calmSwimMs: CALM_SWIM,
    calmPrankMs: CALM_PRANK,
    swapMax: SWAP_MAX,
    dotMax: DOT_MAX,
    isOn: () => on,
    isBusy: () => busy,
    isLeaving: () => leaving,
    ensureInkEl,
    ensureBitsRoot,
    ensureAuraEl,
    ensureLampEl,
    buttonWhitelistSelectors: BUTTON_WHITELIST.map((e) => e.selector),
  }
  /* 隨機選一隻，存在 sessionStorage，同一個分頁換頁、重新整理都不變 */
  function readSavedKind(): PetKind | null {
    try {
      const saved = sessionStorage.getItem(KIND_KEY)
      if (saved && Object.prototype.hasOwnProperty.call(PET_FACTORIES, saved)) {
        return saved as PetKind
      }
    } catch {}
    return null
  }

  function pickPetKind(): PetKind {
    const saved = readSavedKind()
    if (saved) return saved
    const kinds = Object.keys(PET_FACTORIES) as PetKind[]
    const chosen = pick(kinds)
    try {
      sessionStorage.setItem(KIND_KEY, chosen)
    } catch {}
    return chosen
  }

  sp = PET_FACTORIES[pickPetKind()](ctx)

  async function act(fn: () => Promise<void>): Promise<void> {
    if (!on || leaving) return
    gen++
    const g = gen
    drop()
    busy = true
    try {
      await fn()
    } catch (e) {
      if (e !== STOP) throw e
    } finally {
      if (g === gen) {
        busy = false
        next = performance.now() + rnd(2500, 5500)
      }
    }
  }

  /* ---- 左欄狀態與桌寵按鈕 ---- */
  const root = document.documentElement
  const collapsed = () => root.getAttribute("data-left-collapsed") === "true"

  function getPetBtn(): Element | null {
    return document.querySelector(PET_BTN_SELECTOR)
  }

  function spot(): Point {
    const btn = getPetBtn()
    if (!btn) return [-S, window.innerHeight * 0.45]
    const r = btn.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2]
  }

  function markButtons(active: boolean): void {
    const btns = document.querySelectorAll<HTMLElement>(PET_BTN_SELECTOR)
    const label = (active ? "收回桌寵" : "叫出桌寵") + (sp ? `（${sp.name}）` : "")
    for (const btn of btns) {
      btn.setAttribute("aria-pressed", active ? "true" : "false")
      btn.setAttribute("aria-label", label)
      btn.title = label
      const glyph = btn.querySelector(".sz")
      if (glyph && sp) glyph.textContent = sp.name
    }
  }

  function bindPetButtons(): void {
    const btns = document.querySelectorAll<HTMLButtonElement & { __thrrPetBound?: boolean }>(PET_BTN_SELECTOR)
    for (const btn of btns) {
      if (btn.__thrrPetBound) continue
      btn.__thrrPetBound = true
      btn.addEventListener("click", (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!isEnabledViewport()) return
        markTouched()
        if (on) home()
        else out(false)
      })
    }
    markButtons(on)
  }

  /* ---- 出場與退場 ---- */
  function out(auto: boolean): void {
    if (on || !isEnabledViewport()) return
    ensurePetDOM()
    measure()
    pet.stretch = 0
    pet.h = 0
    sp.onOut?.()
    on = true
    leaving = false
    pokes = []
    shoo = auto ? SHOO_AUTO : SHOO_CALLED
    markButtons(true)
    svgEl!.style.display = ""

    const b = spot()
    if (auto) {
      pet.x = -S
      pet.y = window.innerHeight * 0.45
      shrink = 1
    } else {
      pet.x = b[0]
      pet.y = b[1]
      shrink = 0.3
    }
    pet.vx = 0
    pet.vy = 0
    pet.a = 0

    act(async () => {
      if (!auto) {
        await Promise.all([
          anim(500, (p) => {
            shrink = 0.3 + 0.7 * ease(p)
          }),
          swimTo(b[0] + S * 2, b[1] + S),
        ])
      } else if (!collapsed()) {
        const collapseBtn = document.querySelector(".left-collapse-btn")
        if (collapseBtn && seen(collapseBtn.getBoundingClientRect()) && quiet(CALM_PRANK) && !isReaderBusy()) {
          await tap(
            collapseBtn,
            true,
            () => {
              ;(document as unknown as EventTarget).dispatchEvent(new CustomEvent(EVENT_COLLAPSE_LEFT))
            },
          )
        }
      }
      await swim()
    })

    if (!rafId) rafId = requestAnimationFrame(frame)
  }

  function off(): void {
    themeBack()
    on = false
    leaving = false
    busy = false
    gen++
    const pending = anims
    anims = []
    for (const a of pending) {
      if (a.g) a.rej(STOP)
      else a.res()
    }
    drop()
    shrink = 1
    clearEaten()
    inkEl?.replaceChildren()
    if (auraEl) auraEl.setAttribute("opacity", "0")
    if (lampEl) lampEl.setAttribute("opacity", "0")
    if (svgEl) svgEl.style.display = "none"
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    lastFrame = 0
    markButtons(false)
  }

  async function home(): Promise<void> {
    if (!on || leaving) return
    gen++
    drop()
    busy = true
    leaving = true
    try {
      const btn = getPetBtn()
      if (collapsed() && btn && seen(btn.getBoundingClientRect())) {
        const s0 = spot()
        await swimTo(s0[0], s0[1], true)
        const x = pet.x
        const y = pet.y
        const b = spot()
        pet.vx = 0
        pet.vy = 0
        await anim(320, (p) => {
          const e = ease(p)
          pet.x = lerp(x, b[0], e)
          pet.y = lerp(y, b[1], e)
          shrink = 1 - 0.75 * e
        })
      } else {
        await swimTo(-S * 1.3, pet.y, true)
      }
      off()
    } catch (e) {
      if (e !== STOP) throw e
    }
  }

  /* ---- 讀者最後一次操作：滾動、按鍵、點擊。移動滑鼠、點桌寵、點桌寵按鈕不算 ---- */
  let lastOp = -1e9
  const quiet = (ms: number) => performance.now() - lastOp > ms
  const op = (e: Event) => {
    if (!e.isTrusted) return
    if (e.type === "pointerdown") {
      const pe = e as PointerEvent
      const target = pe.target as Element | null
      if (target?.closest?.(PET_BTN_SELECTOR)) return
      if (on && Math.hypot(pe.clientX - pet.x, pe.clientY - pet.y) < S * 0.6) return
    }
    lastOp = performance.now()
  }
  for (const t of ["wheel", "touchmove", "keydown", "pointerdown"]) {
    window.addEventListener(t, op, { passive: true })
  }

  /* ---- 閒置計時（分頁在背景時不計） ---- */
  let lastActivity = performance.now()
  for (const t of ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"]) {
    window.addEventListener(
      t,
      () => {
        lastActivity = performance.now()
      },
      { passive: true },
    )
  }
  setInterval(() => {
    if (document.hidden) {
      lastActivity = performance.now()
      return
    }
    if (!on && isEnabledViewport() && !isTouchedRecently() && !isReaderBusy() && performance.now() - lastActivity > IDLE) {
      out(true)
    }
  }, 1000)

  /* ---- 點擊桌寵（桌寵本身 pointer-events: none，連結與按鈕優先） ---- */
  let pokes: number[] = []
  let shoo: [number, number] = SHOO_AUTO
  document.addEventListener("click", (e) => {
    if (!on || leaving || pet.z < 0.6) return
    const target = e.target as Element | null
    if (target?.closest?.("a, button, input, textarea, select, summary, [role='button'], .callout-title, .img-lightbox, .search-container")) {
      return
    }
    if (Math.hypot(e.clientX - pet.x, e.clientY - pet.y) > S * 0.6) return
    markTouched()
    const n = performance.now()
    pokes = pokes.filter((t) => n - t < shoo[1])
    pokes.push(n)
    if (pokes.length >= shoo[0]) home()
    else act(() => sp.startle())
  })

  /* ---- SPA 換頁處理 ---- */
  document.addEventListener("prenav", () => {
    if (!on) {
      clearEaten()
      return
    }
    // 正在回家時換頁：直接收回，否則 leaving 會一直是 true，桌寵卡住
    if (leaving) {
      off()
      return
    }
    // 換頁前中斷目前動作、清空肚子與吃掉的字（保留 themeRec 與桌寵本身）
    gen++
    busy = false
    drop()
    clearEaten()
    next = performance.now() + rnd(1500, 3000)
  })

  function onNav(): void {
    ensurePetDOM()
    measure()
    bindPetButtons()
    if (on && !isEnabledViewport()) {
      off()
    }
  }
  document.addEventListener("nav", onNav)
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onNav)
  } else {
    onNav()
  }

  /* ---- 視窗大小與 hover 狀態變更 ---- */
  function onViewportChange(): void {
    measure()
    if (!on) return
    if (!isEnabledViewport()) {
      off()
      return
    }
    if (leaving) return
    const r = room()
    pet.x = clamp(pet.x, r.l, r.r)
    pet.y = clamp(pet.y, r.t, Math.max(r.t, r.b))
  }
  window.addEventListener("resize", onViewportChange)
  if (typeof NO_HOVER_MQ.addEventListener === "function") {
    NO_HOVER_MQ.addEventListener("change", onViewportChange)
  }
})()
