import type { PetContext, PetSpecies } from "./types"
import { createShell } from "./shell"

export function createConch(ctx: PetContext): PetSpecies {
  let x0 = 0
  let y0 = 0

  return createShell(ctx, {
    name: "螺",
    shell: [
      [
        [156, 125],
        [437, 125],
        [437, 885],
        [156, 885],
        [156, 125],
      ],
      [
        [156, 397],
        [437, 397],
      ],
      [
        [156, 625],
        [437, 625],
      ],
    ],
    x1: 156,
    x2: 437,
    base: 885,
    K: [714, 476],
    E1: [525, 127],
    E2: [882, 125],
    G: 542,
    toe: 956,

    // 吃法二：縮進殼裡打轉，把字一圈一圈捲進來
    async eat2(c, api, w): Promise<void> {
      const m = c.mid(w[1])
      const s = c.size()
      const f = api.foot()
      const list = api.perch
        .perches()
        .filter((q) => q.y - m[1] > s * 0.5 && q.y - m[1] < s * 2.4 && q.x1 < m[0] + s && q.x2 > m[0] - s)
      const q = list.length ? c.pick(list) : null
      if (q) await api.swimTo(c.clamp(m[0] + c.rnd(-0.6, 0.6) * s, q.x1, q.x2), q.y - f, q.el)
      else await api.above(w, api.side(w), s)
      if (!api.ok(w)) return
      await api.hide()
      await c.anim(500, (p) => {
        api.setRl(p)
        api.setRot(9 * p * p)
      })
      if (!api.ok(w)) {
        api.setRl(0)
        api.setRot(0)
        await api.out()
        return
      }
      const bits = w.map((r) => {
        const e = c.bit(r)
        c.put(e, c.mid(r))
        c.eaten?.add(r)
        c.belly.push({ r })
        c.loose.push(e)
        return e
      })
      const R0 = 9
      await c.anim(1500, (p) => {
        api.setRot(R0 + 36 * p)
        const o = [c.pet.x, c.pet.y - s * 0.05]
        bits.forEach((e, i) => {
          const k = c.clamp((p * 1500 - i * 150) / 1150, 0, 1)
          const pt = c.mid(w[i])
          const dx = pt[0] - o[0]
          const dy = pt[1] - o[1]
          const a = Math.atan2(dy, dx) + k * k * 9.4
          const d = Math.hypot(dx, dy) * (1 - Math.pow(k, 1.6))
          c.put(e, [o[0] + Math.cos(a) * d, o[1] + Math.sin(a) * d], 1 - 0.75 * k, k * k * 540)
          e.style.opacity = k === 1 ? "0" : "1"
        })
      })
      for (const e of c.loose.splice(0)) e.remove()
      const r1 = api.getRot()
      await c.anim(600, (p) => {
        api.setRot(r1 + (Math.ceil((r1 + 4) / 6.283) * 6.283 - r1) * (1 - Math.pow(1 - p, 2)))
        api.setRl(1 - p)
      })
      api.setRot(0)
      api.setRl(0)
      await c.wait(200)
      await api.out()
    },

    own: (c, api) => ({
      // 縮殼、旋轉著跳上按鈕
      async hit(at, n, flash): Promise<void> {
        await api.hide()
        x0 = c.pet.x
        y0 = c.pet.y
        for (let k = 0; k < n; k++) {
          const sx = c.pet.x
          const sy = c.pet.y
          const H = k ? 24 : 44
          api.perch.setFlying(true)
          api.perch.clearPerch()
          await c.anim(k ? 300 : 520, (p) => {
            const q = at()
            c.pet.x = c.lerp(sx, q[0], p)
            c.pet.y = c.lerp(sy, q[1] - api.foot(), p) - 4 * H * p * (1 - p)
            api.setRl(Math.min(1, p * 6, (1 - p) * 6))
            api.setRot(12.566 * p)
          })
          api.setRot(0)
          api.setRl(0)
          api.perch.setFlying(false)
          api.perch.sit(null)
          flash()
          await c.wait(110)
        }
      },

      async unhit(): Promise<void> {
        await c.wait(200)
        const sx = c.pet.x
        const sy = c.pet.y
        api.perch.setFlying(true)
        api.perch.clearPerch()
        await c.anim(460, (p) => {
          c.pet.x = c.lerp(sx, x0, p)
          c.pet.y = c.lerp(sy, y0, p) - 120 * p * (1 - p)
          api.setRl(Math.min(1, p * 6, (1 - p) * 6))
          api.setRot(-6.283 * p)
        })
        api.setRot(0)
        api.setRl(0)
        api.perch.setFlying(false)
        api.perch.sit(null)
        await api.out()
      },

      // 縮殼、像陀螺一樣打轉溜走
      async startle(): Promise<void> {
        c.spit()
        await api.hide(110)
        const q = api.perch.near(c.pet.x, c.pet.y, 220, 900)
        const r = c.room()
        await c.anim(380, (p) => {
          api.setRl(p)
          api.setRot(7 * p * p)
        })
        const sx = c.pet.x
        const sy = c.pet.y
        const tx = q ? c.clamp(q.px, r.l, r.r) : c.rnd(r.l, r.r)
        const ty = q ? q.y - api.foot() : sy
        api.perch.setFlying(true)
        api.perch.clearPerch()
        await c.anim(950, (p) => {
          const e = c.ease(p)
          c.pet.x = c.lerp(sx, tx, e)
          c.pet.y = c.lerp(sy, ty, e) + Math.sin(p * 20) * 5 * (1 - p)
          api.setRot(7 + 37 * p - 0.018 * p)
        })
        api.perch.setFlying(false)
        api.perch.sit(q ? q.el : null)
        await c.anim(500, (p) => {
          api.setRot(43.982 + 6.283 * (1 - Math.pow(1 - p, 2)))
          api.setRl(1 - p)
        })
        api.setRot(0)
        api.setRl(0)
        await c.wait(500)
        await api.out(600)
      },
    }),
  })
}
