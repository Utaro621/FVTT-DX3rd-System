// DX3rd owns only its registered conditions, not arbitrary ActiveEffects.
export const DX3RD_STATUSES = new Set([
  "berserk", "riger", "pressure", "dazed", "tainted", "hatred", "fear",
  "fly", "stealth", "boarding"
]);

export function conditionId(effect) {
  const id = effect.flags?.dx3rd?.statusId;
  if (DX3RD_STATUSES.has(id)) return id;
  // Only recognize statuses registered by this system.
  for (const status of effect.statuses ?? []) {
    if (DX3RD_STATUSES.has(status)) return status;
  }
  const legacy = effect.flags?.core?.statusId;
  return DX3RD_STATUSES.has(legacy) ? legacy : undefined;
}

export function conditionActor(effect) {
  return effect.parent?.documentName === "Actor" ? effect.parent : undefined;
}

export function otherConditionEffect(actor, effect, id = conditionId(effect)) {
  return Array.from(actor.effects ?? []).some(e =>
    e.id !== effect.id && !e.disabled && conditionId(e) === id);
}

// V11 TokenDocument.toggleActiveEffect uses a CONFIG status descriptor;
// direct Actor creation also works when no Token is on the canvas.
export async function ensureConditionEffect(actor, id) {
  if (Array.from(actor.effects ?? []).some(e => !e.disabled && conditionId(e) === id)) return;
  const config = CONFIG.statusEffects.find(e => e.id === id);
  if (!config) return;
  const { id: _id, label, ...data } = config;
  return actor.createEmbeddedDocuments("ActiveEffect", [{
    ...data, name: data.name ?? label, statuses: [id], disabled: false
  }]);
}

export function normalizeConditions(conditions = {}) {
  const defaults = {
    tainted: {value:""}, hatred: {target:""}, fear: {target:""},
    berserk: {type:"-"}, lostHP: {value:""}, healing: {value:""},
    riger:{}, pressure:{}, dazed:{}, defeated:{}, action_end:{},
    action_delay:{}, stealth:{}, fly:{}, boarding:{}
  };
  for (const [key, extra] of Object.entries(defaults)) {
    const old = conditions[key];
    conditions[key] = {
      ...extra, active: typeof old === "boolean" ? old : false,
      ...(old && typeof old === "object" ? old : {})
    };
  }
  return conditions;
}
