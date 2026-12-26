import type { BellyItem, PetContext, PetSpecies, Point } from "./types"

const CENTER: Point = [540, 640]
const MOUTH: Point = [534, 170]
const NS = "http://www.w3.org/2000/svg"
const PERCH_EXCLUDE =
  "#comments, .waline-comments, #waline, .sidenotes-layer, .sidenotes-sheet, [data-sidenotes-layer], .toc, .popover, .popover-inner, .page-header, .content-meta, .breadcrumb-container, [hidden]"

interface Perch {
  el: Element
  x1: number
  x2: number
  y: number
}

interface PerchedPos extends Perch {
  px: number
}

interface PerchAnchor {
  el: Element | null
  ox: number
  oy: number
}

export function createFrog(ctx: PetContext): PetSpecies {
  const {
    pet,
    size,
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
    reach,
    mid,
    bit,
    put,
    setHeld,
    eaten,
    belly,
    spit,
    quiet,
    isReaderBusy,
    seen,
    room,
    calmSwimMs,
    calmPrankMs,
    isOn,
    isBusy,
    ensureInkEl,
    ensureBitsRoot,
    buttonWhitelistSelectors,
  } = ctx

  let c = 0
  let air = 0
  let th = 0
  let perch: PerchAnchor | null = null
  let fly = false
  let x0 = 0
  let y0 = 0

  function foot(): number {
    return size() * 0.246 // 身體中心到腳底
  }

  function ok(w: Range[]): boolean {
    return quiet(calmPrankMs) && !isReaderBusy() && w.every((r) => r.startContainer.isConnected && seen(r.getBoundingClientRect()))
  }

  function isTaglinePara(el: Element): boolean {
    if (el.tagName !== "P") return false
    if (el.children.length !== 1) return false
    const child = el.firstElementChild
    if (!child || child.tagName !== "SUP") return false
    const full = el.textContent?.trim() ?? ""
    return full.length > 0 && full === (child.textContent?.trim() ?? "")
  }

  // 落腳處：article 內一般段落 p、h2、h3、.callout 上緣，以及按鈕白名單裡看得到的按鈕
  function perches(): Perch[] {
    const out: Perch[] = []
    const minY = size() * 1.05
    const add = (el: Element, x1: number, x2: number, y: number) => {
      if (x2 - x1 > 24 && y > minY && y < window.innerHeight - 6) {
        out.push({ el, x1, x2, y })
      }
    }

    const article = document.querySelector("article")
    if (article) {
      for (const el of article.querySelectorAll("p:not([hidden]), h2:not([hidden]), h3:not([hidden]), .callout:not([hidden])")) {
        if (el.closest(PERCH_EXCLUDE)) continue
        if (isTaglinePara(el)) continue
        const b = el.getBoundingClientRect()
        if (b.width <= 0 || b.height <= 0 || b.bottom < 0 || b.top > window.innerHeight) continue
        if (el.matches("p, h2, h3")) {
          if (el.closest(".callout")) continue
          const g = document.createRange()
          const fs = parseFloat(getComputedStyle(el).fontSize) || 16
          g.selectNodeContents(el)
          for (const q of g.getClientRects()) {
            add(el, q.left, q.right, q.top + (q.height - fs) / 2 + 1)
          }
        } else {
          add(el, b.left + 6, b.right - 6, b.top)
        }
      }
    }

    for (const sel of buttonWhitelistSelectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.closest(PERCH_EXCLUDE)) continue
        const b = el.getBoundingClientRect()
        if (b.width <= 0 || b.height <= 0 || b.bottom < 0 || b.top > window.innerHeight) continue
        add(el, b.left + 6, b.right - 6, b.top)
      }
    }

    return out
  }

  function near(x: number, y: number, min: number, max: number): PerchedPos | null {
    const f = foot()
    const list: PerchedPos[] = []
    for (const q of perches()) {
      const px = clamp(x + rnd(-1, 1) * max * 0.8, q.x1, q.x2)
      const d = Math.hypot(px - x, q.y - f - y)
      if (d >= min && d <= max) list.push({ ...q, px })
    }
    return list.length ? pick(list) : null
  }

  // 記住踩在哪個東西的哪裡，捲動時跟著走
  function sit(el: Element | null): void {
    const b = el ? el.getBoundingClientRect() : { left: 0, top: 0 }
    perch = { el, ox: pet.x - b.left, oy: pet.y - b.top }
  }

  async function hop(x: number, y: number, el: Element | null = null, big = 0): Promise<void> {
    const hx0 = pet.x
    const hy0 = pet.y
    const D = Math.hypot(x - hx0, y - hy0)
    const T = clamp(330 + D * 1.15, 360, 760) + big * 80
    const H = 26 + D * 0.2 + big * 30 + Math.max(0, hy0 - y) * 0.25
    const lean = clamp((x - hx0) / 260, -1, 1) * 0.42
    await anim(150, (p) => {
      c = ease(p)
    }) // 蹲
    fly = true
    perch = null
    const e0 = el ? el.getBoundingClientRect() : null
    await anim(T, (p) => {
      const m = el && el.isConnected ? el.getBoundingClientRect() : null
      const dx = m && e0 ? m.left - e0.left : 0
      const dy = m && e0 ? m.top - e0.top : 0
      pet.x = lerp(hx0, x + dx, p)
      pet.y = lerp(hy0, y + dy, p) - 4 * H * p * (1 - p)
      pet.vx = 0
      pet.vy = 0
      c = Math.max(0, 1 - p * 7)
      air = p < 0.75 ? Math.min(1, p * 5) : Math.max(0, 1 - (p - 0.75) * 4)
      pet.face = () => lean * (1 - 2 * p)
    })
    fly = false
    air = 0
    pet.face = () => 0
    sit(el && el.isConnected ? el : null)
    await anim(230, (p) => {
      c = 0.95 * (1 - p) * Math.pow(Math.cos(p * 5), 2)
    })
    c = 0
    pet.face = null
  }

  // 呱：喉嚨鼓起來，冒出一個字
  async function croak(big = 1, text = "呱"): Promise<void> {
    const bitsRoot = ensureBitsRoot()
    const mo = mouth()
    const e = document.createElement("span")
    e.className = "bit swap"
    e.setAttribute("aria-hidden", "true")
    e.textContent = text
    const refP = document.querySelector("article p") || document.body
    e.style.font = getComputedStyle(refP).font
    e.style.lineHeight = "1"
    bitsRoot.append(e)
    const d = pick([-1, 1])
    anim(
      900,
      (p) => {
        put(e, [mo[0] + d * (12 + 16 * p) * big, mo[1] - 8 - 26 * p * big], 0.75 * big * Math.min(1, p * 6), d * 10)
        e.style.opacity = String(p > 0.6 ? (1 - p) * 2.5 : 1)
      },
      true,
    ).then(() => e.remove())
    await anim(420, (p) => {
      th = big * Math.sin(p * Math.PI)
    })
    th = 0
  }

  // 原字的位置換上「呱」
  function swap(r: Range): BellyItem {
    const e = bit(r)
    e.classList.add("swap")
    e.textContent = "呱"
    const b: BellyItem = { r, el: e, pop: 0 }
    if (eaten) eaten.add(r)
    belly.push(b)
    anim(
      260,
      (p) => {
        b.pop = p < 0.6 ? (p / 0.6) * 1.35 : 1.35 - (0.35 * (p - 0.6)) / 0.4
      },
      true,
    )
    return b
  }

  async function hopToPerch(q: { px: number; y: number; el: Element | null }): Promise<void> {
    for (let i = 0; i < 8 && Math.hypot(q.px - pet.x, q.y - foot() - pet.y) > 300; i++) {
      const m = near(lerp(pet.x, q.px, 0.45), lerp(pet.y, q.y - foot(), 0.45), 0, 80)
      if (m) await hop(m.px, m.y - foot(), m.el)
      else await hop(lerp(pet.x, q.px, 0.5), lerp(pet.y, q.y - foot(), 0.5))
    }
    const y = q.y - foot()
    if (Math.hypot(q.px - pet.x, y - pet.y) > 8) await hop(q.px, y, q.el)
  }

  // 跳到字的附近，讓字在頭的上方
  async function closeToWord(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const s = size()
    const list = perches()
      .filter((q) => q.y - m[1] > s * 0.85 && q.y - m[1] < s * 2.3 && q.x1 < m[0] + s && q.x2 > m[0] - s)
      .map((q) => ({ ...q, px: clamp(m[0] + rnd(-1, 1) * s, q.x1, q.x2) }))
    const q = list.length ? pick(list) : null
    if (q) {
      await hopToPerch(q)
      return
    }
    const side = m[0] > window.innerWidth / 2 ? -1 : 1
    const el = w[0].startContainer.parentElement
    await hopToPerch({ px: m[0] + side * s * 1.4, y: m[1] + s * 0.45, el })
  }

  // 吃法一：舌頭黏走，吞下去，那個字變成呱
  async function lick(w: Range[]): Promise<void> {
    await closeToWord(w)
    if (!ok(w)) return
    await wait(250)
    for (const r of w) {
      if (!ok(w)) break
      await anim(110, (p) => {
        c = 0.35 * p
      })
      await reach([0], () => mid(r))
      const e = bit(r)
      setHeld(e)
      if (eaten) eaten.add(r)
      await anim(130, (p) => {
        const q = mid(r)
        const mo = mouth()
        const k = ease(p)
        pet.ext = 1 - k
        c = 0.35 * (1 - p)
        put(e, [lerp(q[0], mo[0], k), lerp(q[1], mo[1], k) - 18 * Math.sin(p * Math.PI)], 1 - 0.7 * k)
      })
      pet.ext = 0
      pet.arms = []
      e.remove()
      setHeld(null)
      swap(r)
      await anim(300, (p) => {
        th = 0.8 * Math.sin(p * Math.PI)
      })
      th = 0
      await wait(120)
    }
    await wait(200)
    await croak(1)
  }

  // 吃法二：吸飽氣大叫，三個字一起變成呱
  async function shout(w: Range[]): Promise<void> {
    await closeToWord(w)
    if (!ok(w)) return
    await anim(650, (p) => {
      th = 1.5 * ease(p)
      c = 0.3 * p
      pet.x += p > 0.7 ? rnd(-0.5, 0.5) : 0
    })
    if (!ok(w)) {
      th = 0
      c = 0
      return
    }
    const inkEl = ensureInkEl()
    const mo = mouth()
    const R = size() * 2.4
    for (let i = 0; i < 3; i++) {
      const ring = document.createElementNS(NS, "circle")
      ring.setAttribute("fill", "none")
      ring.setAttribute("stroke", "currentColor")
      ring.setAttribute("cx", String(mo[0]))
      ring.setAttribute("cy", String(mo[1]))
      ring.setAttribute("opacity", "0")
      inkEl.append(ring)
      const D = i * 110
      const total = 620 + D
      anim(
        total,
        (p) => {
          const e = (p * total - D) / 620
          if (e < 0) return
          ring.setAttribute("r", String(6 + R * e))
          ring.setAttribute("stroke-width", String(2.2 * (1 - e) + 0.3))
          ring.setAttribute("opacity", String(0.75 * (1 - e)))
        },
        true,
      ).then(() => ring.remove())
    }
    croak(1.5, "呱！").catch(() => {
      th = 0
    })
    await wait(170)
    for (const r of w) {
      if (!r.startContainer.isConnected) continue
      swap(r)
      await wait(70)
    }
    await wait(500)
  }

  return {
    name: "蛙",
    C: CENTER,
    mouth: MOUTH,
    reachMs: 95,
    still: true,

    path(t: number): string {
      const b = 0.012 * Math.sin(t * 2.6) * (1 - air)
      const X = (x: number, y: number): Point => [
        540 + (x - 540) * (1 + 0.16 * c - 0.1 * air),
        868 - (868 - y) * (1 - 0.4 * c + 0.1 * air + b),
      ]
      const l = (...q: Point[]) => L(...q.map((v) => X(v[0], v[1])))
      const T = (v: Point) => {
        const pt = X(v[0], v[1])
        return P(ctx.xf(pt[0], pt[1]))
      }
      const B: Point = [540, 463 + 95 * th]
      const J: Point = [377 - 40 * th, 338]
      const R: Point = [687 + 45 * th, 312]
      // 起跳時手往後收、腳往下伸直
      const A1: Point = [152 + 70 * air, 607 + 130 * air]
      const A2: Point = [945 - 80 * air, 580 + 140 * air]
      const F1: Point = [288 + 130 * air, 868 + 150 * air]
      const F2: Point = [828 - 130 * air, 868 + 150 * air]
      let d =
        l(A1, J, [534, 146], R, A2) +
        `M${T(J)}Q${T([458 - 100 * th, 400 + 130 * th])} ${T(B)}Q${T([613 + 105 * th, 388 + 140 * th])} ${T(R)}` +
        l(B, [540, 868]) +
        l(F1, [540, 868], F2)
      if (pet.ext > 0 && pet.aim) {
        const mo = mouth()
        const q = pet.aim(0)
        const e = pet.ext
        const T2: Point = [lerp(mo[0], q[0], e), lerp(mo[1], q[1], e)]
        const D = Math.hypot(T2[0] - mo[0], T2[1] - mo[1])
        d += `M${P(mo)}Q${P([lerp(mo[0], T2[0], 0.4), lerp(mo[1], T2[1], 0.4) - D * 0.28])} ${P(T2)}`
      }
      return d
    },

    tick(): void {
      if (fly) return
      if (!perch) {
        if (!isBusy() && isOn()) sit(null)
        return
      }
      const e = perch.el
      if (e && !e.isConnected) {
        perch = null
        return
      }
      const b = e ? e.getBoundingClientRect() : { left: 0, top: 0 }
      const r = room()
      pet.x = perch.ox + b.left
      pet.y = clamp(perch.oy + b.top, r.t * 0.6, window.innerHeight - foot() - 4)
      pet.vx = 0
      pet.vy = 0
    },

    async swimTo(x: number, y: number): Promise<void> {
      for (let i = 0; i < 9; i++) {
        const dx = x - pet.x
        const dy = y - pet.y
        const D = Math.hypot(dx, dy)
        if (D < 10) return
        if (D < 250) {
          await hop(x, y)
          return
        }
        const k = 200 / D
        const tx = pet.x + dx * k
        const ty = pet.y + dy * k
        const n = near(tx, ty, 0, 70)
        if (n) await hop(n.px, n.y - foot(), n.el)
        else await hop(tx, ty)
      }
    },

    async roam(): Promise<void> {
      const n = pick([1, 2, 2, 3])
      for (let i = 0; i < n && (!i || quiet(calmSwimMs)); i++) {
        const q = near(pet.x, pet.y, 60, 330) || near(pet.x, pet.y, 60, 1200)
        if (q) {
          while (Math.hypot(q.px - pet.x, q.y - foot() - pet.y) > 340) {
            const m = near(lerp(pet.x, q.px, 0.45), lerp(pet.y, q.y, 0.45), 0, 90)
            if (!m) break
            await hop(m.px, m.y - foot(), m.el)
          }
          await hop(q.px, q.y - foot(), q.el)
        } else {
          const r = room()
          await hop(rnd(r.l, r.r), r.b)
        }
        await wait(rnd(150, 700))
      }
    },

    idle(): void {
      const n = pick([1, 1, 2])
      ;(async () => {
        for (let i = 0; i < n; i++) await croak(0.9)
      })().catch(() => {
        th = 0
      })
    },

    eat(w: Range[]): Promise<void> {
      return Math.random() < 0.65 ? lick(w) : shout(w)
    },

    stand(m: Point): Point {
      const n = near(m[0], m[1], size() * 0.9, size() * 3)
      return n ? [n.px, n.y - foot()] : [m[0] + (m[0] > window.innerWidth / 2 ? -1 : 1) * size() * 1.5, m[1] + size() * 0.1]
    },

    async aimAt(): Promise<void> {
      await wait(200)
    },

    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      x0 = pet.x
      y0 = pet.y
      for (let k = 0; k < n; k++) {
        const q = at()
        if (k) await hop(q[0], q[1] - foot(), null, 0.4)
        else await hop(q[0], q[1] - foot())
        flash()
      }
    },

    async unhit(): Promise<void> {
      await wait(260)
      const q = near(pet.x, pet.y, 50, 260)
      if (q) await hop(q.px, q.y - foot(), q.el)
      else await hop(x0, y0)
    },

    // 被點到：嚇得一跳跳出畫面，再從別的地方掉下來
    async startle(): Promise<void> {
      perch = null
      spit()
      croak(1.2, "呱！").catch(() => {
        th = 0
      })
      await anim(120, (p) => {
        c = 1.2 * p
      })
      fly = true
      const sy0 = pet.y
      const s = size()
      await anim(480, (p) => {
        c = 0
        air = 1
        pet.y = lerp(sy0, -s * 1.4, 1 - Math.pow(1 - p, 2))
      })
      await wait(500)
      const all = perches().filter((q) => Math.abs((q.x1 + q.x2) / 2 - pet.x) > 0)
      const q = all.length ? pick(all) : null
      const r = room()
      pet.x = q ? clamp(rnd(q.x1, q.x2), r.l, r.r) : rnd(r.l, r.r)
      const y = q ? q.y - foot() : r.b
      await anim(520, (p) => {
        air = 1 - p
        pet.y = lerp(-s * 1.4, y, p * p)
      })
      fly = false
      air = 0
      sit(q ? q.el : null)
      await anim(420, (p) => {
        c = 1.5 * (1 - p) * Math.pow(Math.cos(p * 7), 2)
      })
      c = 0
    },

    reset(): void {
      c = 0
      air = 0
      th = 0
      fly = false
      if (perch === null && isOn()) sit(null)
    },

    onOut(): void {
      perch = null
      fly = false
    },
  }
}
