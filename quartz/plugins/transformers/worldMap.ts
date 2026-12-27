// 魅河百科：互動世界地圖（```map 程式碼區塊）Quartz 轉換外掛。
// 在 remark（Markdown）階段就將 ```map 區塊換成地圖外殼，早於 rehype 語法上色。
// 腳本會只在含有 .world-map 的頁面動態載入 Leaflet 1.9.4 與地圖檔案；其他頁面不受影響。

import type { Element, ElementContent, Text } from "hast"
import type { QuartzTransformerPlugin } from "../types"
// @ts-ignore
import worldMapScript from "../../components/scripts/worldMap.inline"

interface MdastNode {
  type: string
  lang?: string | null
  value?: string
  children?: MdastNode[]
  data?: Record<string, unknown>
}

function el(
  tagName: string,
  properties: Record<string, string | number | boolean | string[] | undefined>,
  children: ElementContent[] = [],
): Element {
  return { type: "element", tagName, properties, children }
}

function txt(value: string): Text {
  return { type: "text", value }
}

function buildWorldMapChildren(): ElementContent[] {
  return [
    el("div", { className: ["theme"] }, [
      el("span", { className: ["wm-era-wrap"], hidden: true }, [
        el("span", { className: ["wm-era-label"] }, [txt("年代")]),
        el("select", { className: ["wm-era"], "aria-label": "年代" }),
      ]),
      el("span", { className: ["wm-theme-wrap"] }, [
        el("span", { className: ["wm-theme-label"] }, [txt("看")]),
        el("select", { className: ["wm-theme"], "aria-label": "主題" }),
      ]),
    ]),
    el("div", { className: ["mapbox"] }, [
      el("div", { className: ["wm-map"], "aria-label": "世界地圖" }),
      el("div", { className: ["grat"], "aria-hidden": "true" }),
      el("div", { className: ["btns"] }, [
        el("button", { type: "button", className: ["wm-btn-full"] }, [txt("全螢幕")]),
        el("button", { type: "button", className: ["wm-btn-home"] }, [txt("看全圖")]),
        el("button", { type: "button", className: ["wm-btn-globe"] }, [txt("看星球")]),
      ]),
      el(
        "div",
        {
          className: ["globe"],
          tabIndex: 0,
          role: "application",
          "aria-label": "可以轉動的星球",
          hidden: true,
        },
        [
          el("canvas", {}),
          el("div", { className: ["wm-g-names"] }),
          el("div", { className: ["gz"] }, [
            el("button", { type: "button", className: ["wm-g-in"], "aria-label": "拉近" }, [
              txt("+"),
            ]),
            el("button", { type: "button", className: ["wm-g-out"], "aria-label": "拉遠" }, [
              txt("−"),
            ]),
          ]),
          el("button", { type: "button", className: ["toflat"], hidden: true }, [
            txt("在平面圖放大這裡"),
          ]),
        ],
      ),
      el("div", { className: ["xy"], hidden: true }),
      el("div", { className: ["card"], hidden: true }),
      el("div", { className: ["hint"] }),
    ]),
    el("div", { className: ["chips", "wm-chips"] }, [
      el("button", { type: "button", "data-c": "no-place", "aria-pressed": "true" }, [txt("地名")]),
      el("button", { type: "button", "data-c": "no-water", "aria-pressed": "true" }, [
        txt("河海名"),
      ]),
      el("button", { type: "button", "data-c": "no-grat", "aria-pressed": "true" }, [
        txt("經緯線"),
      ]),
    ]),
    el("p", { className: ["wm-note"] }),
    el("div", { className: ["key"] }),
    el("h2", { className: ["wm-heading"] }, [txt("找地名")]),
    el("input", {
      type: "search",
      className: ["wm-q"],
      placeholder: "輸入地名、河海、地形或政權",
      "aria-label": "搜尋地圖上的名稱",
      autoComplete: "off",
      enterKeyHint: "search",
    }),
    el("div", { className: ["chips", "wm-hits"], "aria-live": "polite" }),
    el("p", { className: ["wm-index-intro"] }, [txt("或點一個主要地名：")]),
    el("div", { className: ["chips", "wm-index"] }),
  ]
}

function replaceMapCodeBlocks(node: MdastNode): void {
  if (!Array.isArray(node.children)) return
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]
    if (child.type === "code" && (child.lang ?? "").trim().toLowerCase() === "map") {
      node.children[i] = {
        type: "worldMap",
        data: {
          hName: "div",
          hProperties: {
            className: ["world-map"],
            "data-config": child.value ?? "",
          },
          hChildren: buildWorldMapChildren(),
        },
      }
      continue
    }
    replaceMapCodeBlocks(child)
  }
}

export const WorldMap: QuartzTransformerPlugin = () => ({
  name: "WorldMap",
  markdownPlugins() {
    return [
      () => (tree: MdastNode) => {
        replaceMapCodeBlocks(tree)
      },
    ]
  },
  externalResources() {
    return {
      js: [
        {
          script: worldMapScript,
          loadTime: "afterDOMReady",
          contentType: "inline",
          spaPreserve: true,
        },
      ],
    }
  },
})
