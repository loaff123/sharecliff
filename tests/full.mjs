// Exhaust all 300,001 city budgets without allocating full payment traces.
import assert from 'node:assert/strict'
import {stepping,sweep} from '../engine.mjs'
import {examples} from '../examples.mjs'
const m=examples[0].model
const t0=performance.now(),result=sweep(m)
const t1=performance.now(),observed=[]
for(let lo=m.lo;lo<=m.hi;lo+=50000){
  for(const item of stepping({...m,lo,hi:Math.min(m.hi,lo+49999)})){
    if(String(observed.at(-1)?.winners)!==String(item.winners))observed.push(item)
  }
}
const t2=performance.now()
assert.deepEqual(observed,result.bands.map(({lo,winners})=>({lo,winners})))
console.log(JSON.stringify({budgets:m.hi-m.lo+1,bands:observed.length,pieces:result.pieces.length,
  lossBoundaries:result.losses.length,departures:result.losses.reduce((n,x)=>n+x.lost.length,0),
  sweepMs:t1-t0,steppingMs:t2-t1,peakKiB:process.resourceUsage().maxRSS}))
