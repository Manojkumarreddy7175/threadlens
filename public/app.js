const $ = id => document.getElementById(id);
const example = ["I need a backpack with a padded laptop sleeve for my commute.", "How do I measure my laptop to check if it fits?"];
const rules = [
  [/laptop.*(?:sleeve|backpack)|(?:sleeve|backpack).*laptop/i,"Compare laptop backpacks by internal sleeve dimensions"],
  [/noise.cancel|noisy.*(?:train|office)|block.*noise/i,"Compare noise-isolating headphones for this setting"],
  [/batter(y|ies).*?(dead|last|drain)|power bank/i,"Compare portable chargers by capacity and output"],
  [/measure.*laptop|laptop.*fit/i,"Provide a laptop measuring guide with a fit checklist"]
];
function findings(lines) {
  const groups = new Map();
  for (const quote of new Set(lines.map(s=>s.trim()).filter(Boolean))) {
    const question = /^(?:how|why|where|when|what|can|does|is|which)\b|\?/i.test(quote);
    const need = quote.match(/\b(?:I (?:really )?(?:need|want|wish I had)|looking for|recommend(?:ations for)?|suggest)\s+(.+?)[.!?]*$/i);
    const matched = rules.find(([re])=>re.test(quote));
    if (!question && !need && !matched) continue;
    const title = matched?.[1] || (need ? "Explore " + need[1].slice(0,160) : "Answer “" + quote.slice(0,150) + "”");
    const key = title.toLowerCase();
    if (!groups.has(key)) groups.set(key,{title,type:question?"Information need":"Product suggestion",quotes:[]});
    groups.get(key).quotes.push(quote);
  }
  return [...groups.values()].sort((a,b)=>b.quotes.length-a.quotes.length);
}
function render(lines,demo=false){
  const cards=$("cards");cards.replaceChildren();$("badge").textContent=demo?"EXAMPLE":lines.length+" COMMENTS";
  const rows=findings(lines);
  if(!rows.length) cards.textContent="No clear requests found. Try a discussion containing questions or product needs.";
  for(const row of rows){const item=document.createElement("article");
    for(const [tag,value] of [["em",row.type],["strong",row.title],...row.quotes.map(q=>["blockquote",q])]){
      const el=document.createElement(tag);el.textContent=value;item.append(el);
    } cards.append(item);
  }
}
let links=false;const drafts=["",""];
function mode(value){drafts[Number(links)]=$("source").value;links=value;$("source").value=drafts[Number(value)];
$("caption").textContent=value?"Public post links · up to 4":"Comments";$("source").placeholder=value?"One Reddit, YouTube, TikTok or Instagram post URL per line":"Paste one comment per line…";
$("paste").setAttribute("aria-pressed",String(!value));$("live").setAttribute("aria-pressed",String(value));$("status").textContent="";}
$("paste").onclick=()=>mode(false);$("live").onclick=()=>mode(true);
document.querySelector("#import form").onsubmit=async event=>{event.preventDefault();const buttons=document.querySelectorAll("button");buttons.forEach(b=>b.disabled=true);
try{let lines=$("source").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!lines.length)throw Error("Enter at least one comment or link.");
let note="";if(links){if(lines.length>4)throw Error("Use up to four post links per analysis.");$("status").textContent="Reading public comments…";
const results=await Promise.allSettled(lines.map(async url=>{const r=await fetch("/comments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});const data=await r.json();if(!r.ok)throw Error(data.error);return data;}));
lines=results.flatMap(r=>r.status==="fulfilled"?r.value:[]);note=results.filter(r=>r.status==="rejected").map(r=>r.reason.message).join(" ");if(!lines.length)throw Error(note||"No public comments were returned.");}
render(lines);$("status").textContent=note||"Analysis complete.";}catch(e){$("cards").textContent="Analysis could not be completed.";$("badge").textContent="NO RESULTS";$("status").textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}};
render(example,true);
const canvas=document.querySelector("canvas");
function draw(){const w=canvas.clientWidth,h=canvas.clientHeight,k=devicePixelRatio;canvas.width=w*k;canvas.height=h*k;const c=canvas.getContext("2d");c.scale(k,h*k/h);c.translate(w*.55,h*.5);c.rotate(-.32);
for(let j=0;j<92;j++){const u=j/91;c.beginPath();for(let i=0;i<=256;i++){const t=i*Math.PI/128;
const x=w*(.24*Math.cos(t)+.12*Math.cos(2*t+u*3))+(u-.5)*w*.19;
const y=h*(.38*Math.sin(t)+.14*Math.sin(3*t+u*4));i?c.lineTo(x,y):c.moveTo(x,y);}
c.strokeStyle="hsla("+ (80+u*45)+",68%,"+(74-u*16)+"%,.70)";c.lineWidth=.9;c.stroke();}}
new ResizeObserver(draw).observe(canvas);

