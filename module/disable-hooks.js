// Hooks are notification channels, not asynchronous barriers. All internal
// callers await run(); legacy macros invoking a Hook still work.
export class DisableHooks {
  static handled = Symbol("DX3rd cleanup completed");
  static timings = {
    afterRoll: [["roll"], []],
    afterMajor: [["roll","major"], []],
    afterReaction: [["roll","reaction"], []],
    afterRound: [["roll","major","reaction","round"], ["round"]],
    afterCombat: [["roll","major","reaction","round","battle"], ["round","battle"]],
    afterSession: [["roll","major","reaction","round","battle"], ["round","battle","session"]]
  };
  static combatTasks = new WeakMap();

  static init() {
    for (const name of Object.keys(this.timings)) {
      Hooks.on(name, (actors, handled) => {
        if (handled === this.handled) return;
        this.run(name, name === "afterSession" ? game.actors : actors, false)
          .catch(error => console.error("DX3rd cleanup", error));
      });
    }
  }

  static uniqueActors(actors) {
    const values = actors?.documentName === "Actor" || actors?.system ? [actors] : Array.from(actors ?? []);
    return [...new Map(values.filter(Boolean).map(a => [a.uuid ?? a.id, a])).values()];
  }

  static async run(name, actors, notify = true) {
    const [active, used] = this.timings[name];
    for (const actor of this.uniqueActors(actors)) await this.disableTalents(actor, active, used);
    if (notify) Hooks.callAll(name, actors, this.handled);
  }

  static trackCombat(combat, task) {
    const previous = this.combatTasks.get(combat) ?? Promise.resolve();
    const pending = previous.catch(() => {}).then(task);
    this.combatTasks.set(combat, pending);
    pending.catch(error => console.error("DX3rd combat cleanup", error));
    return pending;
  }

  static async waitCombat(combat) {
    await this.combatTasks.get(combat);
  }

  static async disableTalents(actor, active, used = []) {
    for (const item of actor.items) {
      const updates = {};
      if (item.system.active?.state && active.includes(item.system.active.disable))
        updates["system.active.state"] = false;
      if (item.system.used && item.system.used.state !== 0 && used.includes(item.system.used.disable))
        updates["system.used.state"] = 0;
      if (Object.keys(updates).length) await item.update(updates);
    }
    const updates = {};
    for (const [key, effect] of Object.entries(actor.system.attributes.applied ?? {})) {
      if (active.includes(effect.disable))
        updates[`system.attributes.applied.-=${key}`] = null;
    }
    if (Object.keys(updates).length) await actor.update(updates);
  }
}
