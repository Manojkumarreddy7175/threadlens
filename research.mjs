import {localQuery} from "./regions.mjs";
const networks = ["youtube", "reddit"];
const titles = {youtube:"YouTube", reddit:"Reddit"};
export const json = (value,status=200) => Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
const tokens = text => text.toLowerCase().match(/[\p{L}\d]+/gu) || [];
const money = (s,k) => Number(s.replaceAll(",","")) * (k ? 1000 : 1);
export function objects(value, found=[]) {
  if(value && typeof value==="object"){
    if(!Array.isArray(value)) found.push(value);
    for(const child of Object.values(value)) objects(child,found);
  }
  return found;
}
export function searchTerm(question){
  return question.replace(/^(?:(?:let.s say\s+)?i (?:want|need)(?: to buy)?\s+|(?:what|which)(?: is| are)? (?:the )?)/i,"")
    .replace(/\b(?:should i (?:buy|get)|would you recommend|please)\b/gi,"").replace(/[?]/g,"").trim() || question;
}
export const monidTimeoutMs=()=>{const seconds=Number(process.env.MONID_TIMEOUT_SECONDS);return Number.isFinite(seconds)&&seconds>0?seconds*1000:30000;};
async function monid(route,data,token){
  const r=await fetch("https://api.monid.ai/v1/"+route,{method:"POST",headers:{"Content-Type":"application/json",Authorization:token},body:JSON.stringify(data),signal:AbortSignal.timeout(monidTimeoutMs())});
  if(!r.ok)throw Object.assign(new Error(r.status===401||r.status===403?"Monid rejected the key.":r.status===429?"Monid’s quota has been reached.":r.status===404?"No public results were available.":"Monid returned HTTP "+r.status+"."),{status:r.status});
  return r.json();
}
export function monidInput(layout,values,path){
  const input={};
  for(const section of ["body","queryParams","pathParams"]){
    const schema=layout?.[section];
    if(!schema)continue;
    const args={};
    for(const [field,property] of Object.entries(schema.properties||{})){
      const name=field.toLowerCase().replaceAll("_","");
      const description=String(property.description||"");
      const required=schema.required?.includes(field);
      let value;
      if(property.const!==undefined)value=property.const;
      else if(values.query && /^(query|q|keywords?|search(query|term)?|term)$/.test(name))value=values.query;
      else if(values.url && (/url|link/.test(name)||property.format==="uri"||/\b(URL|link|permalink)\b/i.test(description)))value=values.url;
      else if(values.id && (/^(v|id|video|post|shortcode|awemeid|videoid|postid|target|identifier|reference|ref|input|query|q)$/.test(name)||/\b(video|post) (id|identifier)\b/i.test(description)))value=values.id;
      else if(required && property.default!==undefined)value=property.default;
      else if(required && property.enum?.length===1)value=property.enum[0];
      else if(required && /^(limit|count|maxresults|maxcomments|pagesize)$/.test(name))value=Math.max(property.minimum??1,Math.min(property.maximum??50,50));
      else if(required)throw Error("Monid’s "+path+" schema requires an unmapped field (“"+field+"”).");
      if(value!==undefined)args[field]=value;
    }
    if(Object.keys(args).length)input[section]=args;
  }
  if(!Object.keys(input).length)throw Error("Monid did not return a usable input schema for "+path+".");
  return input;
}
export async function endpoint(network,action,token){
  const tool={provider:"sft",endpoint:"/free/"+network+"/"+action};
  const spec=await monid("inspect",tool,token);
  return async values=>{
    const input=monidInput(spec.input,values,tool.endpoint);
    const run=await monid("run",{...tool,input,maxCost:0},token);
    if(run.status!=="COMPLETED")throw Error("Monid returned "+run.status+".");
    return run.output;
  };
}
export function discussions(network,data){
  const posts=new Map();
  for(const item of objects(data)){
    if(typeof item.title!=="string"||!item.id)continue;
    const id=String(item.id).replace(/^t3_/,"");
    if(!/^[\w-]{1,100}$/.test(id))continue;
    const url=network==="youtube"?"https://www.youtube.com/watch?v="+id:"https://www.reddit.com/comments/"+id+"/";
    posts.set(id,{id,url,title:item.title,network});
    if(posts.size===3)break;
  }
  return [...posts.values()];
}
async function gather(network,query,token,region){
  const search=await endpoint(network,"search",token);
  const terms=[query];
  if(network==="reddit"){
    const amount=query.match(/(?:under|below|within|budget(?: of)?|up to)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?/i);
    const category=query.match(/\b(phone|smartphone|mobile|laptop|headphones?|earbuds?|tablet|monitor|camera|keyboard)s?\b/i);
    if(category && amount){
      const n=money(amount[1],amount[2]);
      terms.unshift(category[1].toLowerCase()+" "+(n>=1000?n/1000+"k":n));
    }else{
      const brief=query.split(/\s+/).filter(w=>! /^(?:i|a|the|can|you|please|me|which|should|with|and|for|buy|suggest|recommend)$/i.test(w)).slice(0,4).join(" ");
      if(brief)terms.push(brief);
    }
  }
  let posts=[];
  for(const term of new Set(terms)){
    try{posts=discussions(network,await search({query:localQuery(term,region)}));}
    catch(error){if(error.status!==404 && !(network==="reddit" && error.name==="TimeoutError" && term!==terms.at(-1)))throw error;}
    if(posts.length)break;
  }
  if(!posts.length)return {sources:[],warnings:[titles[network]+": no matching discussions."]};
  const read=await endpoint(network,"comments",token);
  const reports=await Promise.allSettled(posts.map(async post=>{
    const output=await read(post);
    const comments=objects(output).filter(x=>typeof x.text==="string"&&(x.id||x.author||x.postedAt)).map(x=>x.text.trim().slice(0,1400)).filter(Boolean);
    return {...post,comments:[...new Set(comments)].slice(0,50)};
  }));
  return {sources:reports.flatMap(r=>r.status==="fulfilled"?[r.value]:[]),warnings:reports.flatMap((r,i)=>r.status==="rejected"?[titles[network]+" · "+posts[i].title+" — "+r.reason.message]:[])};
}
const phone=/\b(?:(?:Samsung\s+)?Galaxy\s+[ASZMF]\s?\d+[A-Za-z]*|(?:Samsung\s+)?[AS]\d{2}|(?:Google\s+)?Pixel\s+\d+[a-z]?|(?:Apple\s+)?iPhone\s+\d+[a-z]?|OnePlus\s+(?:Nord\s+(?:CE\s+)?|Ace\s+)?\d+[a-z]?|(?:Redmi|Xiaomi|Poco|iQOO|Realme|Vivo|Oppo|Motorola|Moto|Honor|Infinix|Nothing|CMF)\s+(?:(?:Note|Edge|Phone|GT|Neo|Reno|Find|Magic|Zero)\s*){0,2}[A-Z]?\s?\(?\d+\)?[a-z]?)(?:\s+(?:Pro(?:\s+Max)?|Ultra|Plus|FE|Fusion|Turbo|Lite|Mini))?\b/gi;
const general=/\b(?:AirPods(?: Pro| Max)?(?: \d+)?|(?:Sony )?WH-?1000XM\d|(?:Bose )?QuietComfort(?: Ultra| \d+)?|(?:Sennheiser )?Momentum \d|(?:Apple )?MacBook (?:Air|Pro)(?: M\d)?|ThinkPad [A-Z]\d+|Steam Deck(?: OLED)?)\b|\b(?:[A-Z][\w-]+\s+){1,3}(?:[A-Z]{1,5}[- ]?\d+[\w-]*|\d+[\w-]*)(?:\s+(?:Pro|Max|Plus|Ultra))?\b/g;
const positive=/\b(recommend|love|excellent|best|great|better|solid|worth|reliable|happy|buy|smooth|good|lasts|prefer|amazing|top notch|go for)\b/i;
const negative=/\b(avoid|regret|disappoint\w*|overheat\w*|unreliable|terrible|poor|bad|worse|lags?|drains?|issues?|hate|not worth|never (?:buy|recommend)|would not recommend|do not (?:buy|recommend)|wouldn.t recommend|don.t (?:buy|recommend)|not (?:good|great))\b/i;
const traits=[["battery life",/battery|charge|screen.on time/i],["camera quality",/camera|photo|video quality/i],["performance",/performance|gaming|smooth|lag|fast/i],["software support",/updates?|software|bloatware/i],["temperature",/heat|thermal|hot/i],["value",/value|worth|expensive|cheap/i],["comfort",/comfort|fit|lightweight/i]];
export function summarize(question,sources){
  const budget=question.match(/(?:under|below|within|up to|budget(?: of)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?/i);
  const cap=budget?money(budget[1],budget[2]):null;
  const isPhone=/phone|mobile|android|handset/i.test(question);
  const keywords=tokens(question).filter(x=>x.length>3&&!["under","should","which","about","would","please","recommend","information","want","best"].includes(x));
  const candidates=new Map(), tips=[],seen=new Set();
  for(const s of sources)for(const quote of s.comments){
    if(seen.has(quote.toLowerCase()))continue;seen.add(quote.toLowerCase());
    if(quote.endsWith("?"))continue;
    const matches=[...quote.matchAll(isPhone?phone:general)];
    if(!matches.length){const score=keywords.filter(x=>quote.toLowerCase().includes(x)).length;if(score&&quote.length>35)tips.push({quote,url:s.url,network:s.network,score});continue;}
    for(const sentence of quote.split(/(?<=[.!?])\s+|\s+(?:but|whereas)\s+(?=[A-Z])/)){
      const names=[...new Set([...sentence.matchAll(isPhone?phone:general)].map(m=>m[0].trim()))];
      if(names.length!==1)continue;
      const name=names[0].replace(/^(?:Google |Apple |Samsung (?=Galaxy))/i,"");
      const key=name.toLowerCase();const entry=candidates.get(key)||{name,evidence:[],prices:[]};
      const tone=negative.test(sentence)?"Concern":positive.test(sentence)?"Support":"Observation";
      entry.evidence.push({quote:sentence,url:s.url,network:s.network,tone});
      const resale=/\b(?:sold|resold|resale|trade[ -]?in|exchange|cashback|discount|off|emi|installment)\b/i.test(sentence);
      if(!resale)for(const m of sentence.matchAll(/(?:₹|\bINR\s*|\bRs\.?\s*)(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/gi))entry.prices.push(money(m[1],m[2]));
      if(cap && !resale)for(const m of sentence.matchAll(/\b(?:at|for|costs?|priced at|paid|around|at the price of)\s+(\d+(?:\.\d+)?)\s*k\b/gi))entry.prices.push(money(m[1],true));
      candidates.set(key,entry);
    }
  }
  const picks=[...candidates.values()].map(c=>{
    const pro=c.evidence.filter(e=>e.tone==="Support"),con=c.evidence.filter(e=>e.tone==="Concern");
    const features=list=>traits.filter(([,rx])=>list.some(e=>rx.test(e.quote))).map(([name])=>name).slice(0,3).join(", ");
    const cost=cap&&c.prices.length?(Math.max(...c.prices)<cap?"Within budget in comments":Math.min(...c.prices)>=cap?"Outside budget in comments":"Mixed price reports"):"Price unverified";
    const agreement=new Set(pro.map(e=>e.network)).size;
    const fit=traits.filter(([,rx])=>rx.test(question)&&pro.some(e=>rx.test(e.quote))).length;
    return {name:c.name,cost,price:c.prices[0],support:pro.length,concerns:con.length,agreement,fit,score:pro.length-con.length,
      summary:(pro.length?"Positive mentions"+(features(pro)?" discuss "+features(pro):" appear in the discussion")+". ":"")+(con.length?"Commenters also report concerns"+(features(con)?" about "+features(con):"")+".":""),
      evidence:[...pro.slice(0,2),...con.slice(0,2),...c.evidence.filter(e=>e.tone==="Observation").slice(0,1)]};
  }).filter(p=>p.support>0&&p.score>0&&p.cost!=="Outside budget in comments").sort((a,b)=>Number(b.cost==="Within budget in comments")-Number(a.cost==="Within budget in comments")||b.fit-a.fit||b.agreement-a.agreement||b.score-a.score).slice(0,3);
  return {picks,tips:tips.sort((a,b)=>b.score-a.score).slice(0,4),cap,count:seen.size};
}
export async function research(request,env={}){
  try{
    const {question}=await request.json();
    if(typeof question!=="string"||question.trim().length<5||question.length>400)return json({error:"Enter a question between 5 and 400 characters."},400);
    const token="Bearer "+(env.MONID_API_KEY || "");
    if(!/^Bearer \S{6,512}$/.test(token))return json({error:"Live research is unavailable until the operator configures Monid."},503);
    let query=searchTerm(question);
    if((!env.YOUTUBE_REGION_CODE||env.YOUTUBE_REGION_CODE==="IN") && /\b\d+(?:\.\d+)?k\b/i.test(query)&&!/[£€$₹]|\b(?:USD|GBP|EUR|INR)\b/i.test(query))query+=" INR India";
    const result=await Promise.allSettled(networks.map(n=>gather(n,query,token,env.YOUTUBE_REGION_CODE)));
    const sources=[],warnings=[];
    result.forEach((r,i)=>{if(r.status==="fulfilled"){sources.push(...r.value.sources);warnings.push(...r.value.warnings);}else warnings.push(titles[networks[i]]+" — "+r.reason.message);});
    if(!sources.length)return json({error:warnings.join(" "),needsKey:warnings.some(x=>x.includes("key"))},502);
    return json({...summarize(question,sources),sources:sources.map(({comments,...s})=>({...s,count:comments.length})),warnings,query,region:env.YOUTUBE_REGION_CODE});
  }catch{return json({error:"The research request could not be completed. Please try again."},400);}
}

