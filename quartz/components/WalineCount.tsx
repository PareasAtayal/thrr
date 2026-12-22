import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { isEntryPage } from "./Waline"

const WalineCount: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
  if (!isEntryPage(fileData.slug)) return null

  return (
    <a class="waline-count-box" href="#comments" data-waline-count-box aria-label="前往留言區">
      💬 還沒有留言
    </a>
  )
}

WalineCount.displayName = "WalineCount"

export default (() => WalineCount) satisfies QuartzComponentConstructor
