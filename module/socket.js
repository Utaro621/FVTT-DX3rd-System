import { resolveActor } from "./actor-reference.js";

export class SocketController {
  static init() {
    game.socket.on("system.dx3rd", async ({id, receiver, data}) => {
      if (game.user.id !== receiver || !data) return;
      if (!["applyDamage", "enterScene"].includes(id)) return;
      const actor = await resolveActor(data);
      if (!actor?.isOwner) return;
      if (id === "applyDamage") {
        Hooks.call("applyDamage", {
          actor,
          data: {data: data.data, realDamage: data.realDamage}
        });
      } else {
        Hooks.call("enterScene", actor);
      }
    });
  }
}
