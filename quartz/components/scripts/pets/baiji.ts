import type { PetContext, PetSpecies, Point } from "./types"

const CENTER: Point = [545, 480]
const MOUTH: Point = [545, 340]
const NS = "http://www.w3.org/2000/svg"

export function createBaiji(ctx: PetContext): PetSpecies {
  const {
    pet,
    size,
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
    mid,
    bit,
    put,
    setHeld,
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

  let trips = 0
  let rollAt = 3

  function tip(): Point {
    return xf(542, 40) // 長吻的尖端
  }

  function ok(w: Range[]): boolean {
    return quiet(calmPrankMs) && !isReaderBusy() && w.every((r) => r.startContainer.isConnected && seen(r.getBoundingClientRect()))
  }

  // 聲波：從吻尖往目標送出弧線，抵達時 resolve
  async function sonar(at: () => Point, n: number, spread = 0.55): Promise<void> {
    const inkEl = ensureInkEl()
    const o = tip()
    const q = at()
    const D = Math.hypot(q[0] - o[0], q[1] - o[1])
    const a = Math.atan2(q[1] - o[1], q[0] - o[0])
    for (let i = 0; i < n; i++) {
      const c = document.createElementNS(NS, "path")
      c.setAttribute("stroke", "currentColor")
      c.setAttribute("stroke-width", "1.6")
      inkEl.append(c)
      const delay = i * 96
      const total = 480 + delay
      anim(
        total,
        (p) => {
          const e = (p * total - delay) / 480
          if (e < 0) {
            c.setAttribute("opacity", "0")
            return
          }
          const R = 4 + D * e
          const b = (k: number) => P([o[0] + Math.cos(a + k) * R, o[1] + Math.sin(a + k) * R])
          c.setAttribute("d", `M${b(-spread)}A${R} ${R} 0 0 1 ${b(spread)}`)
          c.setAttribute("opacity", String(0.85 * (1 - e * 0.6)))
        },
        true,
      ).then(() => c.remove())
    }
    await wait(480)
  }

  async function aimAt(at: () => Point): Promise<void> {
    pet.face = () => {
      const q = at()
      return Math.atan2(q[0] - pet.x, pet.y - q[1])
    }
    await anim(1200, () => Math.abs(Math.sin((pet.face!() - pet.a) / 2)) < 0.03 && Math.hypot(pet.vx, pet.vy) < 25)
  }

  // 吃法一：把字頂到空中，翻一圈掉下來再接住
  async function toss(w: Range[]): Promise<void> {
    const s = size()
    const reachY = s * 0.44
    const m = mid(w[0])
    await swimTo(m[0], m[1] + s * 0.8)
    if (!ok(w)) return
    pet.vx = 0
    pet.vy = 0
    pet.face = () => 0
    for (const r of w) {
      if (!ok(w)) break
      const h = r.getBoundingClientRect().height * 0.35
      const x = pet.x
      const y = pet.y
      const base = (): Point => {
        const q = mid(r)
        return [q[0], q[1] + h + reachY + 8]
      }
      await anim(r === w[0] ? 380 : 200, (p) => {
        const e = ease(p)
        const b = base()
        pet.x = lerp(x, b[0], e)
        pet.y = lerp(y, b[1], e)
      })
      await anim(110, (p) => {
        const b = base()
        pet.x = b[0]
        pet.y = b[1] - 13 * p
      }) // 頂
      const e = bit(r)
      setHeld(e)
      const up = rnd(52, 74)
      const d = pick([-1, 1])
      if (eaten) eaten.add(r)
      belly.push({ r })
      await anim(680, (p) => {
        const q = mid(r)
        const b = base()
        put(e, [q[0], q[1] - 6 - Math.sin(p * Math.PI) * up], 1, d * 360 * p)
        pet.x = b[0]
        pet.y = b[1] - 13 * (1 - ease(Math.min(1, p * 2.5)))
      })
      await anim(130, (p) => {
        const q = mid(r)
        const b = base()
        const t = tip()
        pet.x = b[0]
        pet.y = b[1] - 15 * p
        put(e, [lerp(q[0], t[0], p), lerp(q[1] - 6, t[1], p)], 1 - 0.75 * p)
      }) // 接住
      e.remove()
      setHeld(null)
      await anim(240, (p) => {
        const b = base()
        pet.gulp = Math.sin(p * Math.PI)
        pet.x = b[0]
        pet.y = b[1] - 15 * (1 - p)
      })
      pet.gulp = 0
    }
    pet.face = null
  }

  // 吃法二：聲波把字震鬆，再衝過去一口吞掉
  async function shake(w: Range[]): Promise<void> {
    const s = size()
    const m = mid(w[1])
    const below = m[1] + s * 1.35 < room().b
    await swimTo(m[0] + rnd(-0.9, 0.9) * s, m[1] + (below ? 1.35 : -1.35) * s)
    const at = () => mid(w[1])
    if (!ok(w)) return
    await aimAt(at)
    await sonar(at, 4, 0.7)
    if (!ok(w)) {
      pet.face = null
      return
    }
    const b = w.map((r) => {
      const e = bit(r)
      if (eaten) eaten.add(r)
      belly.push({ r })
      loose.push(e)
      return e
    })
    sonar(at, 3, 0.7).catch(() => {})
    await anim(800, (p) => {
      b.forEach((e, i) => {
        const q = mid(w[i])
        const A = 0.6 + 2.6 * p
        put(e, [q[0] + rnd(-A, A), q[1] + rnd(-A, A) + p * 3], 1, rnd(-9, 9) * p)
      })
    })
    const x = pet.x
    const y = pet.y
    const a = pet.a
    pet.face = () => a
    pet.vx = 0
    pet.vy = 0
    await anim(430, (p) => {
      const q = at()
      const e = ease(p)
      const t = tip()
      pet.stretch = 1
      pet.x = lerp(x, q[0] - Math.sin(a) * s * 0.1, e)
      pet.y = lerp(y, q[1] + Math.cos(a) * s * 0.1, e)
      const k = clamp((p - 0.25) / 0.5, 0, 1)
      b.forEach((el, i) => {
        const o = mid(w[i])
        put(el, [lerp(o[0], t[0], k * k), lerp(o[1] + 3, t[1], k * k)], 1 - 0.85 * k)
      })
    })
    for (const e of loose.splice(0)) e.remove()
    await anim(320, (p) => {
      pet.gulp = Math.sin(p * Math.PI)
    })
    pet.gulp = 0
    pet.face = null
  }

  function ripple(x: number, y: number): void {
    const inkEl = ensureInkEl()
    const s = size()
    for (let i = 0; i < 3; i++) {
      const c = document.createElementNS(NS, "ellipse")
      c.setAttribute("fill", "none")
      c.setAttribute("stroke", "currentColor")
      c.setAttribute("cx", String(x))
      c.setAttribute("cy", String(y))
      inkEl.append(c)
      const delay = i * 180
      const total = 1000 + delay
      anim(
        total,
        (p) => {
          const e = clamp((p * total - delay) / 1000, 0, 1)
          c.setAttribute("rx", String(s * (0.12 + 0.62 * e)))
          c.setAttribute("ry", String(s * (0.07 + 0.34 * e)))
          c.setAttribute("stroke-width", String(1.6 * (1 - e) + 0.3))
          c.setAttribute("opacity", String(e ? 0.8 * (1 - e) : 0))
        },
        true,
      ).then(() => c.remove())
    }
  }

  function puff(k = 1): void {
    const inkEl = ensureInkEl()
    const s = size()
    const o = mouth()
    for (let i = -3; i <= 3; i++) {
      const c = document.createElementNS(NS, "path")
      c.setAttribute("stroke", "currentColor")
      c.setAttribute("stroke-width", "1.5")
      inkEl.append(c)
      const j = rnd(-2, 2)
      anim(
        rnd(700, 950),
        (p) => {
          const e = 1 - Math.pow(1 - p, 2)
          c.setAttribute("d", `M${o[0] + (i * 5 + j) * e * k} ${o[1] - s * (0.2 + 0.55 * e) * k + i * i * 1.6 * e * k}l${i * 0.7} ${-6 * k}`)
          c.setAttribute("opacity", String(0.8 * (1 - p)))
        },
        true,
      ).then(() => c.remove())
    }
  }

  return {
    name: "鱀",
    C: CENTER,
    mouth: MOUTH,
    reachMs: 450,

    path(_t: number, st: number): string {
      const m = 0.22 + 0.78 * st
      const p = pet.ph * 2
      const g = pet.gulp * 26
      // 尾鰭上下拍：從正上方看是忽長忽短
      const X = (x: number, y: number): Point => {
        const k = Math.max(0, (y - 600) / 350)
        return [545 + (x - 545) * pet.w, y - (y - 480) * 0.04 * m * (1 + Math.sin(p)) - m * k * k * 60 * Math.sin(p)]
      }
      const l = (...q: Point[]) => L(...q.map((v) => X(v[0], v[1])))
      const f = 75 * m * (1 + 0.5 * Math.sin(p - 1))
      const k = 105 * (1 + 0.25 * m * Math.sin(p - 0.8))
      return (
        l([542, 52], [542, 256]) +
        l([366 - g, 256], [722 + g, 256], [722 + g, 792], [366 - g, 792]) +
        "Z" +
        l([366 - g, 436], [722 + g, 436]) +
        l([366 - g, 436], [262, 436 + f]) +
        l([722 + g, 436], [838, 436 + f]) +
        l([551, 436], [551, 950]) +
        l([551 - k, 950 + 20 * m], [551, 950], [551 + k, 950 + 20 * m])
      )
    },

    async swimTo(x: number, y: number): Promise<void> {
      if (Math.hypot(x - pet.x, y - pet.y) > 260 && ++trips >= rollAt) {
        trips = 0
        rollAt = pick([3, 4])
        wait(350)
          .then(() =>
            anim(850, (p) => {
              const c = Math.cos(p * 2 * Math.PI)
              pet.w = (c < 0 ? -1 : 1) * Math.max(0.07, Math.abs(c))
              if (p === 1) pet.w = 1
            }),
          )
          .catch(() => {
            pet.w = 1
          })
      }
      pet.h = Math.hypot(pet.vx, pet.vy) > 25 ? Math.atan2(pet.vx, -pet.vy) : pet.a
      await anim(8000, (_p, dt) => {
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
        const q = (3 + 320 / d) * dt
        pet.h += clamp(da, -q, q)
        const v = clamp(d * 2, 70, 380) * (1 - 0.5 * Math.min(1, Math.abs(da) / 1.6))
        const u = lerp(Math.hypot(pet.vx, pet.vy), v, 1 - Math.exp(-5 * dt))
        pet.vx = Math.sin(pet.h) * u
        pet.vy = -Math.cos(pet.h) * u
      })
    },

    aimAt,

    // 按按鈕：不碰，隔空用聲波
    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      for (let k = 0; k < n; k++) {
        await sonar(at, 3)
        flash()
        await wait(n > 1 ? 160 : 120)
      }
    },

    async unhit(): Promise<void> {
      await wait(200)
      pet.face = null
    },

    eat(w: Range[]): Promise<void> {
      const m = mid(w[1])
      return Math.random() < 0.5 && m[1] + size() * 0.75 < room().b ? toss(w) : shake(w)
    },

    idle(): void {
      puff(0.55) // 閒著時偶爾換氣
    },

    // 被點到：潛下去，從別處浮出來噴氣，把字一起噴回來
    async startle(): Promise<void> {
      pet.vx = 0
      pet.vy = 0
      const s = size()
      const rm = room()
      ripple(pet.x, pet.y)
      await anim(420, (p) => {
        pet.z = 1 - 0.75 * ease(p)
      })
      await wait(550)
      const x = pet.x
      let nx = x
      let n = 0
      do {
        nx = rnd(rm.l, rm.r)
      } while (Math.abs(nx - x) < window.innerWidth * 0.3 && n++ < 20)
      pet.x = nx
      pet.y = rnd(rm.t + s * 0.5, Math.max(rm.t + s * 0.5, rm.b))
      pet.a = 0
      ripple(pet.x, pet.y)
      await anim(430, (p) => {
        pet.z = 0.25 + 0.75 * ease(p)
      })
      pet.z = 1
      puff(1)
      spit()
      await wait(900)
    },
  }
}
