import type { PetContext, PetSpecies, Point } from "./types"

// [x, 上端, 下端, 是不是觸腕]：外側兩條是觸腕，全長為原字的三倍
const ARMS: [number, number, number, number][] = [
  [279, 780, 1308, 1],
  [435, 775, 960, 0],
  [602, 772, 962, 0],
  [798, 768, 1386, 1],
]
const BAR = 865
const CENTER: Point = [545, 500]
const MOUTH: Point = [518, 960] // 嘴在腕足根部中間、橫線下方

export function createSquid(ctx: PetContext): PetSpecies {
  const {
    pet,
    size,
    xf,
    mouth,
    P,
    L,
    anim,
    rnd,
    lerp,
    ease,
    clamp,
    swimTo,
    reach,
    back,
    turn,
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
    calmPrankMs,
    ensureInkEl,
  } = ctx

  return {
    name: "墨",
    C: CENTER,
    mouth: MOUTH,
    reachMs: 450,

    path(t: number, st: number): string {
      const h = pet.sq * 46 - pet.gulp * 20
      const wob = 1
      let d =
        L([547, 27 + h], [272, 324 + h], [810, 324 + h]) +
        "Z" +
        L([268, 422], [823, 422], [823, 686], [268, 686]) +
        "Z" +
        L([268, 422], [823, 686]) +
        L([823, 422], [268, 686])
      const by = (x: number) => BAR + wob * Math.sin(x / 130 - t * 4) * (9 + st * 20)
      const bar: Point[] = []
      for (let x = 162; x <= 938; x += 48.5) bar.push([x, by(x)])
      d += L(...bar)

      ARMS.forEach(([x, top, bot, long], i) => {
        const y0 = by(x)
        const len = (bot - BAR) * (1 + st * (long ? 0.25 : 1.7))
        const N = long ? 14 : 6
        const pts: Point[] = [[x, top + y0 - BAR]]
        for (let k = 0; k <= N; k++) {
          pts.push([
            x +
              wob *
                Math.sin(t * (long ? 2.2 + st * 3 : 3 + st * 3) - k * (long ? 0.38 : 0.6) + i * 0.9) *
                k *
                (long ? 3 + st * 3 : 2 + st * 7),
            y0 + (len * k) / N,
          ])
        }
        if (pet.arms.includes(i) && pet.ext > 0 && pet.aim) {
          const s = xf(x, y0)
          const r = xf(...pts[pts.length - 1])
          const q = pet.aim(i)
          const e = pet.ext
          const T: Point = [lerp(r[0], q[0], e), lerp(r[1], q[1], e)]
          const D = Math.hypot(T[0] - s[0], T[1] - s[1])
          const w =
            Math.sin(t * 7) * D * 0.12 * (1 - e * 0.6) * (pet.arms.length > 1 ? 0.3 : 1) +
            (pet.arms.length > 1 ? (i === 1 ? 1 : -1) * D * 0.2 : 0)
          const nx = -(T[1] - s[1]) / (D || 1)
          const ny = (T[0] - s[0]) / (D || 1)
          const dn: Point = [-Math.sin(pet.a), Math.cos(pet.a)]
          d +=
            L(pts[0], [x, y0]) +
            "M" +
            P(s) +
            "C" +
            P([s[0] + dn[0] * D * 0.4, s[1] + dn[1] * D * 0.4]) +
            "," +
            P([lerp(s[0], T[0], 0.7) + nx * w, lerp(s[1], T[1], 0.7) + ny * w]) +
            "," +
            P(T)
        } else {
          d += L(...pts)
        }
      })
      return d
    },

    async swimTo(x: number, y: number): Promise<void> {
      let cd = 0
      await anim(7000, (_p, dt) => {
        const dx = x - pet.x
        const dy = y - pet.y
        const d = Math.hypot(dx, dy)
        if (d < 16) return true
        if ((cd -= dt) <= 0) {
          cd = 0.72
          const v = clamp(d * 1.75, 60, 520)
          pet.vx = (dx / d) * v
          pet.vy = (dy / d) * v
          pet.sq = clamp(d / 120, 0.25, 1)
        }
      })
    },

    async eat(w: Range[]): Promise<void> {
      const m = mid(w[1])
      const s = size()
      const up = m[1] - s * 1.05 > room().t
      await swimTo(
        m[0] + (m[0] > window.innerWidth / 2 ? -1 : 1) * s * (up ? 0.35 : 1.05),
        up ? m[1] - s * 1.05 : m[1],
      )
      for (const r of w) {
        if (!quiet(calmPrankMs) || isReaderBusy() || !seen(r.getBoundingClientRect())) break
        const half = r.getBoundingClientRect().width * 0.6
        const side = (i: number) => (i === 1 ? -1 : 1) // 中間兩手左右夾住同一個字
        const grip = (q: Point, i: number, h: number): Point => [
          q[0] + side(i) * h * Math.cos(pet.a),
          q[1] + side(i) * h * Math.sin(pet.a),
        ]
        await turn(() => mid(r))
        await reach([1, 2], (i) => grip(mid(r), i, half), 460)
        const fixedA = pet.a
        pet.face = () => fixedA
        const el = bit(r)
        setHeld(el)
        if (eaten) eaten.add(r)
        belly.push({ r })
        await anim(480, (p) => {
          const e = ease(p)
          const q = mid(r)
          const mo = mouth()
          pet.ext = 1
          const at: Point = [lerp(q[0], mo[0], e), lerp(q[1], mo[1], e)]
          pet.aim = (i) => grip(at, i, half * (1 - e * 0.75))
          put(el, at, 1 - e * 0.75)
        })
        el.remove()
        setHeld(null)
        await anim(280, (p) => {
          pet.gulp = Math.sin(p * Math.PI)
          pet.ext = 1 - ease(p)
        })
        pet.gulp = 0
        pet.arms = []
      }
      pet.face = null
    },

    aimAt: turn,

    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      await reach([at()[0] < pet.x ? 0 : 3], at)
      for (let k = 0; k < n; k++) {
        flash()
        await anim(200, (p) => {
          pet.ext = 1 - 0.14 * Math.sin(p * Math.PI)
        })
      }
      const tip = at()
      pet.aim = () => tip
      pet.face = null
    },

    async unhit(): Promise<void> {
      await back(380)
      pet.arms = []
    },

    async startle(): Promise<void> {
      const inkEl = ensureInkEl()
      const m = mouth()
      const s = size()
      for (let i = 0; i < 9; i++) {
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle")
        const a = rnd(0, 6.3)
        const d = rnd(0.1, 0.6) * s
        const R = rnd(0.08, 0.24) * s
        inkEl.append(c)
        anim(
          rnd(1100, 1900),
          (p) => {
            const k = 1 - Math.pow(1 - p, 3)
            c.setAttribute("cx", String(m[0] + Math.cos(a) * d * k))
            c.setAttribute("cy", String(m[1] + Math.sin(a) * d * k))
            c.setAttribute("r", String(R * (0.3 + k)))
            c.setAttribute("opacity", String(0.6 * (1 - p)))
          },
          true,
        ).then(() => c.remove())
      }
      spit()
      const r = room()
      await swimTo(pet.x < window.innerWidth / 2 ? r.r : r.l, rnd(r.t, r.b))
    },
  }
}
