import type { PetContext, PetSpecies } from "./types"
import { createSquid } from "./squid"
import { createRay } from "./ray"
import { createBaiji } from "./baiji"
import { createFish } from "./fish"
import { createFrog } from "./frog"
import { createSnail } from "./snail"
import { createConch } from "./conch"
import { createCicada } from "./cicada"
import { createFirefly } from "./firefly"

export type PetKind =
  | "squid"
  | "ray"
  | "baiji"
  | "fish"
  | "frog"
  | "snail"
  | "conch"
  | "cicada"
  | "firefly"

export const PET_FACTORIES: Record<PetKind, (ctx: PetContext) => PetSpecies> = {
  squid: createSquid,
  ray: createRay,
  baiji: createBaiji,
  fish: createFish,
  frog: createFrog,
  snail: createSnail,
  conch: createConch,
  cicada: createCicada,
  firefly: createFirefly,
}
