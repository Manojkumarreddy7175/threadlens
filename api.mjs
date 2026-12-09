import {monidInput} from "./research.mjs";
export async function comments(request,env={}) {
 try {
  const token=env.MONID_API_KEY ? "Bearer "+env.MONID_API_KEY : "";
  if(!token?.startsWith("Bearer ") || token.length>1024) return Response.json({error:"Live import is unavailable until the operator configures Monid."},{status:503});
  const {url}=await request.json();const post=new URL(url);const host=post.hostname.replace(/^(www\.|m\.)/,"");
  const sources={
   "reddit.com":["reddit",post.pathname.match(/\/comments\/([a-z0-9]+)/i)?.[1]],
   "youtube.com":["youtube",post.searchParams.get("v")||post.pathname.match(/\/shorts\/([\w-]+)/)?.[1]],
   "youtu.be":["youtube",post.pathname.slice(1)],
   "tiktok.com":["tiktok",post.pathname.match(/\/video\/(\d+)/)?.[1]],
   "instagram.com":["instagram",post.pathname.match(/\/(?:p|reel)\/([\w-]+)/)?.[1]]
  };
  const [platform,id]=sources[host]||[];
  if(post.protocol!=="https:"||!id||!/^[-\w]{1,100}$/.test(id))throw Error("Use a full HTTPS link to a supported public post.");
  const endpoint={provider:"sft",endpoint:"/free/"+platform+"/comments"};
  async function call(route,data){const res=await fetch("https://api.monid.ai/v1/"+route,{method:"POST",headers:{Authorization:token,"Content-Type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(35000)});
   if(!res.ok)throw Error("Monid returned HTTP "+res.status+" for "+platform+". Check the key, public post and remaining quota.");return res.json();}
  const spec=await call("inspect",endpoint);
  if(Number(spec.price?.amount?.value)!==0)throw Error("A free endpoint is currently unavailable.");
  const input=monidInput(spec.input,{id,url:post.href},endpoint.endpoint);
  const run=await call("run",{...endpoint,input,maxCost:0});if(run.status!=="COMPLETED")throw Error("Monid run status: "+run.status);
  const lines=new Set();function visit(v){if(!v||typeof v!=="object"||lines.size>=50)return;
   const t=v.comment_text??v.text??v.body??v.content??v.textDisplay;if(typeof t==="string" && t.trim())lines.add(t.slice(0,2000));
   for(const [k,item] of Object.entries(v))if(!/author|user|profile|caption/i.test(k))visit(item);
  }visit(run.output);return Response.json([...lines],{headers:{"Cache-Control":"no-store"}});
 }catch(e){return Response.json({error:e.message},{status:400,headers:{"Cache-Control":"no-store"}});}
}

