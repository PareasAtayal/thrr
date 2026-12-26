// @ts-ignore
import petScript from "./scripts/pet.inline"
import { QuartzComponent, QuartzComponentConstructor } from "./types"

const Pet: QuartzComponent = () => null
Pet.displayName = "Pet"
Pet.afterDOMLoaded = petScript

export default (() => Pet) satisfies QuartzComponentConstructor
