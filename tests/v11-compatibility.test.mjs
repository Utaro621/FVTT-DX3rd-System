import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
globalThis.Actor = class {};
globalThis.Combat = class {};
globalThis.Hooks = {on(){}, call(){return true;}};
const {DX3rdActor} = await import("../module/document/actor.js");
const source = path => readFileSync(new URL("../"+path, import.meta.url), "utf8");
test("A-01: skill and token attribute writes use system paths", async () => {
  globalThis.foundry = {utils:{getProperty:(o,p)=>p.split(".").reduce((v,k)=>v?.[k],o)}};
  const actor = new DX3rdActor();
  actor.system = {attributes:{skills:{},hp:{value:10},encroachment:{value:100},plain:3}};
  const writes = [];
  actor.update = async x => writes.push(x);
  await actor._addSkill({test:{apply:true,name:"Test",base:"body"}});
  await actor.modifyTokenAttribute("attributes.hp",-2,true,true);
  await actor.modifyTokenAttribute("attributes.encroachment",110,false,true);
  await actor.modifyTokenAttribute("attributes.plain",2,true,false);
  assert.deepEqual(writes,[
    {"system.attributes.skills.test":{name:"Test",point:0,base:"body",delete:true}},
    {"system.attributes.hp.value":8},
    {"system.attributes.encroachment.value":110},
    {"system.attributes.plain":5}
  ]);
  assert.match(source("module/document/item.js"),/item\.type === "effect"/);
});
const conditions = await import("../module/conditions.js");
const callbacks = {};
const registerEffectHooks = () => {
  globalThis.Hooks = {on:(name,fn)=>callbacks[name]=fn};
  const body = source("module/init.js");
  new Function(...Object.keys(conditions),body.slice(body.indexOf("async function createConditionEffect")))(...Object.values(conditions));
};
test("S-01: ignore ordinary Actor effects, unknown flags, and Item effects", async () => {
  registerEffectHooks();
  globalThis.game = {user:{id:"u"}};
  const actor = {documentName:"Actor", update:()=>assert.fail("unrelated effect updated Actor")};
  for (const effect of [
    {parent:actor,flags:{}},
    {parent:actor,flags:{dx3rd:{statusId:"unknown"}}},
    {parent:{documentName:"Item"},flags:{dx3rd:{statusId:"riger"}}}
  ]) {
    await callbacks.createActiveEffect(effect,{},"u");
    await callbacks.deleteActiveEffect(effect,{},"u");
  }
});
test("A-02: status resolution, duplicate effects, tokenless effect, existing data", async () => {
  registerEffectHooks();
  globalThis.game = {user:{id:"u"},i18n:{localize:s=>s}};
  globalThis.ChatMessage = {getSpeaker:()=>({}),create:async()=>{}};
  globalThis.CONST = {CHAT_MESSAGE_TYPES:{IC:1}};
  const writes=[], creates=[];
  const actor = {documentName:"Actor",name:"A",effects:[],update:async x=>writes.push(x),
    createEmbeddedDocuments:async (type,data)=>creates.push([type,data])};
  const first={parent:actor,id:"1",statuses:new Set(["riger"])};
  const second={parent:actor,id:"2",flags:{dx3rd:{statusId:"riger"}}};
  actor.effects=[first,second];
  await callbacks.createActiveEffect(second,{},"u");
  await callbacks.deleteActiveEffect(first,{},"u");
  assert.equal(writes.length,0);
  actor.effects=[];
  await callbacks.deleteActiveEffect(second,{},"u");
  assert.deepEqual(writes,[{"system.conditions.riger.active":false}]);
  globalThis.CONFIG={statusEffects:[{id:"riger",label:"Riger",icon:"icon",flags:{dx3rd:{statusId:"riger"}}}]};
  await conditions.ensureConditionEffect(actor,"riger");
  assert.equal(creates[0][0],"ActiveEffect");
  assert.equal(creates[0][1][0].name,"Riger");
  assert.deepEqual(creates[0][1][0].statuses,["riger"]);
  actor.effects=[second];
  await conditions.ensureConditionEffect(actor,"riger");
  assert.equal(creates.length,1);
  const old=conditions.normalizeConditions({defeated:true,hatred:{active:true,target:"enemy"}});
  assert.equal(old.defeated.active,true);
  assert.equal(old.hatred.target,"enemy");
  assert.equal(old.fly.active,false);
});
test("S-02: only originating client mutates condition data", async () => {
  registerEffectHooks();
  const writes=[], chats=[];
  globalThis.game={user:{id:"observer"},i18n:{localize:s=>s}};
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async x=>chats.push(x)};
  globalThis.CONST={CHAT_MESSAGE_TYPES:{IC:1}};
  const actor={documentName:"Actor",effects:[],update:async x=>writes.push(x)};
  const effect={id:"r",parent:actor,flags:{dx3rd:{statusId:"riger"}}};
  await callbacks.createActiveEffect(effect,{},"owner");
  await callbacks.deleteActiveEffect(effect,{},"owner");
  assert.equal(writes.length,0);
  game.user.id="owner";
  await callbacks.createActiveEffect(effect,{},"owner");
  await callbacks.deleteActiveEffect(effect,{},"owner");
  assert.deepEqual(writes,[{"system.conditions.riger.active":true},{"system.conditions.riger.active":false}]);
  assert.equal(chats.length,2);
});
