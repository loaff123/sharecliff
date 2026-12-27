// Check an interval proof without using the sweep, its bounds or its prices.
// The public validator and size limits are shared. At each round, solve
// prices from scratch at BOTH ends by removing all short wallets together.
import {prepare,MAX_PIECES,MAX_WORK} from './engine.mjs'
const insist=b=>{if(!b)throw Error('proof')}
const shape=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))

function same(a,b){
  return Array.isArray(a)&&a.length===b.length&&b.every((n,i)=>a[i]===n)
}
function endpoints(ctx,piece,meter){
  const {items,total,weights}=ctx
  const state=[piece.lo,piece.hi].map(b=>({
    d:BigInt(total),cash:weights.map(()=>BigInt(b))
  }))
  function quote({d,cash},p){
    let remaining=p.cost*d,active=p.support.slice()
    while(active.length){
      meter.scans+=active.length
      if(meter.scans>MAX_WORK*32)throw Error('work')
      const count=active.reduce((s,j)=>s+weights[j],0n)
      const low=active.filter(j=>cash[j]*count<remaining)
      if(!low.length)return {n:remaining,k:count}
      const discard=new Set(low)
      for(const j of low)remaining-=cash[j]*weights[j]
      active=active.filter(j=>!discard.has(j))
    }
    return null
  }
  function win(a,b){
    const delta=a.item.cost*a.q.k*b.q.n-b.item.cost*b.q.k*a.q.n
    if(delta!==0n)return delta>0n
    if(a.item.cost!==b.item.cost)return a.item.cost<b.item.cost
    if(a.item.votes!==b.item.votes)return a.item.votes>b.item.votes
    return a.item.i<b.item.i
  }
  const done=new Set()
  for(let r=0;r<=piece.order.length;r++){
    if(done.size===items.length){insist(r===piece.order.length);return}
    const best=[null,null]
    meter.work+=weights.length
    for(const item of items){
      if(done.has(item.i))continue
      meter.work+=1+item.support.length
      if(meter.work>MAX_WORK)throw Error('work')
      const qs=state.map(s=>quote(s,item))
      insist(!!qs[0]===!!qs[1])
      if(!qs[0])continue
      // A wallet may equal the cap at either end. No strictly short
      // wallet may end strictly above it or vice versa.
      let common=false
      for(const j of item.support){
        const a=state[0].cash[j]*qs[0].k-qs[0].n
        const b=state[1].cash[j]*qs[1].k-qs[1].n
        insist(!((a<0n&&b>0n)||(a>0n&&b<0n)))
        if(a>=0n&&b>=0n)common=true
      }
      insist(common)
      for(let t=0;t<2;t++){
        const candidate={item,q:qs[t]}
        if(!best[t]||win(candidate,best[t]))best[t]=candidate
      }
    }
    if(r===piece.order.length){insist(!best[0]&&!best[1]);return}
    const winner=piece.order[r]
    for(let t=0;t<2;t++){
      insist(best[t]?.item.i===winner)
      const {item,q:{n,k}}=best[t],s=state[t]
      s.cash=s.cash.map(v=>v*k)
      s.d*=k
      let charge=0n
      for(const j of item.support){
        const paid=s.cash[j]<n?s.cash[j]:n
        s.cash[j]-=paid
        charge+=paid*weights[j]
      }
      insist(charge===item.cost*s.d)
    }
    done.add(winner)
  }
}

export function verify(proof){
  insist(shape(proof,['format','model','budget','bands','pieces'])&&proof.format==='sharecliff/1')
  const {model,budget,bands,pieces}=proof
  const ctx=prepare(model),meter={work:0,scans:0}
  insist(Number.isSafeInteger(budget)&&budget>=ctx.lo&&budget<=ctx.hi)
  insist(Array.isArray(pieces)&&pieces.length>0&&pieces.length<=MAX_PIECES)
  insist(Array.isArray(bands)&&bands.length<=pieces.length)
  const merged=[]
  let next=ctx.lo
  for(const p of pieces){
    insist(shape(p,['lo','hi','order'])&&p.lo===next&&Number.isSafeInteger(p.hi)&&p.hi>=p.lo&&p.hi<=ctx.hi)
    insist(Array.isArray(p.order)&&p.order.length<=ctx.items.length&&p.order.every(i=>Number.isInteger(i)&&i>=0&&i<ctx.items.length))
    endpoints(ctx,p,meter)
    next=p.hi+1
    const winners=p.order.slice().sort((a,b)=>a-b)
    const last=merged.at(-1)
    if(last&&same(last.winners,winners))last.hi=p.hi
    else merged.push({lo:p.lo,hi:p.hi,winners,spent:winners.reduce((s,j)=>s+model.projects[j].cost,0)})
  }
  insist(next===ctx.hi+1&&bands.length===merged.length)
  for(const [i,b] of bands.entries()){
    const ref=merged[i]
    insist(shape(b,['lo','hi','winners','spent'])&&b.lo===ref.lo&&b.hi===ref.hi&&same(b.winners,ref.winners)&&b.spent===ref.spent)
  }
  return {verified:true,budgets:next-ctx.lo,intervals:merged.length,pieces:pieces.length}
}
