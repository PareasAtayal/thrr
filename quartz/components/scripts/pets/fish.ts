import type { PetContext, PetSpecies, Point } from "./types"

const CENTER: Point = [545, 483]
const NS = "http://www.w3.org/2000/svg"

export function createFish(ctx: PetContext): PetSpecies {
  const {
    pet,
    size,
    mouth,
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
    mid,
    bit,
    put,
    eaten,
    belly,
    loose,
    spit,
    quiet,
    isReaderBusy,
    seen,
    room,
    calmPrankMs,
    ensureInkEl,
  } = ctx

  let dir = 1
  let f = 1
  let o = 0
  let curl = 0
  let bx = 0
  let by = 0
  let bt = 0
  let x0 = 0
  let y0 = 0

  function ok(w: Range[]): boolean {
    return quiet(calmPrankMs) && !isReaderBusy() && w.every((r) => r.startContainer.isConnected && seen(r.getBoundingClientRect()))
  }

  // 讓嘴碰到 q 時，身體中心該在哪
  function atPos(q: Point): Point {
    return [q[0] - dir * size() * 0.453, q[1]]
  }

  function bubble(n = 1, big = 1): void {
    const inkEl = ensureInkEl()
    for (let i = 0; i < n; i++) {
      const c = document.createElementNS(NS, "circle")
      const mo = mouth()
      const R = rnd(1.6, 4) * big
      const w = rnd(0, 6)
      const up = rnd(28, 62)
      const dx = rnd(-5, 9) * dir
      const T = rnd(900, 1600)
      const D = i * 110
      c.setAttribute("fill", "none")
      c.setAttribute("stroke", "currentColor")
      c.setAttribute("stroke-width", "1.3")
      c.setAttribute("opacity", "0")
      inkEl.append(c)
      anim(
        T + D,
        (p) => {
          const e = (p * (T + D) - D) / T
          if (e < 0) return
          c.setAttribute("cx", String(mo[0] + dx + Math.sin(w + e * 7) * 3))
          c.setAttribute("cy", String(mo[1] - up * e))
          c.setAttribute("r", String(R * (0.5 + 0.5 * Math.min(1, e * 3))))
          c.setAttribute("opacity", String(e > 0.9 ? (1 - e) * 8 : 0.8))
        },
        true,
      ).then(() => c.remove())
    }
  }

  function stand(m: Point): Point {
    const s = size()
    const r = room()
    const d = m[0] - s * 1.3 < r.l ? 1 : m[0] + s * 1.3 > r.r ? -1 : pick([-1, 1])
    return [m[0] + d * s * 1.15, m[1]]
  }

  async function aimAt(at: () => Point): Promise<void> {
    pet.vx *= 0.2
    pet.vy *= 0.2
    dir = at()[0] > pet.x ? 1 : -1
    await anim(700, () => Math.abs(f - dir) < 0.06 && Math.hypot(pet.vx, pet.vy) < 14)
    pet.vx = 0
    pet.vy = 0
  }

  // 游到一半忘記要幹嘛
  async function forget(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const s = size()
    const t = stand(m)
    await swimTo(t[0], t[1])
    if (!ok(w)) return
    await aimAt(() => mid(w[1]))
    await wait(500)
    const inkEl = ensureInkEl()
    const mo: Point = [pet.x, pet.y - s * 0.52]
    for (let i = 0; i < 3; i++) {
      const c = document.createElementNS(NS, "circle")
      c.setAttribute("cx", String(mo[0] + (i - 1) * 7))
      c.setAttribute("cy", String(mo[1]))
      c.setAttribute("r", "1.8")
      c.setAttribute("opacity", "0")
      inkEl.append(c)
      const idx = i
      anim(
        1700,
        (p) => {
          c.setAttribute("opacity", String(p * 1700 < idx * 300 ? 0 : p > 0.85 ? (1 - p) * 6 : 0.85))
        },
        true,
      ).then(() => c.remove())
    }
    await wait(1800)
    dir *= -1
    await wait(350)
    await swim()
  }

  // 吃法一：沿著那一行游過去，一口一個
  async function chomp(w: Range[]): Promise<void> {
    const s = size()
    const a = mid(w[0])
    const b = mid(w[2])
    const r = room()
    const cw = w[0].getBoundingClientRect().width
    const D = a[0] - s * 1.1 < r.l ? -1 : b[0] + s * 1.1 > r.r ? 1 : pick([-1, 1])
    const row = D > 0 ? [...w] : [...w].reverse()
    const st = (): Point => {
      const q = mid(row[0])
      return [q[0] - D * (s * 0.453 + cw * 1.1), q[1]]
    }
    const s0 = st()
    await swimTo(s0[0], s0[1])
    if (!ok(w)) return
    dir = D
    pet.vx = 0
    pet.vy = 0
    const sx = pet.x
    const sy = pet.y
    await anim(380, (p) => {
      const q = st()
      const e = ease(p)
      pet.x = lerp(sx, q[0], e)
      pet.y = lerp(sy, q[1], e)
    })
    for (const q of row) {
      if (!ok(w)) break
      const qx = pet.x
      const qy = pet.y
      let done = false
      await anim(330, (p) => {
        const c = atPos(mid(q))
        pet.x = lerp(qx, c[0] + D * cw * 0.35, p)
        pet.y = lerp(qy, c[1], p)
        pet.stretch = 0.55
        o = p < 0.65 ? Math.sin((p / 0.65) * (Math.PI / 2)) : Math.max(0, 1 - (p - 0.65) / 0.18)
        if (p > 0.7 && !done) {
          done = true
          if (eaten) eaten.add(q)
          belly.push({ r: q })
        }
      })
      o = 0
      await anim(90, (p) => {
        pet.gulp = 0.7 * Math.sin(p * Math.PI)
      })
      pet.gulp = 0
    }
    pet.vx = D * 70
  }

  // 吃法二：張大嘴，把三個字吸進來
  async function suck(w: Range[]): Promise<void> {
    const s = size()
    const m = mid(w[1])
    const r = room()
    const D = m[0] - s * 1.7 < r.l ? -1 : m[0] + s * 1.7 > r.r ? 1 : pick([-1, 1])
    await swimTo(m[0] - D * s * 1.5, m[1] + rnd(-0.3, 0.3) * s)
    if (!ok(w)) return
    await aimAt(() => mid(w[1]))
    await anim(300, (p) => {
      o = ease(p) * 1.15
      pet.gulp = -0.35 * ease(p)
    })
    if (!ok(w)) {
      o = 0
      pet.gulp = 0
      return
    }
    const row = D > 0 ? [...w] : [...w].reverse()
    const bits = row.map((q) => {
      const e = bit(q)
      put(e, mid(q))
      if (eaten) eaten.add(q)
      belly.push({ r: q })
      loose.push(e)
      return e
    })
    await anim(1000, (p) => {
      bits.forEach((e, i) => {
        const k = clamp((p * 1000 - i * 170) / 560, 0, 1)
        const q = mid(row[i])
        const mo = mouth()
        const u = k * k
        put(
          e,
          [lerp(q[0], mo[0], u) + (k ? 0 : rnd(-0.8, 0.8)), lerp(q[1], mo[1], u) + Math.sin(k * 9 + i) * 5 * k * (1 - k) * 4],
          1 - 0.8 * u,
          -D * 50 * u,
        )
        e.style.opacity = k === 1 ? "0" : "1"
      })
    })
    for (const e of loose.splice(0)) e.remove()
    await anim(160, (p) => {
      o = 1.15 * (1 - p)
      pet.gulp = -0.35 * (1 - p)
    })
    o = 0
    await anim(330, (p) => {
      pet.gulp = Math.sin(p * Math.PI) * 1.2
    })
    pet.gulp = 0
    bubble(2)
  }

  return {
    name: "魚",
    C: CENTER,
    reachMs: 450,
    get mouth(): Point {
      return [545 + 453 * f, 483]
    },

    // dir 面向哪邊（1 右、-1 左），f 是轉身途中的值
    tick(dt: number): void {
      if (Math.abs(pet.vx) > 14) dir = Math.sign(pet.vx)
      f = lerp(f, dir, 1 - Math.exp(-9 * dt))
    },

    pitch(v: number): number {
      return v > 22 ? clamp(Math.atan2(pet.vy, Math.abs(pet.vx)), -0.6, 0.6) * dir : 0
    },

    path(_t: number, st: number): string {
      const m = 0.16 + 0.84 * st
      const p = pet.ph * 2.1
      const F = Math.abs(f) < 0.08 ? 0.08 * (Math.sign(f) || 1) : f
      const X = (x: number, y: number): Point => {
        const k = clamp((900 - x) / 800, 0, 1)
        return [545 + (x - 545) * F, y + m * k * k * 62 * Math.sin(p - k * 2.4) + curl * Math.pow((x - 545) / 450, 2) * 150]
      }
      const l = (...q: Point[]) => L(...q.map((v) => X(v[0], v[1])))
      const row = (a: number, b: number, y: number): Point[] => {
        const q: Point[] = []
        for (let i = 0; i <= 8; i++) q.push([lerp(a, b, i / 8), y])
        return q
      }
      const g = pet.gulp * 26
      const fin = st * 62 + 14 * Math.sin(p * 0.6)
      return (
        l(...row(249, 998, 315 - g), [998, 430 - o * 30], [998 - 150 * o, 483], [998, 536 + o * 30], ...row(998, 249, 671 + g)) +
        "Z" +
        l([786, 315 - g], [786 - 26 * Math.abs(Math.sin(p * 0.35)) * (0.3 + st), 483], [786, 671 + g]) +
        l(...row(102 - 46 * st, 768, 483)) +
        l([578, 315 - g], [578 - fin * 0.45, 228], [578 - fin, 147]) +
        l([573, 671 + g], [573 - fin * 0.45, 760], [573 - fin, 846])
      )
    },

    // 甩一下尾巴、滑一段
    async swimTo(x: number, y: number): Promise<void> {
      let cd = 0
      await anim(8000, (_p, dt) => {
        const dx = x - pet.x
        const dy = y - pet.y
        const d = Math.hypot(dx, dy)
        if (d < 14) {
          pet.vx *= 0.3
          pet.vy *= 0.3
          return true
        }
        if ((cd -= dt) <= 0) {
          cd = rnd(0.55, 0.85)
          const v = clamp(d * 1.8, 55, 400) * pet.dash
          bx = (dx / d) * v
          by = (dy / d) * v
          bt = 0.22
        }
        if ((bt -= dt) > 0) {
          const k = 1 - Math.exp(-14 * dt)
          pet.vx = lerp(pet.vx, bx, k)
          pet.vy = lerp(pet.vy, by, k)
        }
      })
    },

    idle(): void {
      bubble(pick([1, 2, 3]))
    },

    stand,
    aimAt,

    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      const x = (x0 = pet.x)
      const y = (y0 = pet.y)
      const go = (a: number, b: number, ms: number) =>
        anim(ms, (p) => {
          const q = atPos(at())
          const e = lerp(a, b, ease(p))
          pet.x = lerp(x, q[0], e)
          pet.y = lerp(y, q[1], e)
          pet.stretch = 0.6
        })
      await go(0, -0.12, 220)
      for (let k = 0; k < n; k++) {
        await go(k ? 0.75 : -0.12, 1, k ? 120 : 230)
        flash()
        bubble(1)
        await anim(130, (p) => {
          o = Math.sin(p * Math.PI) * 0.8
        })
        o = 0
        if (k < n - 1) await go(1, 0.75, 120)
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
    },

    eat(w: Range[]): Promise<void> {
      o = 0
      const k = Math.random()
      return k < 0.16 ? forget(w) : k < 0.6 ? chomp(w) : suck(w)
    },

    // 被點到：嚇得彈起來、啪啪跳兩下，把字吐回來再衝走
    async startle(): Promise<void> {
      o = 0
      pet.vx = 0
      pet.vy = 0
      const y = pet.y
      const H = [34, 18]
      bubble(9, 1.1)
      spit()
      for (let i = 0; i < 2; i++) {
        const h = H[i]
        const sgn = i ? -0.8 : 1
        await anim(i ? 260 : 360, (p) => {
          pet.y = y - h * 4 * p * (1 - p)
          curl = sgn * Math.sin(p * Math.PI) * (Math.sin(p * 22) > 0 ? 1 : -0.6)
        })
      }
      curl = 0
      pet.y = y
      pet.dash = 1.7
      const r = room()
      try {
        await swimTo(pet.x < window.innerWidth / 2 ? r.r : r.l, rnd(r.t, r.b))
      } finally {
        pet.dash = 1
      }
    },

    reset(): void {
      o = 0
      curl = 0
    },
  }
}
