// A synthetic Actor UUID identifies its Token, unlike a world Actor ID.
// When a UUID is present but stale, do not silently mutate the base Actor.
export async function resolveActor({actorUuid, actorId} = {}) {
  try {
    const actor = actorUuid ? await fromUuid(actorUuid) : game.actors.get(actorId);
    return actor?.documentName === "Actor" ? actor : undefined;
  } catch (error) {
    console.warn("DX3rd Actor reference unavailable", actorUuid ?? actorId, error);
    return undefined;
  }
}

export async function chatActor(dataset, element) {
  // Old chat cards may have a Token speaker even without an Actor UUID.
  const messageId = element?.closest?.(".message")?.dataset?.messageId;
  if (!dataset.actorUuid && messageId) {
    const speaker = game.messages?.get(messageId)?.speaker;
    if (speaker?.token && speaker.scene && speaker.actor === dataset.actorId) {
      const token = await fromUuid(`Scene.${speaker.scene}.Token.${speaker.token}`);
      return token?.actor;
    }
  }
  return resolveActor(dataset);
}
