// Document pre-update Hooks are synchronous; update HP and the DX3rd
// defeated condition in the same mutation, including synthetic Actors.
export function changeValue(changes, path) {
  return Object.hasOwn(changes, path) ? changes[path] :
    path.split(".").reduce((value, part) => value?.[part], changes);
}
function setChange(changes, path, value) {
  if (Object.hasOwn(changes, path)) changes[path] = value;
  else {
    const keys=path.split(".");
    let object=changes;
    for (const key of keys.slice(0,-1)) {
      if (!object[key] || typeof object[key] !== "object") object[key] = {};
      object=object[key];
    }
    object[keys.at(-1)]=value;
  }
}

export function prepareHPUpdate(actor, changes) {
  const path="system.attributes.hp.value";
  let hp=changeValue(changes,path);
  if (hp === undefined || !Number.isFinite(Number(hp))) return;
  const berserk=actor.system.conditions?.berserk;
  if (berserk?.active && berserk.type === "bloodsucking" &&
      Number(hp) > Number(actor.system.attributes.hp.value)) {
    hp=actor.system.attributes.hp.value;
    setChange(changes,path,hp);
    ui.notifications.info("HP cannot increase while in Berserk: Bloodsucking.");
  }
  // Match the representation used by the caller for HP changes.
  const defeatedPath="system.conditions.defeated.active";
  if (Object.hasOwn(changes,path)) changes[defeatedPath]=Number(hp)<=0;
  else setChange(changes,defeatedPath,Number(hp)<=0);
}

export function isCombatantDefeated(combatant) {
  if (!combatant?.actor) return true;
  if (combatant.actor.system.conditions?.defeated?.active) return true;
  // A previous automatic mark may still be clearing on another client.
  if (combatant.flags?.dx3rd?.hpDefeated) {
    const dead=CONFIG.specialStatusEffects?.DEFEATED;
    return !!(dead && combatant.actor.statuses?.has(dead));
  }
  return Boolean(combatant.isDefeated ?? combatant.defeated);
}

export async function syncCombatantDefeated(actor, changes, options, userId) {
  if (changeValue(changes,"system.conditions.defeated.active") === undefined &&
      changeValue(changes,"system.attributes.hp.value") === undefined) return;
  // Select one active GM, who can update Combatants even when a player
  // changed HP. Without a GM only the initiating owner may do so.
  const gm=Array.from(game.users ?? []).filter(u=>u.active && u.isGM)
    .sort((a,b)=>a.id.localeCompare(b.id))[0];
  if (game.user.id !== (gm?.id ?? userId)) return;
  const active=!!actor.system.conditions?.defeated?.active;
  for (const combat of game.combats ?? []) {
    for (const c of combat.combatants) {
      if (c.actor?.uuid !== actor.uuid || !c.isOwner) continue;
      const wasAuto=!!c.flags?.dx3rd?.hpDefeated;
      if (active && !c.defeated) {
        await c.update({defeated:true,"flags.dx3rd.hpDefeated":true});
      } else if (!active && wasAuto) {
        await c.update({defeated:false,"flags.dx3rd.hpDefeated":false});
      }
    }
  }
}
