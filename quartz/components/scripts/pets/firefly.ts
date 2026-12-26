import type { BellyItem, PetContext, PetSpecies, Point } from "./types"
import { createOkCheck, findAround, swapChar } from "./shared"
import { createBugBase } from "./cicada"

export function createFirefly(ctx: PetContext): PetSpecies {
  const {
    pet,
    size,
    getShrink,
    xf,
    mouth,
    L,
    anim,
    wait,
    rnd,
    lerp,
    pick,
    ease,
    clamp,
    turn,
    mid,
    bit,
    put,
    eaten,
    belly,
    loose,
    quiet,
    isReaderBusy,
    room,
    calmPrankMs,
    dotMax,
    isOn,
    ensureBitsRoot,
    ensureAuraEl,
    ensureLampEl,
  } = ctx

  const foot = (): number => size() * 0.42
  const bug = createBugBase(ctx, foot, { v: 72, wig: 3400, amp: 1.5, jit: 0.28 })
  const ok = createOkCheck(ctx)

  let lv = 0
  let force: number | null = null
  let dim = 1
  let x0 = 0
  let y0 = 0

  function rotPt(x: number, y: number, ox: number, oy: number, A: number): Point {
    return [ox + (x - ox) * Math.cos(A) - (y - oy) * Math.sin(A), oy + (x - ox) * Math.sin(A) + (y - oy) * Math.cos(A)]
  }

  // 閃信號：短短閃幾下
  async function signal(n = 3): Promise<void> {
    for (let i = 0; i < n; i++) {
      force = 1.25
      await wait(130)
      force = 0.05
      await wait(170)
    }
    force = null
  }

  // 吃法一：把附近幾個字變成小螢火蟲，留在原地飄
  async function hatch(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const s = size()
    const r = room()
    await bug.flyTo(clamp(m[0] + rnd(-0.4, 0.4) * s, r.l, r.r), clamp(m[1] - s * 0.75, r.t, r.b))
    if (!ok(w)) return
    await wait(250)
    await anim(500, (p) => {
      force = 0.3 + 1.2 * p
    })
    const mo = mouth()
    const list = findAround(ctx, mo[0], mo[1], s * 1.5)
    const chosen: Range[] = []
    while (list.length && chosen.length < 5) {
      chosen.push(list.splice((Math.random() * Math.min(list.length, 9)) | 0, 1)[0].r)
    }
    const bitsRoot = ensureBitsRoot()
    for (const target of chosen) {
      if (!quiet(calmPrankMs) || isReaderBusy() || !target.startContainer.isConnected) break
      const e = bit(target)
      loose.push(e)
      e.classList.add("lit")
      eaten?.add(target)
      const b: BellyItem = { r: target }
      belly.push(b)
      const old = belly.filter((q) => q.drift)
      if (old.length >= dotMax) {
        const idx = belly.indexOf(old[0])
        if (idx !== -1) belly.splice(idx, 1)
        old[0].el?.remove()
        eaten?.delete(old[0].r)
      }
      await anim(300, (p) => {
        const q = mid(target)
        put(e, [q[0], q[1] - 9 * ease(p)], 1 - 0.8 * p * p)
        force = 1.5 - 0.4 * p
      })
      e.remove()
      const li = loose.indexOf(e)
      if (li !== -1) loose.splice(li, 1)
      const d = document.createElement("span")
      d.className = "bit dot"
      d.setAttribute("aria-hidden", "true")
      d.style.animationDelay = -rnd(0, 2.8) + "s"
      bitsRoot.append(d)
      b.el = d
      b.drift = [rnd(7, 17), rnd(0.7, 1.3), rnd(0, 6)]
      b.pop = 0
      anim(
        300,
        (p) => {
          b.pop = p
        },
        true,
      )
    }
    force = null
    await wait(500)
  }

  // 吃法二：沿著一行慢慢飛，經過的字一個個亮起來
  async function light(w: Range[]): Promise<void> {
    const m = mid(w[1])
    const s = size()
    const R = s * 2.2
    const row = findAround(ctx, m[0], m[1], R)
      .map((c) => ({ ...c, q: mid(c.r) }))
      .filter((c) => Math.abs(c.q[1] - m[1]) < 7)
      .sort((a, b) => a.q[0] - b.q[0])
    if (!row.length) {
      await hatch(w)
      return
    }
    const D = pick([-1, 1])
    if (D < 0) row.reverse()
    const r = room()
    const y = () => mid(w[1])[1] - s * 0.62
    const rx0 = row[0].q[0] - D * 14
    const rx1 = row[row.length - 1].q[0] + D * 14
    await bug.flyTo(clamp(rx0, r.l, r.r), Math.max(r.t, y()))
    if (!ok(w)) return
    bug.perch.setFlying(true)
    bug.perch.clearPerch()
    const y0 = pet.y
    await anim(120, (p) => {
      bug.setWo(p)
    })
    let stop = false
    pet.face = () => D * 0.35
    await anim((Math.abs(rx1 - rx0) / 62) * 1000, (p) => {
      if (!quiet(calmPrankMs) || isReaderBusy() || stop) {
        stop = true
        return true
      }
      force = 1.05 + 0.25 * Math.sin(p * 20)
      pet.vx = 0
      pet.vy = 0
      pet.x = lerp(rx0, rx1, p)
      pet.y = y0 + Math.sin(p * 9) * 4
      while (row.length && (pet.x - mid(row[0].r)[0]) * D > 0) {
        const c = row.shift()!
        if (!c.r.startContainer.isConnected) continue
        const b = swapChar(ctx, c.r, c.r.toString())
        b.el?.classList.add("lit")
      }
    })
    pet.face = null
    force = null
    bug.land()
    await anim(180, (p) => {
      bug.setWo(1 - p)
    })
    bug.setWo(0)
  }

  return {
    name: "螢",
    C: [565, 560],
    mouth: [565, 875],
    reachMs: 300,
    still: true,
    get dim() {
      return dim
    },

    path(t: number): string {
      const k = bug.getWalk()
      const wo = bug.getWo()
      const a = wo ? wo * (0.7 + 0.5 * Math.abs(Math.sin(t * 40))) : 0
      const sw = (i: number) => 16 * Math.sin(t * 1.7 + i * 1.9) + k * 24 * Math.sin(t * 13 + i * 2)
      const W = (wx0: number, wx1: number, d: number) =>
        L(
          ...[
            [wx0, 534],
            [wx1, 534],
            [wx1, 803],
            [wx0, 803],
            [wx0, 534],
          ].map(([x, y]) => rotPt(x, y, (wx0 + wx1) / 2, 534, d * a)),
        )
      return (
        L([403, 294], [727, 294], [727, 534], [403, 534], [403, 294]) +
        L([403, 294], [727, 534]) +
        L([727, 294], [403, 534]) +
        L([565, 534], [565, 803]) +
        W(403, 565, 1) +
        W(565, 727, -1) +
        L([403, 803], [727, 803], [727, 947], [403, 947], [403, 803]) +
        L([522, 294], [223, 82 + sw(0) * 0.4], [81, 252 + sw(0)]) +
        L([334, 160 + sw(1) * 0.3], [191, 336 + sw(1)]) +
        L([606, 294], [853, 95 + sw(2) * 0.4], [1019, 253 + sw(2)]) +
        L([756, 174 + sw(3) * 0.3], [907, 336 + sw(3)])
      )
    },

    // 燈：慢慢亮、慢慢暗；force 可以指定亮度
    tick(dt: number): void {
      bug.perch.tick()
      const target = force ?? Math.pow(Math.max(0, Math.sin(pet.t * 1.75)), 1.4) * 0.85 + 0.12
      lv = lerp(lv, target, 1 - Math.exp(-(force != null ? 16 : 7) * dt))
    },

    lamp(): void {
      const auraEl = ensureAuraEl()
      const lampEl = ensureLampEl()
      const o = xf(565, 875)
      const l = Math.max(0, lv)
      const k = getShrink()
      auraEl.setAttribute("cx", String(o[0]))
      auraEl.setAttribute("cy", String(o[1]))
      auraEl.setAttribute("r", String(size() * (0.35 + 0.75 * Math.min(1.6, l)) * k))
      auraEl.setAttribute("opacity", String(Math.min(1, l)))
      lampEl.setAttribute("d", L([403, 803], [727, 803], [727, 947], [403, 947]) + "Z")
      lampEl.setAttribute("opacity", String(Math.min(1, 0.1 + l) * Math.max(0.35, dim)))
    },

    swimTo: (x, y) => bug.flyTo(x, y),

    async roam(): Promise<void> {
      if (Math.random() < 0.35 && bug.perch.getPerch()) {
        await bug.crawl()
      } else {
        const r = room()
        const d = rnd(110, 300)
        const a = rnd(0, 6.28)
        await bug.flyTo(clamp(pet.x + Math.cos(a) * d, r.l, r.r), clamp(pet.y + Math.sin(a) * d, r.t, r.b))
      }
      await wait(rnd(400, 1200))
    },

    idle(): void {
      signal(pick([2, 3])).catch(() => {
        force = null
      })
    },

    eat(w: Range[]): Promise<void> {
      return Math.random() < 0.55 ? hatch(w) : light(w)
    },

    stand(m: Point): Point {
      const s = size()
      const r = room()
      const d = m[0] > window.innerWidth / 2 ? -1 : 1
      const up = m[1] - s * 1.9 > r.t
      return [m[0] + d * s * (up ? 0.7 : 2), up ? m[1] - s * 1.7 : m[1] + s * 0.5]
    },

    // 按按鈕：轉過去用發光的屁股蓋一下
    aimAt: turn,

    async hit(at: () => Point, n: number, flash: () => void): Promise<void> {
      x0 = pet.x
      y0 = pet.y
      const a = pet.a
      pet.face = () => a
      bug.perch.setFlying(true)
      bug.perch.clearPerch()
      await anim(150, (p) => {
        bug.setWo(p)
        force = 0.4 + p * 0.4
      })
      const R = size() * 0.39
      const hx = pet.x
      const hy = pet.y
      const go = (u: number, v: number, ms: number) =>
        anim(ms, (p) => {
          const q = at()
          const e = lerp(u, v, ease(p))
          pet.vx = 0
          pet.vy = 0
          pet.x = lerp(hx, q[0] + Math.sin(a) * R, e)
          pet.y = lerp(hy, q[1] - Math.cos(a) * R, e)
        })
      for (let k = 0; k < n; k++) {
        await go(k ? 0.8 : 0, 1, k ? 170 : 650)
        flash()
        force = 1.7
        await wait(140)
        force = 0.7
        if (k < n - 1) await go(1, 0.8, 150)
      }
      bug.land()
      bug.setWo(0)
    },

    async unhit(): Promise<void> {
      await wait(250)
      force = null
      pet.face = null
      await bug.flyTo(x0, y0, { v: 110 })
    },

    // 被點到：亮一下就熄燈，摸黑溜走，到別處才重新亮起來
    async startle(): Promise<void> {
      ctx.spit()
      force = 1.9
      await wait(110)
      force = 0
      await anim(200, (p) => {
        dim = 1 - 0.87 * p
      })
      const r = room()
      let nx = pet.x
      let ny = pet.y
      let k = 0
      do {
        nx = rnd(r.l, r.r)
        ny = rnd(r.t, r.b)
      } while (Math.hypot(nx - pet.x, ny - pet.y) < window.innerWidth * 0.3 && k++ < 20)
      await bug.flyTo(nx, ny, { v: 190 })
      await wait(350)
      force = 0.9
      await anim(500, (p) => {
        dim = 0.13 + 0.87 * p
      })
      dim = 1
      await wait(150)
      await signal(2)
    },

    reset(): void {
      bug.setWo(0)
      bug.setWalk(0)
      bug.perch.setFlying(false)
      force = null
      dim = 1
      if (bug.perch.getPerch() === null && isOn()) bug.land()
    },

    onOut(): void {
      bug.perch.clearPerch()
      bug.perch.setFlying(false)
    },
  }
}
