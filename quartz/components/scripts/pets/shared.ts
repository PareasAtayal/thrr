import type { AroundItem, BellyItem, PetContext } from "./types"

export const PERCH_EXCLUDE =
  "#comments, .waline-comments, #waline, .sidenotes-layer, .sidenotes-sheet, [data-sidenotes-layer], .toc, .popover, .popover-inner, .page-header, .content-meta, .breadcrumb-container, .world-map, [hidden]"

export interface Perch {
  el: Element
  x1: number
  x2: number
  y: number
}

export interface PerchedPos extends Perch {
  px: number
}

export interface PerchAnchor {
  el: Element | null
  ox: number
  oy: number
}

export function isTaglinePara(el: Element): boolean {
  if (el.tagName !== "P") return false
  if (el.children.length !== 1) return false
  const child = el.firstElementChild
  if (!child || child.tagName !== "SUP") return false
  const full = el.textContent?.trim() ?? ""
  return full.length > 0 && full === (child.textContent?.trim() ?? "")
}

export function getArticleFont(fallbackNode?: Element | null): string {
  const ref = document.querySelector("article p") || fallbackNode || document.body
  return getComputedStyle(ref).font
}

export function createPerchHelpers(ctx: PetContext, foot: () => number) {
  const { pet, size, rnd, pick, clamp, isOn, isBusy, room, buttonWhitelistSelectors } = ctx
  let perch: PerchAnchor | null = null
  let fly = false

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
    const b = el && el.isConnected ? el.getBoundingClientRect() : { left: 0, top: 0 }
    perch = { el: el && el.isConnected ? el : null, ox: pet.x - b.left, oy: pet.y - b.top }
  }

  function tick(): void {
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
  }

  return {
    perches,
    near,
    sit,
    tick,
    getPerch: () => perch,
    clearPerch: () => {
      perch = null
    },
    isFlying: () => fly,
    setFlying: (v: boolean) => {
      fly = v
    },
  }
}

export function createOkCheck(ctx: PetContext): (w: Range[]) => boolean {
  const { quiet, calmPrankMs, isReaderBusy, seen } = ctx
  return (w: Range[]) =>
    quiet(calmPrankMs) && !isReaderBusy() && w.every((r) => r.startContainer.isConnected && seen(r.getBoundingClientRect()))
}

// 原字的位置換上指定文字（預設「呱」），超過 SWAP_MAX 就把最早的一個變回原字
export function swapChar(ctx: PetContext, r: Range, text = "呱"): BellyItem {
  const { belly, eaten, bit, anim, swapMax } = ctx
  const old = belly.filter((b) => b.el && !b.drift)
  if (old.length >= swapMax) {
    const first = old[0]
    const idx = belly.indexOf(first)
    if (idx !== -1) belly.splice(idx, 1)
    first.el?.remove()
    eaten?.delete(first.r)
  }
  const e = bit(r)
  e.classList.add("swap")
  e.textContent = text
  const b: BellyItem = { r, el: e, pop: 0 }
  eaten?.add(r)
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

// 找附近還沒變的中文字（嚴格套用網站既有的 isEatAllowedNode() 排除清單）
export function findAround(ctx: PetContext, x: number, y: number, R: number): AroundItem[] {
  const { belly, seen, isEatAllowedNode } = ctx
  const out: AroundItem[] = []
  const hanOne = /\p{Script=Han}/u
  const paras = document.querySelectorAll("article p:not([hidden])")
  for (let pi = 0; pi < paras.length; pi++) {
    const p = paras[pi]
    if (!isEatAllowedNode(p)) continue
    const b = p.getBoundingClientRect()
    if (b.bottom < y - R || b.top > y + R || b.right < x - R || b.left > x + R) continue
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    let n: Node | null
    while ((n = w.nextNode())) {
      if (!isEatAllowedNode(n)) continue
      const data = (n as Text).data
      for (let i = 0; i < data.length; i++) {
        if (!hanOne.test(data[i])) continue
        if (belly.some((e) => e.r.startContainer === n && e.r.startOffset === i)) continue
        const r = document.createRange()
        r.setStart(n, i)
        r.setEnd(n, i + 1)
        const q = r.getBoundingClientRect()
        const d = Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y)
        if (d < R && seen(q)) out.push({ r, d })
      }
    }
  }
  return out.sort((a, b) => a.d - b.d)
}
