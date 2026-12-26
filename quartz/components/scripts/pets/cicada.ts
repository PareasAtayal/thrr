import type { PetContext, PetSpecies, Point } from "./types"
import { createOkCheck, createPerchHelpers, findAround, getArticleFont, swapChar } from "./shared"

const NS = "http://www.w3.org/2000/svg"

export interface FlightParams {
  v: number
  wig: number
  amp: number
  jit: number
}

export interface FlightOpt {
  v?: number
  straight?: number
  keep?: number
  on?: (p: number, i: number) => void
}

export function createBugBase(ctx: PetContext, foot: () => number, flight: FlightParams) {
  const { pet, anim, rnd, lerp, ease, clamp, room, isLeaving } = ctx
  const perch = createPerchHelpers(ctx, foot)
  let wo = 0
  let walk = 0

  function land(): void {
    perch.setFlying(false)
    perch.sit(document.querySelector("article"))
  }

  // 歪歪扭扭地飛（蟬與螢共用，可帶入 v、wig、amp、jit）
  async function flyTo(x: number, y: number, opt: FlightOpt = {}): Promise<void> {
    const x0 = pet.x
    const y0 = pet.y
    const D = Math.hypot(x - x0, y - y0)
    if (D < 5) {
      land()
      return
    }
    const n: Point = [-(y - y0) / D, (x - x0) / D]
    const speed = opt.v ?? (isLeaving() ? 230 : flight.v)
    const T = Math.max(260, (D / speed) * 1000)
    const q = Math.max(1, T / flight.wig)
    const w = opt.straight ? 0 : clamp(D * 0.12, 6, 34) * flight.amp
    const f1 = rnd(2, 4) * q
    const f2 = rnd(5, 9) * q
    const ph = rnd(0, 6)
    const h = Math.atan2(x - x0, -(y - y0))
    perch.setFlying(true)
    perch.clearPerch()
    await anim(130, (p) => {
      wo = p
    })
    let i = 0
    try {
      await anim(T, (p) => {
        const e = opt.straight ? p * p : ease(p)
        const b = Math.sin(p * Math.PI)
        const o = w * b * (Math.sin(p * f1 * 3 + ph) + 0.5 * Math.sin(p * f2 * 3))
        pet.vx = 0
        pet.vy = 0
        pet.x = lerp(x0, x, e) + n[0] * o
        pet.y = lerp(y0, y, e) + n[1] * o
        pet.face = () => h + flight.jit * b * Math.sin(p * f2 * 3 + ph)
        opt.on?.(p, i++)
      })
    } finally {
      pet.face = null
    }
    land()
    if (!opt.keep) {
      await anim(180, (p) => {
        wo = 1 - p
      })
    }
    wo = 0
  }

  async function crawl(): Promise<void> {
    const cur = perch.getPerch()
    if (!cur) return
    const a = rnd(-0.9, 0.9)
    const d = rnd(26, 80)
    const x0 = cur.ox
    const y0 = cur.oy
    pet.face = () => a
    const r = room()
    await anim(d * 34, (p) => {
      walk = 1
      const active = perch.getPerch()
      if (!active) return
      const x = x0 + Math.sin(a) * d * p
      const y = y0 - Math.cos(a) * d * p
      const nx = pet.x + (x - active.ox)
      const ny = pet.y + (y - active.oy)
      if (nx > r.l && nx < r.r && ny > r.t) {
        active.ox = x
        active.oy = y
      }
    })
    walk = 0
    pet.face = null
  }

  return {
    perch,
    land,
    flyTo,
    crawl,
    getWo: () => wo,
    setWo: (v: number) => {
      wo = v
    },
    getWalk: () => walk,
    setWalk: (v: number) => {
      walk = v
    },
  }
}

export function createCicada(ctx: PetContext): PetSpecies {
  const {
    pet,
    size,
    L,
    anim,
    wait,
    rnd,
    clamp,
    ease,
    mid,
    bit,
    eaten,
    belly,
    quiet,
    isReaderBusy,
    room,
    calmPrankMs,
    isOn,
    ensureInkEl,
    ensureBitsRoot,
  } = ctx

  const foot = (): number => size() * 0.42
  const bug = createBugBase(ctx, foot, { v: 125, wig: 1500, amp: 1, jit: 0.5 })
  const ok = createOkCheck(ctx)

  let sing = 0
  let x0 = 0
  let y0 = 0

  function rotPt(x: number, y: number, ox: number, oy: number, A: number): Point {
    return [ox + (x - ox) * Math.cos(A) - (y - oy) * Math.sin(A), oy + (x - ox) * Math.sin(A) + (y - oy) * Math.cos(A)]
  }

  // 冒出飄走的「唧」
  function note(big = 0.8): void {
    const bitsRoot = ensureBitsRoot()
    const o: Point = [pet.x, pet.y]
    const a = rnd(-2.6, -0.5)
    const R = size()
    const e = document.createElement("span")
    e.className = "bit swap"
    e.setAttribute("aria-hidden", "true")
    e.textContent = "唧"
    e.style.font = getArticleFont()
    e.style.lineHeight = "1"
    bitsRoot.append(e)
    anim(
      1000,
      (p) => {
        const d = R * (0.45 + 0.75 * p)
        ctx.put(e, [o[0] + Math.cos(a) * d + Math.sin(p * 30) * 2, o[1] + Math.sin(a) * d], big * Math.min(1, p * 6), Math.sin(p * 20) * 12)
        e.style.opacity = String(p > 0.55 ? (1 - p) * 2.2 : 1)
      },
      true,
    ).then(() => e.remove())
  }

  async function chirp(): Promise<void> {
    note(0.75)
    await anim(420, (p) => {
      sing = 0.6 * Math.sin(p * Math.PI)
    })
    sing = 0
  }

  // 吃法一：越叫越大聲，一圈一圈傳染成唧
  async function song(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const r = room()
    await bug.flyTo(clamp(m[0] + rnd(-40, 40), r.l, r.r), clamp(m[1] + rnd(-20, 40), r.t, r.b))
    if (!ok(w)) return
    await wait(300)
    const R = size() * rnd(2.1, 3.1)
    const T = 3200
    const list = findAround(ctx, pet.x, pet.y, R).filter(() => Math.random() < 0.62)
    const inkEl = ensureInkEl()
    let wave = -1
    let noteIdx = -1
    let stop = false
    await anim(500, (p) => {
      sing = 0.4 * p
    })
    await anim(T, (p) => {
      if (!quiet(calmPrankMs) || isReaderBusy()) stop = true
      if (stop) return true
      sing = 0.4 + 0.6 * Math.min(1, p * 2)
      const k = Math.floor((p * T) / 420)
      const q = Math.floor((p * T) / 330)
      if (k !== wave) {
        wave = k
        const c = document.createElementNS(NS, "circle")
        c.setAttribute("fill", "none")
        c.setAttribute("stroke", "currentColor")
        c.setAttribute("stroke-dasharray", "3 4")
        inkEl.append(c)
        const o: Point = [pet.x, pet.y]
        anim(
          900,
          (u) => {
            c.setAttribute("cx", String(o[0]))
            c.setAttribute("cy", String(o[1]))
            c.setAttribute("r", String(size() * 0.4 + (R - size() * 0.4) * u))
            c.setAttribute("stroke-width", "1.5")
            c.setAttribute("opacity", String(0.5 * (1 - u)))
          },
          true,
        ).then(() => c.remove())
      }
      if (q !== noteIdx) {
        noteIdx = q
        note(0.9)
      }
      while (list.length && list[0].d < R * (0.12 + p)) {
        const c = list.shift()!
        if (c.r.startContainer.isConnected) {
          swapChar(ctx, c.r, "唧").hum = true
        }
      }
    })
    await anim(500, (p) => {
      sing *= 1 - p
    })
    sing = 0
  }

  // 吃法二：趴在字上，把汁吸乾，字變得又瘦又淡（在 .bit.swap 內放 <span> 做變形，不動文章）
  async function sip(w: Range[]): Promise<void> {
    const row = [w[0], w[2]]
    for (const r of row) {
      if (!ok(w)) break
      const q = mid(r)
      await bug.flyTo(q[0], q[1] + size() * 0.36)
      if (!ok(w)) break
      await wait(200)
      if (!r.startContainer.isConnected) break
      const e = bit(r)
      const inner = document.createElement("span")
      const b = { r, el: e }
      e.classList.add("swap")
      inner.textContent = e.textContent
      inner.style.cssText = "display:inline-block;transform-origin:50% 60%"
      e.textContent = ""
      e.append(inner)
      eaten?.add(r)
      belly.push(b)
      await anim(1700, (p) => {
        pet.gulp = 0.55 * Math.abs(Math.sin(p * 14))
        inner.style.transform = `scale(${1 - 0.62 * p},${1 - 0.12 * p}) skewX(${-9 * p}deg)`
        inner.style.opacity = String(1 - 0.68 * p)
      })
      pet.gulp = 0
      await wait(250)
    }
    await chirp()
  }

  function buildPath(t: number): string {
    const v = sing
    const hum = () => (v ? rnd(-9, 9) * v : 0)
    const k = bug.getWalk()
    const wo = bug.getWo()
    const a = wo ? wo * (0.75 + 0.55 * Math.abs(Math.sin(t * 46))) : 0.045 * v * Math.sin(t * 90)
    const g = pet.gulp * 20
    const lg = (i: number) => k * 34 * Math.sin(t * 15 + i * 2.1)
    // 翅膀：收著時就是字的兩格，飛的時候往外張開
    const W = (x0: number, x1: number, d: number): Point[] =>
      [
        [x0, 481],
        [x1, 481],
        [x1, 893],
        [x0, 893],
        [x0, 481],
      ].map(([x, y]) => rotPt(x, y, (x0 + x1) / 2, 481, d * a))
    const e1 = hum()
    const e2 = hum()
    const sq = (x: number, y: number, o: number) => L([x + o, y], [x + 117 + o, y], [x + 117 + o, y + 116], [x + o, y + 116]) + "Z"
    return (
      sq(366, 81, e1) +
      sq(630, 81, e2) +
      L([219 + lg(0) * 0.4, 77 + lg(0)], [219, 281], [870, 281], [870 - lg(1) * 0.4, 77 + lg(1)]) +
      L([370 - g, 281], [370 - g, 481]) +
      L([742 + g, 281], [742 + g, 481]) +
      L([370 - g, 281], [742 + g, 481]) +
      L([742 + g, 281], [370 - g, 481]) +
      L([231, 481 + lg(2)], [370 - g, 481], [742 + g, 481], [870, 481 + lg(3)]) +
      L([559, 481], [559, 893]) +
      L(...W(370 - g, 559, 1)) +
      L(...W(559, 742 + g, -1)) +
      L([213, 902 + lg(4)], [213, 657], [370 - g, 657]) +
      L([742 + g, 657], [886, 657], [886, 907 + lg(5)])
    )
  }

  return {
    name: "蟬",
    C: [555, 490],
    mouth: [555, 200],
    reachMs: 300,
    still: true,
    get sing() {
      return sing
    },
    tick: bug.perch.tick,
    path: buildPath,
    swimTo: (x, y) => bug.flyTo(x, y),

    async roam(): Promise<void> {
      if (Math.random() < 0.5 && bug.perch.getPerch()) {
        await bug.crawl()
      } else {
        const r = room()
        await bug.flyTo(rnd(r.l, r.r), rnd(r.t, r.b))
      }
      await wait(rnd(200, 700))
      if (Math.random() < 0.4) await chirp()
    },

    idle(): void {
      chirp().catch(() => {
        sing = 0
      })
    },

    eat(w: Range[]): Promise<void> {
      return Math.random() < 0.72 ? song(w) : sip(w)
    },

    stand(m: Point): Point {
      const s = size()
      const r = room()
      const d = m[0] > window.innerWidth / 2 ? -1 : 1
      const up = m[1] - s * 1.9 > r.t
      return [m[0] + d * s * (up ? 0.7 : 2), up ? m[1] - s * 1.7 : m[1] + s * 0.5]
    },

    async aimAt(at: () => Point): Promise<void> {
      const q = at()
      const a = Math.atan2(q[0] - pet.x, pet.y - q[1])
      pet.face = () => a
      await wait(380)
    },

    // 按按鈕：直直飛過去一頭撞上，彈開
    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      x0 = pet.x
      y0 = pet.y
      for (let k = 0; k < n; k++) {
        const q = at()
        const D = Math.hypot(q[0] - pet.x, q[1] - pet.y) || 1
        const u: Point = [(q[0] - pet.x) / D, (q[1] - pet.y) / D]
        const s = size() * 0.4
        await bug.flyTo(q[0] - u[0] * s, q[1] - u[1] * s, { straight: 1, v: 300, keep: 1 })
        flash()
        const hx = pet.x
        const hy = pet.y
        const a = Math.atan2(u[0], -u[1])
        bug.perch.setFlying(true)
        await anim(260, (p) => {
          pet.x = hx - u[0] * 34 * ease(p)
          pet.y = hy - u[1] * 34 * ease(p) - 12 * Math.sin(p * Math.PI)
          pet.face = () => a + Math.sin(p * 9) * 0.8 * (1 - p)
        })
        bug.land()
      }
      bug.setWo(0)
    },

    async unhit(): Promise<void> {
      pet.face = null
      await wait(350)
      await bug.flyTo(x0, y0)
    },

    // 被點到：留下空殼，邊撒尿邊飛走
    async startle(): Promise<void> {
      const inkEl = ensureInkEl()
      const shellEl = document.createElementNS(NS, "path")
      const el = document.querySelector("article")
      const b0 = el ? el.getBoundingClientRect() : { left: 0, top: 0 }
      shellEl.setAttribute("d", buildPath(pet.t))
      shellEl.setAttribute("stroke", "currentColor")
      shellEl.setAttribute("stroke-width", String(size() * 0.02))
      shellEl.setAttribute("stroke-dasharray", "4 2.5")
      inkEl.append(shellEl)
      anim(
        6500,
        (p) => {
          const b = el && el.isConnected ? el.getBoundingClientRect() : { left: 0, top: 0 }
          shellEl.setAttribute("transform", `translate(${b.left - b0.left} ${b.top - b0.top + (p > 0.8 ? (p - 0.8) * 60 : 0)})`)
          shellEl.setAttribute("opacity", String(p > 0.8 ? 0.5 * (1 - p) * 5 : 0.5))
        },
        true,
      ).then(() => shellEl.remove())

      ctx.spit()
      sing = 0
      const r = room()
      const dropUrine = () => {
        const e = document.createElementNS(NS, "circle")
        const x = pet.x - Math.sin(pet.a) * size() * 0.4
        const y = pet.y + Math.cos(pet.a) * size() * 0.4
        const vx = rnd(-26, 26)
        const vy = rnd(-20, 30)
        e.setAttribute("r", String(rnd(1.1, 2.3)))
        inkEl.append(e)
        anim(
          rnd(600, 900),
          (p) => {
            e.setAttribute("cx", String(x + vx * p))
            e.setAttribute("cy", String(y + vy * p + 120 * p * p))
            e.setAttribute("opacity", String(0.7 * (1 - p * p)))
          },
          true,
        ).then(() => e.remove())
      }
      let nx = pet.x
      let ny = pet.y
      let k = 0
      do {
        nx = rnd(r.l, r.r)
        ny = rnd(r.t, r.b)
      } while (Math.hypot(nx - pet.x, ny - pet.y) < window.innerWidth * 0.35 && k++ < 20)
      await bug.flyTo(nx, ny, {
        v: 240,
        on: (p, i) => {
          if (p < 0.62 && i % 3 === 0) dropUrine()
        },
      })
      await wait(400)
    },

    reset(): void {
      bug.setWo(0)
      bug.setWalk(0)
      sing = 0
      bug.perch.setFlying(false)
      if (bug.perch.getPerch() === null && isOn()) bug.land()
    },

    onOut(): void {
      bug.perch.clearPerch()
      bug.perch.setFlying(false)
    },
  }
}
