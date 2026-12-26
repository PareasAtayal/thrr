import type { PetContext, PetSpecies, Point } from "./types"
import { createOkCheck, createPerchHelpers } from "./shared"

const NS = "http://www.w3.org/2000/svg"

export interface ShellApi {
  pet: PetContext["pet"]
  size: PetContext["size"]
  foot: () => number
  perch: ReturnType<typeof createPerchHelpers>
  ok: (w: Range[]) => boolean
  getW: () => number
  setW: (v: number) => void
  getRl: () => number
  setRl: (v: number) => void
  getRot: () => number
  setRot: (v: number) => void
  getE1: () => number
  setE1: (v: number) => void
  getE2: () => number
  setE2: (v: number) => void
  out: (ms?: number) => Promise<void>
  hide: (ms?: number) => Promise<void>
  roll: (x: number, y: number, el?: Element | null, onmove?: (p: number) => void, v?: number) => Promise<void>
  swimTo: (x: number, y: number, el?: Element | null) => Promise<void>
  look: () => Promise<void>
  above: (w: Range[], D: number, gap: number) => Promise<void>
  side: (w: Range[]) => number
}

export interface ShellConfig {
  name: string
  shell: Point[][]
  x1: number
  x2: number
  base: number
  K: Point
  E1: Point
  E2: Point
  G: number
  toe: number
  eat2: (ctx: PetContext, api: ShellApi, w: Range[]) => Promise<void>
  own: (
    ctx: PetContext,
    api: ShellApi,
  ) => Pick<PetSpecies, "hit" | "unhit" | "startle">
}

export function createShell(ctx: PetContext, o: ShellConfig): PetSpecies {
  const {
    pet,
    size,
    xf,
    P,
    L,
    anim,
    wait,
    rnd,
    lerp,
    pick,
    ease,
    clamp,
    mid,
    bit,
    put,
    setHeld,
    eaten,
    belly,
    isOn,
    ensureInkEl,
  } = ctx

  let dir = 1
  let f = 1
  let w = 0
  let rl = 0
  let rot = 0
  let dip = 0
  let mv = 0
  let e1 = 1
  let e2 = 1

  const foot = (): number => (size() * (o.base + 18 - 620)) / 1000
  const perch = createPerchHelpers(ctx, foot)
  const ok = createOkCheck(ctx)

  function slime(el: Element | null, pts: Point[]) {
    const inkEl = ensureInkEl()
    const c = document.createElementNS(NS, "path")
    c.setAttribute("stroke", "currentColor")
    c.setAttribute("stroke-width", "2.2")
    c.setAttribute("stroke-dasharray", "5 3 1 3")
    inkEl.append(c)
    let doneFlag = 0
    const run = () =>
      anim(
        4e3,
        (p) => {
          const b = el && el.isConnected ? el.getBoundingClientRect() : { left: 0, top: 0 }
          c.setAttribute("opacity", String(0.38 * (doneFlag ? 1 - p : 1)))
          if (pts.length > 1) c.setAttribute("d", "M" + pts.map((q) => P([q[0] + b.left, q[1] + b.top])).join("L"))
        },
        true,
      )
    return {
      done() {
        doneFlag = 1
        run().then(() => c.remove())
      },
      live: run(),
    }
  }

  async function out(ms = 380): Promise<void> {
    await anim(ms, (p) => {
      w = 1 - ease(p)
    })
    w = 0
  }

  async function hide(ms = 200): Promise<void> {
    const a = w
    await anim(ms, (p) => {
      w = lerp(a, 1, ease(p))
    })
    w = 1
  }

  // 直線爬一段；上下爬時身體轉 90 度
  async function crawl(x: number, y: number, el: Element | null = null, v = 38): Promise<void> {
    const x0 = pet.x
    const y0 = pet.y
    const D = Math.hypot(x - x0, y - y0)
    if (D < 2) {
      perch.sit(el)
      return
    }
    const up = Math.abs(y - y0) > Math.abs(x - x0)
    if (!up) dir = x > x0 ? 1 : -1
    const A = up ? (y < y0 ? -1 : 1) * dir * 1.45 : 0
    const e0 = el && el.isConnected ? el.getBoundingClientRect() : null
    const pts: Point[] = []
    const sl = slime(el, pts)
    let last = -1
    perch.setFlying(true)
    perch.clearPerch()
    pet.face = () => A
    try {
      await anim((D / v) * 1000, (p) => {
        const m = el && el.isConnected ? el.getBoundingClientRect() : null
        const dx = m && e0 ? m.left - e0.left : 0
        const dy = m && e0 ? m.top - e0.top : 0
        mv = Math.min(1, p * 8, (1 - p) * 8 + 0.15)
        pet.vx = 0
        pet.vy = 0
        pet.x = lerp(x0, x, p) + dx
        pet.y = lerp(y0, y, p) + dy
        if (p * D - last > 6) {
          last = p * D
          const ft = foot()
          const b = m || { left: 0, top: 0 }
          pts.push([pet.x - Math.sin(pet.a) * ft - b.left, pet.y + Math.cos(pet.a) * ft - b.top])
        }
      })
    } finally {
      sl.done()
      mv = 0
      perch.setFlying(false)
      pet.face = null
    }
    perch.sit(el)
  }

  // 縮進殼裡滾過去
  async function roll(x: number, y: number, el: Element | null = null, onmove?: (p: number) => void, v = 300): Promise<void> {
    const x0 = pet.x
    const y0 = pet.y
    const D = Math.hypot(x - x0, y - y0)
    const d = x >= x0 ? 1 : -1
    dir = d
    await hide()
    const e0 = el && el.isConnected ? el.getBoundingClientRect() : null
    const H = 6 + Math.min(40, Math.abs(y - y0) * 0.3)
    const R = size() * 0.33
    const turnAng = Math.max(1, Math.round(D / R / 6.283)) * 6.283 * d * f * d
    perch.setFlying(true)
    perch.clearPerch()
    await anim(Math.max(380, (D / v) * 1000), (p) => {
      const m = el && el.isConnected ? el.getBoundingClientRect() : null
      pet.vx = 0
      pet.vy = 0
      rl = Math.min(1, p * 6, (1 - p) * 6)
      rot = turnAng * p * Math.sign(f || 1)
      pet.x = lerp(x0, x, p) + (m && e0 ? m.left - e0.left : 0)
      pet.y = lerp(y0, y, p) + (m && e0 ? m.top - e0.top : 0) - 4 * H * p * (1 - p) - (onmove ? 0 : Math.abs(Math.sin(p * D / R / 2)) * 3)
      onmove?.(p)
    })
    rot = 0
    rl = 0
    perch.setFlying(false)
    perch.sit(el)
    await wait(160)
    await out()
  }

  async function swimTo(x: number, y: number, el: Element | null = null): Promise<void> {
    const D = Math.hypot(x - pet.x, y - pet.y)
    if (D < 4) return
    if (D > 110) {
      await roll(x, y, el)
      return
    }
    if (Math.abs(x - pet.x) > 3) await crawl(x, pet.y, el, 80)
    if (Math.abs(y - pet.y) > 3) await crawl(x, y, el, 80)
  }

  // 眼柄輪流伸縮
  async function look(): Promise<void> {
    const first = Math.random() < 0.5
    await anim(900, (p) => {
      const v = 1 - 0.6 * Math.sin(p * Math.PI)
      if (first) e1 = v
      else e2 = v
    })
    if (first) e1 = 1
    else e2 = 1
  }

  // 站到這個字的那一行上，嘴對著第一個字
  async function above(wRange: Range[], D: number, gap: number): Promise<void> {
    const q = mid(wRange[D > 0 ? 0 : 2])
    const host = wRange[0].startContainer.parentElement || document.body
    const fs = parseFloat(getComputedStyle(host).fontSize) || 16
    await swimTo(q[0] - D * gap, q[1] - fs * 0.52 - foot(), wRange[0].startContainer.parentElement)
    dir = D
  }

  function side(wRange: Range[]): number {
    const a = mid(wRange[0])[0]
    const b = mid(wRange[2])[0]
    const s = size()
    return a - s * 1.6 < 0 ? -1 : b + s * 1.6 > window.innerWidth ? 1 : pick([-1, 1])
  }

  function crumb(q: Point, k: number): void {
    const inkEl = ensureInkEl()
    for (let i = 0; i < 2; i++) {
      const c = document.createElementNS(NS, "circle")
      const x = q[0] + rnd(-6, 6)
      const y = q[1] - 6 + k * 2
      const d = rnd(-10, 10)
      c.setAttribute("r", String(rnd(0.7, 1.4)))
      inkEl.append(c)
      anim(
        500,
        (p) => {
          c.setAttribute("cx", String(x + d * p))
          c.setAttribute("cy", String(y - 8 * p + 26 * p * p))
          c.setAttribute("opacity", String(0.8 * (1 - p)))
        },
        true,
      ).then(() => c.remove())
    }
  }

  // 吃法一：一口一口從上面往下啃
  async function gnaw(wRange: Range[]): Promise<void> {
    const D = side(wRange)
    const s = size()
    const row = D > 0 ? [...wRange] : [...wRange].reverse()
    const el = wRange[0].startContainer.parentElement
    await above(wRange, D, s * 0.75)
    if (!ok(wRange)) return
    await wait(250)
    for (const r of row) {
      if (!ok(wRange)) break
      await crawl(mid(r)[0] - D * s * 0.4, pet.y, el, 34)
      await anim(220, (p) => {
        dip = ease(p)
      })
      const e = bit(r)
      setHeld(e)
      eaten?.add(r)
      belly.push({ r })
      const jag = Array.from({ length: 6 }, () => rnd(0, 16))
      let n = -1
      await anim(900, (p) => {
        put(e, mid(r))
        const k = Math.floor(p * 6)
        if (k !== n) {
          n = k
          for (let i = 0; i < jag.length; i++) jag[i] = rnd(0, 15)
          crumb(mid(r), k)
        }
        dip = 1 - 0.22 * Math.abs(Math.sin(p * 18.8))
        e.style.clipPath = `polygon(${jag.map((j, i) => `${i * 20}% ${Math.min(100, k * 17 + (k ? j : 0))}%`).join(",")},100% 100%,0 100%)`
      })
      e.remove()
      setHeld(null)
      await anim(200, (p) => {
        dip = 1 - ease(p)
      })
      dip = 0
    }
    await look()
  }

  async function roam(): Promise<void> {
    const ft = foot()
    const here = perch.perches().filter((q) => Math.abs(q.y - ft - pet.y) < 5 && pet.x > q.x1 - 12 && pet.x < q.x2 + 12)
    if (here.length && Math.random() < 0.68) {
      const q = pick(here)
      const l = pet.x - q.x1
      const rr = q.x2 - pet.x
      const d = l < 50 ? 1 : rr < 50 ? -1 : pick([-1, 1])
      await crawl(clamp(pet.x + d * rnd(60, 170), q.x1, q.x2), q.y - ft, q.el, rnd(26, 40))
    } else {
      const q = perch.near(pet.x, pet.y, 24, 120) || perch.near(pet.x, pet.y, 60, 1500)
      if (!q) {
        await wait(800)
        return
      }
      const y = q.y - ft
      if (Math.hypot(q.px - pet.x, y - pet.y) > 190) {
        await roll(q.px, y, q.el)
      } else {
        await crawl(q.px, pet.y, q.el, 36)
        await crawl(q.px, y, q.el, 36)
      }
    }
    await look()
  }

  const api: ShellApi = {
    pet,
    size,
    foot,
    perch,
    ok,
    getW: () => w,
    setW: (v) => { w = v },
    getRl: () => rl,
    setRl: (v) => { rl = v },
    getRot: () => rot,
    setRot: (v) => { rot = v },
    getE1: () => e1,
    setE1: (v) => { e1 = v },
    getE2: () => e2,
    setE2: (v) => { e2 = v },
    out,
    hide,
    roll,
    swimTo,
    look,
    above,
    side,
  }

  const own = o.own(ctx, api)

  return {
    name: o.name,
    C: [480, 620],
    reachMs: 620,
    still: true,
    get mouth(): Point {
      return [480 + f * (w > 0.5 ? 0 : 440), w > 0.5 ? 600 : 800]
    },

    tick(dt: number): void {
      f = lerp(f, dir, 1 - Math.exp(-8 * dt))
      perch.tick()
    },

    path(t: number): string {
      const { K, E1, E2, G, toe, base, x2, x1 } = o
      const F = Math.abs(f) < 0.08 ? 0.08 * (Math.sign(f) || 1) : f
      const c = Math.cos(rot)
      const n = Math.sin(rot)
      const X = (x: number, y: number): Point => {
        const u = (x - 480 + rl * (480 - (x1 + x2) / 2)) * F
        const v = y - 620 + rl * 70
        return [480 + u * c - v * n, 620 + u * n + v * c]
      }
      const l = (...q: Point[]) => L(...q.map((v) => X(v[0], v[1])))
      const rock = mv * 9 * Math.sin(t * 5)
      const sh = (q: Point[]) => l(...q.map(([x, y]): Point => [x - (rock * (base - y)) / 500, y]))
      const into = (p: Point): Point => [lerp(p[0], x2, w), lerp(p[1], base - 70, w)]
      const dp = dip
      let d = o.shell.map((q) => sh(q)).join("")
      if (w > 0.97) return d + l([x2, base], [x2 + 1, base])
      const k: Point = [K[0] + dp * 100, K[1] + dp * 170]
      const eye = (E: Point, e: number, i: number): Point => {
        const s = 26 * Math.sin(t * 1.3 + i * 2) + mv * 16 * Math.sin(t * 4 + i)
        const m = e * (1 - w)
        return into([k[0] + (E[0] - K[0] + s + dp * 90) * m, k[1] + (E[1] - K[1] + dp * 120) * m])
      }
      const T = into([toe + mv * 45 * Math.sin(t * 4.2), base])
      T[1] = base
      d += l(eye(E1, e1, 0), into(k), T) + l(into(k), [lerp(G, x2, w), base])
      if (pet.ext > 0 && pet.aim) {
        const a = xf(...X(...into(k)))
        const b = xf(...X(...eye(E2, e2, 1)))
        const q = pet.aim(0)
        const e = pet.ext
        const z: Point = [lerp(b[0], q[0], e), lerp(b[1], q[1], e)]
        d += `M${P(a)}Q${P([lerp(a[0], b[0], 0.9), lerp(a[1], b[1], 0.9)])} ${P(z)}`
      } else {
        d += l(into(k), eye(E2, e2, 1))
      }
      const footPts: Point[] = []
      for (let i = 0; i <= 9; i++) {
        footPts.push([lerp(x2, T[0], i / 9), base - Math.max(0, mv * 20 * Math.sin(i * 1.5 - t * 9)) * (i % 9 ? 1 : 0)])
      }
      return d + l(...footPts)
    },

    swimTo,
    roam,
    idle(): void {
      look().catch(() => {
        e1 = 1
        e2 = 1
      })
    },
    eat(wRange: Range[]): Promise<void> {
      if (mid(wRange[1])[1] <= size() * 1.15) return roam()
      return Math.random() < 0.55 ? gnaw(wRange) : o.eat2(ctx, api, wRange)
    },
    stand(m: Point): Point {
      const n = perch.near(m[0], m[1], size() * 0.7, size() * 1.7)
      return n ? [n.px, n.y - foot()] : [m[0] + (m[0] > window.innerWidth / 2 ? -1 : 1) * size() * 1.2, m[1] - size() * 0.1]
    },
    async aimAt(at: () => Point): Promise<void> {
      dir = at()[0] > pet.x ? 1 : -1
      await wait(300)
    },
    hit: own.hit,
    unhit: own.unhit,
    startle: own.startle,

    reset(): void {
      w = 0
      rl = 0
      rot = 0
      dip = 0
      mv = 0
      e1 = 1
      e2 = 1
      perch.setFlying(false)
      if (perch.getPerch() === null && isOn()) perch.sit(null)
    },

    onOut(): void {
      perch.clearPerch()
      perch.setFlying(false)
    },
  }
}
