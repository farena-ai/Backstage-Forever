"use strict";
// Runs inside the isolated Electron tour. Gradients and partially transparent
// backgrounds are estimates, so contrast findings are for visual review.
module.exports = function inspectJournal() {
  function brightness(rgb) {
    const [r,g,b]=rgb.map(x=>x<=10 ? x/3294.6 : ((x/255+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b+.05;
  }
  const color=s=>s.match(/[\d.]+/g)?.map(Number);
  function background(el) {
    for (let p=el;p;p=p.parentElement) {
      const style=getComputedStyle(p);
      if(style.backgroundImage.includes("url(")) return null;
      const stops=style.backgroundImage.match(/rgba?\([^)]+\)/g);
      const rgb=color(stops?.at(-1) || style.backgroundColor);
      if(rgb && (rgb[3]??1)>.88) return rgb;
    }
  }
  const issue=new Set(), review=new Set();
  const label=e=>e.localName+"."+e.className+" in "+e.parentElement?.className;
  for(const e of document.querySelectorAll(".shell *")) {
    if(!e.getClientRects().length || (!e.clientWidth && !e.getBoundingClientRect().width) || e.closest(".sr-only,svg")) continue;
    if(e.localName==="img" && e.complete && !e.naturalWidth) issue.add("broken "+e.getAttribute("src"));
    // Ornamental button endcaps extend five pixels past the box. The banner painting
    // deliberately bleeds past its frame, so check its text column instead.
    if(e.matches("button,summary,.topbar,.main,.content,.ph-words,.player-section,.breadcrumb") && e.scrollWidth>e.clientWidth+(e.matches("button")?5:1))
      issue.add("overflow "+label(e)+" "+(e.scrollWidth-e.clientWidth));
    if (getComputedStyle(e).fontSize==="0px") continue;
    if(![...e.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()))continue;
    const bg=background(e), fg=color(getComputedStyle(e).color);
    if(!bg || !fg)continue;
    const ratio=brightness(bg)/brightness(fg);
    const style=getComputedStyle(e), size=parseFloat(style.fontSize);
    const large=size>=24 || (size>=18.67 && Number(style.fontWeight)>=700);
    if(Math.max(ratio,1/ratio)<(large?3:4.5)) review.add(label(e)+" "+fg.slice(0,3)+" on "+bg.slice(0,3));
  }
  const artwork=[...document.querySelectorAll(".rail nav .glyph")].map(node=>getComputedStyle(node));
  if(!matchMedia("(forced-colors:active)").matches &&
     (artwork.length!==10 || new Set(artwork.map(s=>s.backgroundPosition)).size!==10 ||
      artwork.some(s=>!s.backgroundImage.includes("journal.webp")))) issue.add("missing or duplicate navigation art");
  const rail=document.querySelector(".primary-navigation");
  if(rail && rail.scrollHeight>rail.clientHeight+2) issue.add("scrolling rail "+(rail.scrollHeight-rail.clientHeight));
  const top=document.querySelector(".topbar");
  if(top && getComputedStyle(top).position==="static") issue.add("unanchored header");
  return {faction:document.body.dataset.faction,issues:[...issue],review:[...review]};
};
