import type { PetContext, PetSpecies, Point } from "./types"

const CENTER: Point = [528, 430]
const MOUTH: Point = [528, 300]

export function createRay(ctx: PetContext): PetSpecies {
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
    swimTo,
    reach,
    back,
    mid,
    bit,
    put,
    eaten,
    belly,
    spit,
    quiet,
    isReaderBusy,
    seen,
    room,
    calmPrankMs,
    ensureInkEl,
  } = ctx

  let x0 = 0
  let y0 = 0

  function wings() {
    const st = pet.stretch
    const k = pet.press
    const amp = (0.3 + 0.7 * st) * (1 - k)
    const f = Math.sin(pet.ph * 1.3) * amp
    const l = Math.sin(pet.ph * 1.3 - 1) * amp
    const A: Point = [520, 35]
    const B: Point = [528, 680]
    const tip = (x: number, y: number): Point => [
      528 + (x - 528) * (1 - 0.13 * (f + amp) - 0.24 * k),
      y + 75 * f + 60 * k,
    ]
    const midPt = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 45 * l - 20 * k]
    const R = tip(1017, 363)
    const Q = tip(84, 390)
    return { A, B, Q, R, c: [midPt(A, Q), midPt(Q, B), midPt(A, R), midPt(R, B)] as [Point, Point, Point, Point] }
  }

  function bellyPath(): string {
    const { A, B, Q, R, c } = wings()
    const X = (p: Point) => P(xf(p[0], p[1]))
    return `M${X(A)}Q${X(c[0])} ${X(Q)}Q${X(c[1])} ${X(B)}Q${X(c[3])} ${X(R)}Q${X(c[2])} ${X(A)}Z`
  }

  function quadOn(a: Point, m: Point, b: Point, u: number): Point {
    const v = 1 - u
    return [v * v * a[0] + 2 * u * v * m[0] + u * u * b[0], v * v * a[1] + 2 * u * v * m[1] + u * u * b[1]]
  }

  async function sweep(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const s = size()
    await swimTo(m[0], m[1] - s * 0.85 > room().t ? m[1] - s * 0.85 : m[1] + s * 0.85)
    const ok = () =>
      quiet(calmPrankMs) && !isReaderBusy() && w.every((r) => r.startContainer.isConnected && seen(r.getBoundingClientRect()))
    if (!ok()) return
    const D = pick([-1, 1])
    const row = D > 0 ? [...w] : [...w].reverse()
    const cw = w[0].getBoundingClientRect().width
    let u = 0
    const at = (): Point => {
      const q = mid(w[1])
      return [q[0] + D * cw * lerp(-2.6, 2.8, u), q[1] - Math.abs(u - 0.5) * cw * 0.8]
    }
    pet.vx = 0
    pet.vy = 0
    pet.face = () => {
      const q = at()
      return Math.atan2(pet.x - q[0], q[1] - pet.y)
    }
    await reach([0], at, 480)
    if (!ok()) {
      await back(300)
      pet.face = null
      return
    }
    await anim(300, (p) => {
      u = p
      const now = at()[0] * D
      while (row.length && mid(row[0])[0] * D < now) {
        const r = row.shift()!
        if (!r.startContainer.isConnected) continue
        const q = mid(r)
        const e = bit(r)
        const dx = D * rnd(70, 150)
        const up = rnd(35, 80)
        const rot = D * rnd(200, 520)
        const end: Point = [q[0] + dx, q[1] + 30]
        if (eaten) eaten.add(r)
        belly.push({ r, from: end })
        anim(
          rnd(650, 900),
          (k) => {
            put(e, [q[0] + dx * k, q[1] + 30 * k - Math.sin(k * Math.PI) * up], 1 - 0.3 * k, rot * k)
            e.style.opacity = String(1 - k * k * k)
          },
          true,
        ).then(() => e.remove())
      }
    })
    await wait(180)
    await back(420)
    pet.arms = []
    pet.face = null
  }

  async function cover(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const s = size()
    await swimTo(m[0] + rnd(-0.4, 0.4) * s, m[1] - s * 0.95 > room().t ? m[1] - s * 0.95 : m[1] + s * 0.95)
    const ok = () =>
      quiet(calmPrankMs) && !isReaderBusy() && w.every((r) => r.startContainer.isConnected && seen(r.getBoundingClientRect()))
    if (!ok()) return
    pet.face = () => 0
    const x = pet.x
    const y = pet.y
    pet.vx = 0
    pet.vy = 0
    await anim(900, (p) => {
      const e = ease(p)
      const q = mid(w[1])
      pet.x = lerp(x, q[0], e)
      pet.y = lerp(y, q[1], e)
      pet.press = clamp((p - 0.7) / 0.3, 0, 1)
    })
    if (!ok()) {
      pet.press = 0
      return
    }
    for (const r of w) {
      if (eaten) eaten.add(r)
      belly.push({ r })
    }
    await anim(750, (p) => {
      const q = mid(w[1])
      pet.x = q[0] + Math.sin(p * 25) * 1.6
      pet.y = q[1]
      pet.press = 1
    }) // 趴著嚼
    const y2 = pet.y
    const x2 = pet.x
    await anim(700, (p) => {
      pet.press = clamp(1 - p * 2.2, 0, 1)
      pet.y = y2 - ease(p) * s * 0.45
      pet.x = x2
    })
    pet.face = null
  }

  return {
    name: "魟",
    C: CENTER,
    mouth: MOUTH,
    reachMs: 480,
    belly: bellyPath,

    path(t: number, st: number): string {
      const { A, B, Q, R, c } = wings()
      const d = bellyPath() + L(quadOn(A, c[0], Q, 0.42), quadOn(A, c[2], R, 0.48)) + L(A, B)
      // 尾巴：平常是字的彎鉤，游泳時拖直，掃字時甩出去
      let x = B[0]
      let y = B[1]
      const pts: Point[] = [[x, y]]
      const hook = 1.94 * (1 - 0.93 * st)
      for (let i = 0; i < 10; i++) {
        const a = (i < 5 ? 0 : hook) + Math.sin(t * (2 + st * 2) - i * 0.45) * (i + 1) * (0.012 + 0.03 * st)
        x += Math.sin(a) * 50
        y += Math.cos(a) * 50
        pts.push([x, y])
      }
      let q = pts.map((p) => xf(p[0], p[1]))
      if (pet.ext > 0 && pet.aim) {
        const e = pet.ext
        const s = q[0]
        const T = pet.aim(0)
        const D = Math.hypot(T[0] - s[0], T[1] - s[1])
        const k: Point = [s[0] - Math.sin(pet.a) * D * 0.5, s[1] + Math.cos(pet.a) * D * 0.5]
        q = q.map((p, i) => {
          const b = quadOn(s, k, T, i / 10)
          return [lerp(p[0], b[0], e), lerp(p[1], b[1], e)]
        })
      }
      return d + "M" + q.map(P).join("L")
    },

    async swimTo(x: number, y: number): Promise<void> {
      pet.h = Math.hypot(pet.vx, pet.vy) > 25 ? Math.atan2(pet.vx, -pet.vy) : pet.a
      await anim(9000, (_p, dt) => {
        const dx = x - pet.x
        const dy = y - pet.y
        const d = Math.hypot(dx, dy)
        if (d < 16) {
          pet.vx *= 0.4
          pet.vy *= 0.4
          return true
        }
        let da = Math.atan2(dx, -dy) - pet.h
        da = Math.atan2(Math.sin(da), Math.cos(da))
        const turnRate = (2 + 260 / d) * dt * pet.dash
        pet.h += clamp(da, -turnRate, turnRate)
        const v = clamp(d * 1.6, 55, 230) * pet.dash * (1 - 0.45 * Math.min(1, Math.abs(da) / 1.6))
        const now = Math.hypot(pet.vx, pet.vy)
        const u = lerp(now, v, 1 - Math.exp(-4 * dt))
        pet.vx = Math.sin(pet.h) * u
        pet.vy = -Math.cos(pet.h) * u
      })
    },

    // 按按鈕：頭朝按鈕，用嘴尖啄一下
    async aimAt(at: () => Point): Promise<void> {
      pet.face = () => {
        const q = at()
        return Math.atan2(q[0] - pet.x, pet.y - q[1])
      }
      await anim(1200, () => Math.abs(Math.sin((pet.face!() - pet.a) / 2)) < 0.03 && Math.hypot(pet.vx, pet.vy) < 25)
    },

    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      pet.vx = 0
      pet.vy = 0
      const a = pet.a
      pet.face = () => a
      const x = (x0 = pet.x)
      const y = (y0 = pet.y)
      const R = size() * 0.395
      const go = (from: number, to: number, ms: number) =>
        anim(ms, (p) => {
          const q = at()
          const e = lerp(from, to, ease(p))
          pet.x = lerp(x, q[0] - Math.sin(a) * R, e)
          pet.y = lerp(y, q[1] + Math.cos(a) * R, e)
        })
      await go(0, -0.18, 260) // 先往後縮
      for (let k = 0; k < n; k++) {
        await go(k ? 0.6 : -0.18, 1, k ? 110 : 190)
        flash()
        if (k < n - 1) await go(1, 0.6, 130)
      }
    },

    async unhit(): Promise<void> {
      const x = pet.x
      const y = pet.y
      await anim(420, (p) => {
        const e = ease(p)
        pet.x = lerp(x, x0, e)
        pet.y = lerp(y, y0, e)
      })
      pet.face = null
    },

    // 吃字有兩種：蓋住吃掉、用尾巴掃掉
    eat(w: Range[]): Promise<void> {
      return Math.random() < 0.5 ? cover(w) : sweep(w)
    },

    async startle(): Promise<void> {
      const inkEl = ensureInkEl()
      const m: Point = [pet.x, pet.y]
      const s = size()
      const NS = "http://www.w3.org/2000/svg"
      for (let i = 0; i < 44; i++) {
        const c = document.createElementNS(NS, "circle")
        const a = rnd(0, 6.3)
        const d = rnd(0.35, 1.15) * s
        const R = rnd(0.9, 2.3)
        const up = rnd(4, 20)
        inkEl.append(c)
        c.setAttribute("r", String(R))
        anim(
          rnd(900, 1700),
          (p) => {
            const k = 1 - Math.pow(1 - p, 3)
            c.setAttribute("cx", String(m[0] + Math.cos(a) * d * k))
            c.setAttribute("cy", String(m[1] + Math.sin(a) * d * 0.6 * k - Math.sin(p * Math.PI) * up + p * p * 14))
            c.setAttribute("opacity", String(0.75 * (1 - p * p)))
          },
          true,
        ).then(() => c.remove())
      }
      spit()
      pet.dash = 2.2
      const r = room()
      try {
        await swimTo(pet.x < window.innerWidth / 2 ? r.r : r.l, rnd(r.t, r.b))
      } finally {
        pet.dash = 1
      }
    },
  }
}
