"use strict";
// Runs with scripts/site-screenshots.cjs --shots scripts/character-preparation-shots.cjs
const assert = require("node:assert/strict");

module.exports = [
  { name:"horde-preparation", who:"Aelora", route:"now", frame:true,
    async steps({page}) {
      const panel = page.locator("[data-departure-owner]");
      await panel.getByText(/Earthroot/).first().waitFor();
      await panel.locator("summary").click();
      await panel.locator('[data-prep-kind="training"]').getByText(/Check class training/).waitFor();
      await panel.evaluate(el=>el.scrollIntoView({block:"center"}));
    },
    async after({page}) {
      const button = page.locator("[data-departure-find]");
      const id = await button.getAttribute("data-departure-find");
      await button.click();
      await page.waitForFunction(id=>window.WorldMapView._state().focused?.pin.id===id,id);
      const pin = await page.evaluate(()=>window.WorldMapView._state().focused.pin);
      assert.equal(pin.kind,"find");
      assert.equal(pin.label,"Earthroot");
      assert.equal(pin.provenance.kind,"private-find");
    }
  },
  { name:"alliance-preparation", who:"Thessaly", route:"now", frame:true,
    async steps({page}) {
      const current = await page.evaluate(()=>window.backstage.levelingAdvice());
      assert.equal(current.character.faction,"Alliance");
      assert.equal(current.preparation.some(item=>item.findId),false);
      assert.equal(await page.locator("[data-departure-find]").count(),0);
    }
  },
  { name:"class-path", who:"Aelora", route:"sheet", frame:true,
    async steps({page}) {
      const path = page.locator(".bf-path");
      await path.getByText(/Hunter path/).waitFor();
      assert.equal(await path.locator("img").evaluate(el=>el.naturalWidth>0),true);
    }
  },
  { name:"workshop-order", who:"Thessaly", route:"preparation", frame:true,
    async steps({page}) {
      const path = page.locator(".bf-batch");
      await path.getByText(/Crafting order/).waitFor();
      assert.equal(await path.locator("[data-compare-roster]").getAttribute("aria-pressed"),"false");
      await path.evaluate(el=>el.scrollIntoView({block:"center"}));
    }
  }
];
