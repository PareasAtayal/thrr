import { loadQuartzConfig, loadQuartzLayout } from "./quartz/plugins/loader/config-loader"
import * as ExternalPlugin from "./.quartz/plugins"
import { WikiTemplates } from "./quartz/plugins/transformers/wikiTemplates"
import { BetterDescription } from "./quartz/plugins/transformers/betterDescription"
import { WorldMap } from "./quartz/plugins/transformers/worldMap"
import { ImageOptimizeTransformer, ImageOptimizeEmitter } from "./quartz/plugins/imageOptimize"
import { TitleSerifFontEmitter } from "./quartz/plugins/emitters/titleSerifFont"
import { componentRegistry } from "./quartz/components/registry"
import Waline from "./quartz/components/Waline"
import WalineCount from "./quartz/components/WalineCount"
import Sidenotes from "./quartz/components/Sidenotes"
import LeftSidebarToggle from "./quartz/components/LeftSidebarToggle"
import Pet from "./quartz/components/Pet"

// 左側選單的排序規則與點擊行為
ExternalPlugin.Explorer({
    folderClickBehavior: "collapse", // 點擊資料夾只展開／收合，不跳轉到資料夾頁
    sortFn: (a, b) => {
        // 八大類的排列順序：填「資料夾名稱」，照想要的順序排
        const order = [
            "character", // 角色與神祇
            "geography", // 地理與政權
            "organism", // 生物
            "landmark", // 建築與地標
            "culture", // 文化與語言
            "creation", // 器物與作品
            "event", // 歷史與事件
            "story", // 文庫
        ]

        // 最上層（八大類那一層）照上面的順序排
        if (a.slugSegments.length === 1 && b.slugSegments.length === 1) {
            const ia = order.indexOf(a.slugSegment)
            const ib = order.indexOf(b.slugSegment)
            if (ia !== -1 || ib !== -1) {
                // 不在清單裡的排到最後
                return (ia === -1 ? order.length : ia) - (ib === -1 ? order.length : ib)
            }
        }

        // 其他層維持預設：資料夾在前、檔案在後，再照檔名／slug 排（不受 frontmatter title 影響）
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1
        const sa = a.slugSegment ?? a.displayName
        const sb = b.slugSegment ?? b.displayName
        return sa.localeCompare(sb, "zh-Hant-TW", {
            numeric: true,
            sensitivity: "base",
        })
    },
})

// 資料夾頁、標籤頁的清單排序：資料夾在前，再照檔名／slug 排（數字照大小、中文照筆畫，不受 frontmatter title 影響）
const bySlug = (f1: any, f2: any) => {
    const isFolder = (slug: string) => slug === "index" || slug.endsWith("/index")
    const s1 = f1.slug ?? ""
    const s2 = f2.slug ?? ""
    const a = isFolder(s1)
    const b = isFolder(s2)
    if (a !== b) return a ? -1 : 1
    const nameOf = (s: string) => {
        const trimmed = s.replace(/\/index$/, "")
        const parts = trimmed.split("/")
        return parts[parts.length - 1] ?? ""
    }
    const cmp = nameOf(s1).localeCompare(nameOf(s2), "zh-Hant-TW", {
        numeric: true,
        sensitivity: "base",
    })
    return cmp !== 0 ? cmp : s1.localeCompare(s2, "zh-Hant-TW", { numeric: true, sensitivity: "base" })
}
ExternalPlugin.FolderPage({ sort: bySlug })
ExternalPlugin.TagPage({ sort: bySlug })

// 分享預覽圖（og-image）的閱讀時間文字改成繁體中文
ExternalPlugin.CustomOgImages({
    readingTimeText: (minutes) => `閱讀時間約 ${minutes} 分鐘`,
})

const config = await loadQuartzConfig()
// 魅河百科自訂轉換外掛：互動世界地圖 ```map、化石時間條 {{fossil: ...}}、保育狀況 {{LC}}、以及分享預覽摘要清理
config.plugins.transformers.unshift(WorldMap())
config.plugins.transformers.push(WikiTemplates())
config.plugins.transformers.push(BetterDescription())
config.plugins.transformers.push(ImageOptimizeTransformer())
config.plugins.emitters.push(ImageOptimizeEmitter())
config.plugins.emitters.unshift(TitleSerifFontEmitter())
export default config

// 註冊並掛載 Waline 留言區到 afterBody（排在 note-properties priority 5 後面）
componentRegistry.register("waline", Waline, "local", {
    name: "waline",
    displayName: "Waline",
    description: "Waline comments section",
    version: "1.0.0",
    defaultPosition: "afterBody",
    defaultPriority: 10,
})
componentRegistry.register("waline-count", WalineCount, "local", {
    name: "waline-count",
    displayName: "WalineCount",
    description: "Waline comment count box for right sidebar",
    version: "1.0.0",
    defaultPosition: "right",
    defaultPriority: 1,
})
componentRegistry.register("sidenotes", Sidenotes, "local", {
    name: "sidenotes",
    displayName: "Sidenotes",
    description: "Aligned margin sidenotes for footnotes on desktop",
    version: "1.0.0",
    defaultPosition: "right",
    defaultPriority: 2,
})
componentRegistry.register("left-sidebar-toggle", LeftSidebarToggle, "local", {
    name: "left-sidebar-toggle",
    displayName: "LeftSidebarToggle",
    description: "Collapsible left sidebar for tablet and desktop",
    version: "1.0.0",
    defaultPosition: "left",
    defaultPriority: 0,
})
componentRegistry.register("pet", Pet, "local", {
    name: "pet",
    displayName: "Pet",
    description: "Cuttlefish SVG desktop pet that swims across entries",
    version: "1.0.0",
    defaultPosition: "left",
    defaultPriority: 1,
})
const walineInstance = componentRegistry.instantiate(Waline)
const walineCountInstance = componentRegistry.instantiate(WalineCount)
const sidenotesInstance = componentRegistry.instantiate(Sidenotes)
const leftToggleInstance = componentRegistry.instantiate(LeftSidebarToggle)
const petInstance = componentRegistry.instantiate(Pet)
const baseLayout = await loadQuartzLayout()
const defaultLeft = [leftToggleInstance, petInstance, ...baseLayout.defaults.left]
const contentAfterBody = [
    ...(baseLayout.byPageType.content?.afterBody ?? baseLayout.defaults.afterBody),
    walineInstance,
]
const contentRight = [
    walineCountInstance,
    sidenotesInstance,
    ...(baseLayout.byPageType.content?.right ?? baseLayout.defaults.right),
]
// 傳入 layoutOverrides 才會透過 Quartz v5 官方機制原地更新 activeLayout
export const layout = await loadQuartzLayout({
    defaults: {
        left: defaultLeft,
    },
    byPageType: {
        content: {
            afterBody: contentAfterBody,
            right: contentRight,
        },
    },
})