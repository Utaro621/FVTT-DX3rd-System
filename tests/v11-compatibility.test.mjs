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
test("S-04: await cleanup before proceeding; no duplicate, empty or stale-round updates", async () => {
  const {DisableHooks}=await import("../module/disable-hooks.js");
  const handlers={}, log=[];
  globalThis.Hooks={on:(k,f)=>handlers[k]=f,callAll:(k,...args)=>handlers[k]?.(...args)};
  DisableHooks.init();
  const item={system:{active:{state:true,disable:"major"},used:{state:1,disable:"round"}},update:async x=>{
    await new Promise(r=>setTimeout(r,5));
    if ("system.active.state" in x) item.system.active.state=x["system.active.state"];
    if ("system.used.state" in x) item.system.used.state=x["system.used.state"];
    log.push(x);
  }};
  const actor={uuid:"a",items:[item],system:{attributes:{applied:{one:{disable:"major"}}}},update:async x=>{log.push(x);delete actor.system.attributes.applied.one;}};
  const pending=DisableHooks.run("afterMajor",actor);
  assert.equal(log.length,0);
  await pending;
  assert.equal(log.length,2);
  assert.equal(item.system.active.state,false);
  await DisableHooks.run("afterMajor",actor);
  assert.equal(log.length,2);
  await DisableHooks.run("afterRound",[actor,actor,null]);
  assert.equal(item.system.used.state,0);
  assert.equal(log.length,3);
  const body=source("module/init.js");
  new Function("DisableHooks",body.slice(body.indexOf('Hooks.on("preUpdateCombat"'),body.indexOf("async function createItemMacro")))(DisableHooks);
  globalThis.game={user:{id:"u"}};
  item.system.used.state=1;
  const combat={round:1,turns:[{actor}]};
  await handlers.updateCombat(combat,{round:1},{dx3rdPreviousRound:0},"u");
  assert.equal(item.system.used.state,1);
  combat.round=2;
  await handlers.updateCombat(combat,{round:2},{dx3rdPreviousRound:1},"observer");
  assert.equal(item.system.used.state,1);
  handlers.updateCombat(combat,{round:2},{dx3rdPreviousRound:1},"u");
  await DisableHooks.waitCombat(combat);
  assert.equal(item.system.used.state,0);
  const {ActionCost}=await import("../module/action-cost.js");
  const notify=ActionCost.notify;
  const events=[];
  ActionCost.notify=async()=>{await new Promise(r=>setTimeout(r,5));events.push("commit");return true;};
  Hooks.callAll=()=>events.push("notify");
  await ActionCost.notifyAndBroadcast(actor,"key","roll");
  ActionCost.notify=notify;
  assert.deepEqual(events,["commit","notify"]);
});
test("S-03: synthetic Actor UUID is preserved through chat and Socket; missing UUID never falls back", async () => {
  const {resolveActor,chatActor} = await import("../module/actor-reference.js");
  const {SocketController}=await import("../module/socket.js");
  const base={id:"same",documentName:"Actor",isOwner:true};
  const a={...base,uuid:"Scene.s.Token.a.Actor.same"};
  const b={...base,uuid:"Scene.s.Token.b.Actor.same"};
  globalThis.fromUuid=async uuid=>new Map([[a.uuid,a],[b.uuid,b],["Scene.s.Token.b",{actor:b}]]).get(uuid);
  const calls=[];
  let receive;
  globalThis.game={actors:new Map([["same",base]]),user:{id:"owner"},socket:{on:(k,f)=>receive=f},
    messages:new Map([["msg",{speaker:{scene:"s",token:"b",actor:"same"}}]])};
  globalThis.Hooks={call:(...args)=>calls.push(args)};
  assert.equal(await resolveActor({actorId:"same",actorUuid:b.uuid}),b);
  assert.equal(await resolveActor({actorId:"same",actorUuid:"missing"}),undefined);
  assert.equal(await resolveActor({actorId:"same"}),base);
  assert.equal(await chatActor({actorId:"same"},{closest:()=>({dataset:{messageId:"msg"}})}),b);
  SocketController.init();
  await receive({id:"applyDamage",receiver:"owner",data:{actorId:"same",actorUuid:b.uuid,data:{},realDamage:30}});
  assert.equal(calls[0][1].actor,b);
  await receive({id:"applyDamage",receiver:"owner",data:{actorId:"same",actorUuid:"missing"}});
  assert.equal(calls.length,1);
  assert.match(source("module/document/item.js"),/data-actor-uuid="\$\{this.actor.uuid\}"/);
});
test("A-03: combat waits for initiative, core transition and setup/cleanup macros", async () => {
  const events=[];
  Combat.prototype.startCombat=async function(){events.push("start");return this;};
  Combat.prototype.previousTurn=async function(){await Promise.resolve();events.push("previous");};
  const {DX3rdCombat}=await import("../module/combat.js");
  const c=new DX3rdCombat();
  c.rollAll=async()=>{await Promise.resolve();events.push("initiative");};
  c.countRounds=async()=>{await Promise.resolve();events.push("setup");};
  c.resetTurn=async()=>events.push("reset");
  c.initiative=async()=>events.push("dialog");
  await c.startCombat();
  await c.previousTurn();
  assert.deepEqual(events,["initiative","start","setup","previous","reset","dialog"]);
  c.run_prefix_macros=async prefix=>{await Promise.resolve();events.push(prefix);};
  c._dazed_off=async()=>events.push("dazed");c._taintedDamage=async()=>events.push("tainted");c._healingHP=async()=>events.push("healing");
  await c.setup_trigger();await c.cleanup_trigger();
  assert.deepEqual(events.slice(6),["trigger_setup_","dazed","tainted","healing","trigger_cleanup_"]);
});
test("A-04: canceled endCombat changes nothing, confirmed deletion cleans up once", async () => {
  const handlers={}, log=[];
  const {DisableHooks}=await import("../module/disable-hooks.js");
  const {DX3rdCombat}=await import("../module/combat.js");
  globalThis.Hooks={on:(k,f)=>handlers[k]=f,callAll:(k,...a)=>handlers[k]?.(...a)};
  DisableHooks.init();
  const body=source("module/init.js");
  new Function("DisableHooks",body.slice(body.indexOf('Hooks.on("preUpdateCombat"'),body.indexOf("async function createItemMacro")))(DisableHooks);
  globalThis.game={user:{id:"gm"},i18n:{localize:s=>s}};
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async()=>log.push("chat")};
  globalThis.CONST={CHAT_MESSAGE_TYPES:{IC:1}};
  const c=new DX3rdCombat();
  const actor={uuid:"Actor.a",items:[],system:{attributes:{applied:{}}},update:async x=>log.push(x)};
  c.turns=[{actor},{actor}];
  Combat.prototype.endCombat=async function(){return false;};
  await c.endCombat();
  assert.deepEqual(log,[]);
  Combat.prototype.endCombat=async function(){handlers.deleteCombat(this,{},"gm");return true;};
  await c.endCombat();
  assert.deepEqual(log,[{"system.conditions.action_end.active":false,"system.conditions.action_delay.active":false},"chat"]);
  await handlers.deleteCombat(c,{},"observer");
  assert.equal(log.length,2);
});
test("A-05: HP and defeat update together; manual mark and synthetic Actor identity respected", async () => {
  const {prepareHPUpdate,isCombatantDefeated,syncCombatantDefeated}=await import("../module/combat-state.js");
  globalThis.ui={notifications:{info(){}}};
  globalThis.CONFIG={specialStatusEffects:{DEFEATED:"dead"}};
  const a={uuid:"Scene.s.Token.a.Actor.x",system:{attributes:{hp:{value:10}},conditions:{defeated:{active:true}}}};
  let flat={"system.attributes.hp.value":0};
  prepareHPUpdate(a,flat);
  assert.equal(flat["system.conditions.defeated.active"],true);
  let nested={system:{attributes:{hp:{value:5}}}};
  prepareHPUpdate(a,nested);
  assert.equal(nested.system.conditions.defeated.active,false);
  a.system.conditions.berserk={active:true,type:"bloodsucking"};
  nested={system:{attributes:{hp:{value:20}}}};
  prepareHPUpdate(a,nested);
  assert.equal(nested.system.attributes.hp.value,10);
  const log=[];
  const c={actor:a,isOwner:true,defeated:false,flags:{dx3rd:{}},update:async x=>{log.push(x);c.defeated=x.defeated;c.flags.dx3rd.hpDefeated=x["flags.dx3rd.hpDefeated"];}};
  const manual={...c,defeated:true,flags:{dx3rd:{}},update:async()=>assert.fail("manual mark overwritten")};
  const other={...c,actor:{uuid:"Scene.s.Token.b.Actor.x"},update:async()=>assert.fail("other token overwritten")};
  globalThis.game={user:{id:"player"},users:[{id:"gm",active:true,isGM:true}],combats:[{combatants:[c,manual,other]}]};
  await syncCombatantDefeated(a,flat,{},"player");
  assert.equal(log.length,0);
  game.user.id="gm";
  await syncCombatantDefeated(a,flat,{},"player");
  assert.equal(c.defeated,true);
  assert.equal(isCombatantDefeated(c),true);
  a.system.conditions.defeated.active=false;
  assert.equal(isCombatantDefeated(c),false);
  await syncCombatantDefeated(a,nested,{},"player");
  assert.equal(c.defeated,false);
  assert.equal(isCombatantDefeated(manual),true);
  assert.equal(log.length,2);
});
