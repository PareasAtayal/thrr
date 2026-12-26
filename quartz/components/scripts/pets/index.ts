import type { PetContext, PetSpecies } from "./types"
import { createSquid } from "./squid"
import { createRay } from "./ray"
import { createBaiji } from "./baiji"
import { createFish } from "./fish"
import { createFrog } from "./frog"

export type PetKind = "squid" | "ray" | "baiji" | "fish" | "frog"

export const PET_FACTORIES: Record<PetKind, (ctx: PetContext) => PetSpecies> = {
  squid: createSquid,
  ray: createRay,
  baiji: createBaiji,
  fish: createFish,
  frog: createFrog,
}
