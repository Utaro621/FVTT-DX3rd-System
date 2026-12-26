// DX3rd owns only its registered conditions, not arbitrary ActiveEffects.
export const DX3RD_STATUSES = new Set([
  "berserk", "riger", "pressure", "dazed", "tainted", "hatred", "fear",
  "fly", "stealth", "boarding"
]);

export function conditionId(effect) {
  const id = effect.flags?.dx3rd?.statusId;
  return DX3RD_STATUSES.has(id) ? id : undefined;
}

export function conditionActor(effect) {
  return effect.parent?.documentName === "Actor" ? effect.parent : undefined;
}
