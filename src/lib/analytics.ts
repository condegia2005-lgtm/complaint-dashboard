// @ts-nocheck
import Papa from 'papaparse';import * as XLSX from 'xlsx';
export type Row=Record<string,any>;
export type R={id:string;date:string;m:string;q:string;type:string;ch:string;reg:string;prod:string;agent:string;status:string;rt:number;score:number;sat:boolean;eff:string};
export const REQ=['Complaint_ID','Date','Complaint_Type','Channel','Region','Product_Category','Agent_Assigned','Status','Response_Time_Days','Satisfaction_Score','Customer_Satisfied','Response_Efficiency'];
export async function load(f:File|string):Promise<Row[]>{
 if(typeof f==='string'||/\.csv$/i.test(f.name)){const t=typeof f==='string'?await (await fetch(f)).text():await f.text();return Papa.parse<Row>(t,{header:true,skipEmptyLines:true,dynamicTyping:true}).data}
 const wb=XLSX.read(await f.arrayBuffer(),{cellDates:true});return XLSX.utils.sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]])}
const ym=(v:any):string=>{if(v instanceof Date)return v.getFullYear()+'-'+String(v.getMonth()+1).padStart(2,'0');const p=String(v).split('/');if(p.length===3)return p[2]+'-'+p[0].padStart(2,'0');const d=new Date(v);return isNaN(+d)?'':ym(d)};
export function parseRows(rows:Row[]){const cols=Object.keys(rows[0]||{});const missingCols=REQ.filter(c=>!cols.includes(c));
 if(missingCols.length)return{data:[] as R[],missingCols,q:null as any,cols};
 const miss:Record<string,number>={};cols.forEach(c=>miss[c]=rows.filter(r=>r[c]==null||r[c]==='').length);
 const ids=new Set<string>();let dup=0,badDate=0,badNum=0;const data:R[]=[];
 for(const r of rows){const id=String(r.Complaint_ID);if(ids.has(id)){dup++;continue}ids.add(id);const m=ym(r.Date);if(!m){badDate++;continue}
  const rt=Number(r.Response_Time_Days),sc=Number(r.Satisfaction_Score);if(isNaN(rt)||isNaN(sc)){badNum++;continue}
  data.push({id,date:String(r.Date),m,q:'Q'+Math.ceil(+m.slice(5)/3),type:r.Complaint_Type,ch:r.Channel,reg:r.Region,prod:r.Product_Category,agent:r.Agent_Assigned,status:r.Status,rt,score:sc,sat:r.Customer_Satisfied==='Yes',eff:r.Response_Efficiency})}
 return{data,missingCols,q:{total:rows.length,used:data.length,dup,badDate,badNum,miss},cols}}
const avg=(a:number[])=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
export const stat=(r:R[])=>({n:r.length,sat:r.length?r.filter(x=>x.sat).length/r.length*100:NaN,score:avg(r.map(x=>x.score)),rt:avg(r.map(x=>x.rt))});
export function grp(rows:R[],f:(r:R)=>string){const m=new Map<string,R[]>();rows.forEach(r=>{const k=f(r);(m.get(k)||m.set(k,[]).get(k)!).push(r)});return[...m].map(([k,v])=>({k,...stat(v)})).sort((a,b)=>b.n-a.n)}
export function corr(r:R[]){const x=r.map(a=>a.rt),y=r.map(a=>a.score),mx=avg(x),my=avg(y);let s=0,a=0,b=0;x.forEach((v,i)=>{s+=(v-mx)*(y[i]-my);a+=(v-mx)**2;b+=(y[i]-my)**2});return s/Math.sqrt(a*b)}
export function insights(r:R[]){if(!r.length)return[];const o:string[]=[];const f=(n:number)=>n.toFixed(1);
 const mo=grp(r,x=>x.m).sort((a,b)=>a.k<b.k?-1:1),by=(a:any[],k:'n'|'sat'|'rt')=>({hi:a.reduce((p,c)=>c[k]>p[k]?c:p),lo:a.reduce((p,c)=>c[k]<p[k]?c:p)});
 const M=by(mo,'n');o.push(`Most complaints: ${M.hi.k} (${M.hi.n}); fewest: ${M.lo.k} (${M.lo.n}).`);
 const S=by(mo,'sat');o.push(`Satisfaction by month ranges from ${f(S.lo.sat)}% (${S.lo.k}) to ${f(S.hi.sat)}% (${S.hi.k}).`);
 const t=grp(r,x=>x.type);const T=by(t,'sat');o.push(`Lowest-satisfaction complaint type: ${T.lo.k} (${f(T.lo.sat)}%, ${T.lo.n} cases); highest: ${T.hi.k} (${f(T.hi.sat)}%).`);
 const e=r.filter(x=>x.status==='Escalated');if(e.length)o.push(`Escalated cases: ${e.length}, satisfied ${f(stat(e).sat)}%, avg response ${f(stat(e).rt)} days.`);
 const lo=r.filter(x=>x.eff==='Low');if(lo.length)o.push(`Low response-efficiency cases: ${lo.length} (${f(lo.length/r.length*100)}%), satisfied ${f(stat(lo).sat)}%.`);
 o.push(`Correlation between response time and satisfaction score: ${corr(r).toFixed(2)} (negative = slower response, lower score).`);
 const g=grp(r,x=>x.reg);const G=by(g,'sat');o.push(`Region satisfaction: highest ${G.hi.k} (${f(G.hi.sat)}%), lowest ${G.lo.k} (${f(G.lo.sat)}%).`);return o}
export function download(name:string,rows:any[]){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Papa.unparse(rows)],{type:'text/csv'}));a.download=name;a.click()}
