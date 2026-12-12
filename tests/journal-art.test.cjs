"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs");
const root=path.resolve(__dirname,"../src/renderer");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
test("journal, practice and overlay paintings resolve inside the desktop bundle",()=>{
  assert.match(read("index.html"),/href="journal-art.css"/);
  for(const file of ["journal-art","mini-now","guild-panel","ask-panel","radar","practice-lab"]){
    const refs=[...read(file+".css").matchAll(/url\(["'](art\/[^"']+)["']\)/g)];
    assert.ok(refs.length,file);
    for(const [,asset] of refs) assert.ok(fs.statSync(path.join(root,asset)).size>0,asset);
  }
});
test("journal backgrounds retain native high-resolution atlas dimensions",()=>{
  for(const [asset,ratio,min] of [["icons/journal.webp",2.5,1500],["factions/citadels.webp",3,2000]]){
    const data=fs.readFileSync(path.join(root,"art",asset));
    assert.equal(data.toString("ascii",8,16),"WEBPVP8 ");
    const w=data.readUInt16LE(26)&16383,h=data.readUInt16LE(28)&16383;
    assert.ok(w>=min && Math.abs(w/h-ratio)<.03,asset+" "+w+"x"+h);
  }
});
