// All wallets share a denominator D. At the start of a certified interval
// each numerator is value + slope * (budget - start). No floating decisions.
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const fields=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k))
export const MAX_WORK=8000000, MAX_PIECES=12000
export function prepare(m){
  check(fields(m,['lo','hi','projects','groups']),'model')
  const {lo,hi,projects,groups}=m
  check(integer(lo,0,1e9)&&integer(hi,lo,1e9),'range')
  check(Array.isArray(projects)&&integer(projects.length,1,16),'projects')
  check(Array.isArray(groups)&&integer(groups.length,1,512),'groups')
  const names=new Set()
  const items=projects.map((p,i)=>{
    check(fields(p,['name','cost'])&&integer(p.cost,1,1e9),'cost')
    check(typeof p.name==='string'&&p.name.trim()===p.name&&p.name.length>=1&&p.name.length<=50&&
      !/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u.test(p.name),'name')
    const key=p.name.normalize('NFKC').toLowerCase()
    check(!names.has(key),'duplicate');names.add(key)
    return {i,cost:BigInt(p.cost),support:[],votes:0}
  })
  let total=0
  const weights=groups.map((g,j)=>{
    check(fields(g,['count','approve'])&&integer(g.count,1,1e6)&&(total+=g.count)<=1e6,'count')
    check(Array.isArray(g.approve)&&g.approve.length<=items.length&&new Set(g.approve).size===g.approve.length,'ballot')
    for(const i of g.approve){
      check(integer(i,0,items.length-1),'ballot')
      items[i].support.push(j);items[i].votes+=g.count
    }
    return BigInt(g.count)
  })
  return {items,total,weights,lo,hi}
}
function ratio(n,d){
  let a=n,b=d
  while(b){const next=a%b;a=b;b=next}
  return (n/a)+'/'+(d/a)
}
function priority(p,q){
  return p.cost!==q.cost?p.cost<q.cost:p.votes!==q.votes?p.votes>q.votes:p.i<q.i
}
// Compare cap/cost by cross multiplication. Smaller wins.
function relative(a,b){
  return [b.p.cost*b.k,a.p.cost*a.k]
}
function precedes(a,b){
  const [x,y]=relative(a,b),diff=a.cap*x-b.cap*y
  return diff===0n?priority(a.p,b.p):diff<0n
}
function run(ctx,start,details,meter){
  const {items,total,weights}=ctx
  const extending=!!meter
  let end=extending?ctx.hi:start
  // Require value + slope * delta >= 0 (or > 0 for a strict decision).
  function keep(value,slope,strict=false){
    const allowance=strict?value-1n:value
    check(allowance>=0n,'invariant')
    if(slope<0n&&allowance< -slope*BigInt(end-start))
      end=start+Number(allowance/(-slope))
  }
  let D=BigInt(total),left=items.slice()
  const cash=weights.map(()=>BigInt(start)),rate=weights.map(()=>1n)
  const order=[],steps=[]
  let spent=0,stop=[]
  function price(p){
    const goal=p.cost*D
    let sum=0n,slope=0n
    for(const j of p.support){
      sum+=cash[j]*weights[j]
      if(extending)slope+=rate[j]*weights[j]
    }
    if(sum<goal){
      if(extending)keep(goal-sum,-slope,true)
      return {p,sum}
    }
    const supporters=[...p.support].sort((a,b)=>cash[a]<cash[b]?-1:cash[a]>cash[b]?1:0)
    let cap=goal,change=0n,k=BigInt(p.votes),cut=0
    for(const j of supporters){
      if(cash[j]*k>=cap)break
      k-=weights[j];cap-=cash[j]*weights[j]
      if(extending)change-=rate[j]*weights[j]
      cut++
    }
    check(k>0n&&cap>0n,'price')
    // Only the final partition has to stay valid. Relative order inside
    // either group is immaterial, including equality at the cap.
    if(extending)for(let i=0;i<supporters.length;i++){
      const j=supporters[i],v=cash[j]*k-cap,s=rate[j]*k-change
      if(i<cut)keep(-v,-s)
      else keep(v,s)
    }
    return {p,cap,change,k,sum}
  }
  while(left.length){
    if(extending){
      meter.work+=left.reduce((s,p)=>s+1+p.support.length,weights.length)
      check(meter.work<=MAX_WORK,'work')
    }
    const priced=left.map(price)
    const info=details?priced.map(({p,sum,cap,k})=>({
      id:p.i,available:ratio(sum,D),cap:cap?ratio(cap,k*D):null,
      effective:cap?ratio(p.cost*k*D,cap):null
    })):null
    const candidates=priced.filter(v=>v.cap!==undefined)
    if(!candidates.length){if(details)stop=info;break}
    const best=candidates.reduce((a,b)=>precedes(a,b)?a:b)
    const {p,cap,k,change}=best
    if(extending)for(const alt of candidates){
      if(alt===best)continue
      const [x,y]=relative(alt,best)
      keep(alt.cap*x-cap*y,alt.change*x-change*y,!priority(p,alt.p))
    }
    const payments=details?weights.map(()=>'0/1'):null
    const capText=details?ratio(cap,D*k):null
    for(let j=0;j<cash.length;j++){
      cash[j]*=k
      if(extending)rate[j]*=k
    }
    let paid=0n
    for(const j of p.support){
      const low=cash[j]<cap
      const payment=low?cash[j]:cap
      paid+=weights[j]*payment
      cash[j]-=payment
      if(extending)rate[j]=low?0n:rate[j]-change
      if(details)payments[j]=ratio(payment,D*k)
    }
    D*=k
    check(paid===p.cost*D,'conservation')
    spent+=Number(p.cost)
    order.push(p.i)
    if(details)steps.push({winner:p.i,cap:capText,payments,options:info})
    left=left.filter(v=>v!==p)
  }
  return {order,steps,spent,end,stop}
}
export function point(model,budget){
  const ctx=prepare(model)
  check(integer(budget,ctx.lo,ctx.hi),'budget')
  const {order,steps,spent,stop}=run(ctx,budget,true)
  return {budget,order,steps,spent,stop}
}
export function sweep(m){
  const ctx=prepare(m),bands=[],pieces=[],meter={work:0}
  for(let lo=m.lo;lo<=m.hi;){
    check(pieces.length<MAX_PIECES,'work')
    const {order,end,spent}=run(ctx,lo,false,meter)
    const winners=order.slice().sort((a,b)=>a-b)
    pieces.push({lo,hi:end,order})
    const prev=bands.at(-1)
    if(prev&&String(prev.winners)===String(winners))prev.hi=end
    else bands.push({lo,hi:end,winners,spent})
    lo=end+1
  }
  const losses=[]
  for(let i=1;i<bands.length;i++){
    const old=bands[i-1].winners,now=bands[i].winners
    const lost=old.filter(j=>!now.includes(j))
    if(lost.length)losses.push({at:bands[i].lo,lost,added:now.filter(j=>!old.includes(j))})
  }
  return {bands,pieces,losses,work:meter.work,voters:ctx.total,approvals:ctx.items.map(p=>p.votes)}
}
// Point-by-point baseline with identical price and tie logic.
export function stepping(m,stride=1){
  const ctx=prepare(m),out=[]
  check(integer(stride,1,1e9)&&Math.floor((m.hi-m.lo)/stride)<=100000,'stride')
  for(let b=m.lo;b<=m.hi;b+=stride){
    const {order}=run(ctx,b,false)
    const winners=order.sort((a,b)=>a-b)
    if(!out.length||String(out.at(-1).winners)!==String(winners))out.push({lo:b,winners})
  }
  return out
}
