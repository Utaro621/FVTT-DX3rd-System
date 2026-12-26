import { resolveActor } from "./actor-reference.js";
export class SocketController {
    
  static init() {
    /** Damage */
    game.socket.on("system.dx3rd", async ({id, sender, receiver, data}) => {
      if (game.user.id != receiver)
        return;
      
      switch (id) {
        case "applyDamage":
          const actor = await resolveActor(data);
          if (!actor?.isOwner) return;
          Hooks.call("applyDamage", {
            actor, 
            data: {
                data: data.data,
                realDamage: data.realDamage
            }
          });

          break;
              
        case "enterScene":
          const a = await resolveActor(data);
          if (!a?.isOwner) return;
          Hooks.call("enterScene", a);

          break;
          
      }
        
    });

  }
    
}
