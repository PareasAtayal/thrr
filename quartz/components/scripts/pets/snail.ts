import type { BellyItem, PetContext, PetSpecies } from "./types"
import { createShell } from "./shell"

export function createSnail(ctx: PetContext): PetSpecies {
  return createShell(ctx, {
    name: "蝸",
    shell: [
      [
        [127, 166],
        [470, 166],
        [470, 874],
        [127, 874],
        [127, 166],
      ],
      [
        [226, 410],
        [367, 410],
        [367, 655],
        [226, 655],
        [226, 410],
      ],
    ],
    x1: 127,
    x2: 470,
    base: 874,
    K: [753, 473],
    E1: [587, 168],
    E2: [887, 163],
    G: 588,
    toe: 974,

    // 吃法二：縮進殼裡滾過去，把字輾扁（在 .bit.swap 內放 <span> 做變形，不動文章）
    async eat2(c, api, w): Promise<void> {
      const D = api.side(w)
      const s = c.size()
      const row = D > 0 ? [...w] : [...w].reverse()
      const el = w[0].startContainer.parentElement
      await api.above(w, D, s * 1.5)
      if (!api.ok(w)) return
      await api.look()
      if (!api.ok(w)) return
      const end = c.mid(row[2])[0] + D * s * 1.1
      await api.roll(
        end,
        c.pet.y,
        el,
        () => {
          while (row.length && (c.pet.x - c.mid(row[0])[0]) * D > 0) {
            const r = row.shift()!
            if (!r.startContainer.isConnected) continue
            const e = c.bit(r)
            const b: BellyItem = { r, el: e }
            e.classList.add("swap")
            const inner = document.createElement("span")
            inner.textContent = e.textContent
            inner.style.cssText = "display:inline-block;transform-origin:50% 100%;transform:scale(1.35,.16)"
            e.textContent = ""
            e.append(inner)
            c.eaten?.add(r)
            c.belly.push(b)
          }
        },
        170,
      )
    },

    own: (c, api) => ({
      // 伸長一根眼柄去碰，碰到立刻縮回來
      async hit(at, n, flash): Promise<void> {
        for (let k = 0; k < n; k++) {
          await c.reach([0], at, k ? 300 : 620)
          flash()
          await c.anim(140, (p) => {
            c.pet.ext = 1 - c.ease(p)
            api.setW(0.3 * Math.sin((p * Math.PI) / 2))
          })
          c.pet.ext = 0
          api.setE2(0.25)
          await c.wait(160)
        }
      },

      async unhit(): Promise<void> {
        await c.anim(600, (p) => {
          api.setW(0.3 * (1 - p))
          api.setE2(0.25 + 0.75 * c.ease(p))
        })
        api.setW(0)
        api.setE2(1)
        c.pet.arms = []
      },

      // 縮殼裝死，再一根一根探眼睛
      async startle(): Promise<void> {
        c.spit()
        await api.hide(110)
        await c.anim(350, () => {
          api.setRot(c.rnd(-0.05, 0.05))
        })
        api.setRot(0)
        await c.wait(1300)
        api.setE1(0.1)
        api.setE2(0.1)
        await c.anim(500, (p) => {
          api.setW(1 - 0.45 * c.ease(p))
          api.setE2(0.1 + 0.7 * p)
        })
        await c.wait(500)
        await api.hide(120)
        await c.wait(600)
        api.setE1(0.3)
        api.setE2(0.3)
        await c.anim(700, (p) => {
          api.setW(1 - c.ease(p))
          api.setE1(0.3 + 0.7 * p)
          api.setE2(0.3 + 0.7 * p)
        })
        api.setW(0)
        await c.wait(300)
      },
    }),
  })
}
