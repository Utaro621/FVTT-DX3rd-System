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
