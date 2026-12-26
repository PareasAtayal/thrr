import type { PetContext, PetSpecies } from "./types"
import { createSquid } from "./squid"
import { createRay } from "./ray"

export type PetKind = "squid" | "ray"

export const PET_FACTORIES: Record<PetKind, (ctx: PetContext) => PetSpecies> = {
  squid: createSquid,
  ray: createRay,
}
