const question=document.getElementById("question"),report=document.getElementById("report"),progress=document.getElementById("progress");
for(const button of document.querySelectorAll("[data-example]"))button.onclick=()=>{question.value=button.dataset.example;question.focus();};
function element(parent,tag,text){const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;}
function link(parent,item){const a=element(parent,"a",item.title||("Read on "+(item.network==="reddit"?"Reddit":"YouTube")));a.href=item.url;a.target="_blank";a.rel="noreferrer";}
function renderReport(data){
 report.replaceChildren();report.hidden=false;
 element(report,"h3","Community findings");
 element(report,"p",data.count+" distinct comments across "+data.sources.filter(s=>s.count).length+" discussions. Search: "+data.query).className="flag";
 for(const network of ["youtube","reddit"]){
   const rows=data.sources.filter(s=>s.network===network && s.count>0);
   const label=network==="youtube"?"YouTube":"Reddit";
   const warning=data.warnings.find(w=>w.startsWith(label));
   const coverage=rows.length?rows.reduce((total,s)=>total+s.count,0)+" comments from "+rows.length+" discussion"+(rows.length===1?"":"s"):warning?.toLowerCase().includes("timeout")?"request timed out":"no comments retrieved";
   element(report,"p",label+" · "+coverage).className="flag";
 }
 if(data.picks.length){for(const [i,pick] of data.picks.entries()){
  const card=element(report,"article","");element(card,"em",pick.support===1?"Single positive mention":i===0?(data.cap&&pick.cost!=="Within budget in comments"?"Leading candidate · check the price":"Leading recommendation"):"Also worth comparing");
  element(card,"strong",pick.name);element(card,"p",pick.summary);
  element(card,"p",pick.support+" supportive · "+pick.concerns+" critical · "+pick.cost+(pick.price?" (reported ₹"+pick.price.toLocaleString("en-IN")+")":"")).className="flag";
  const evidence=element(card,"details","");element(evidence,"summary","Read supporting comments");
  for(const e of pick.evidence){element(evidence,"blockquote",e.quote);link(evidence,e);}
 }}else element(report,"p","The sampled comments don’t support a clear product pick. Try narrowing the question to a product family or a feature.");
 if(data.tips.length){element(report,"h4","Relevant comments");for(const t of data.tips){element(report,"blockquote",t.quote);link(report,t);}}
 if(data.cap)element(report,"p","Budget checks use prices explicitly quoted by commenters. Confirm the current selling price before buying.").className="flag";
 const sources=element(report,"details","");element(sources,"summary","Discussions searched");for(const s of data.sources){const p=element(sources,"p","");link(p,s);element(p,"span"," · "+s.count+" comments");}
 for(const w of data.warnings)element(report,"p",w).className="flag";
}
document.getElementById("research").onsubmit=async e=>{
 e.preventDefault();const go=document.getElementById("go");
 go.disabled=true;report.hidden=true;progress.textContent="Searching Reddit and YouTube, then reading comments…";
 try{const headers={"Content-Type":"application/json"};
 const response=await fetch("/research",{method:"POST",headers,body:JSON.stringify({question:question.value.trim()})});const data=await response.json();
 if(!response.ok){throw Error(data.error||"Research could not be completed.");}
 renderReport(data);progress.textContent="Research complete.";report.scrollIntoView({block:"start"});
 }catch(err){progress.textContent=err.message;}finally{go.disabled=false;}
};
