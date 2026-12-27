import assert from 'node:assert/strict'
import {sweep,point,stepping} from '../engine.mjs'
import {report} from '../report.mjs'
import {verify} from '../audit.mjs'
import {examples} from '../examples.mjs'
import bad from './invalid.json' with {type:'json'}

const [city,unit,tie]=examples.map(v=>v.model)
const out=sweep(city)
assert.deepEqual(out.approvals,[6754,6603,5989,5725,5075,4958])
assert.equal(out.voters,10081)
assert.equal(out.bands.length,14)
assert.deepEqual(out.losses.map(l=>l.at),[26414,55376,68064,70669,80674,112642])
assert.deepEqual(point(city,70668).order,[0,3])
assert.deepEqual(point(city,70669).order,[0,4])
assert.deepEqual(point(unit,128).order.slice().sort(),[0,1,3])
assert.deepEqual(point(unit,129).order.slice().sort(),[1,2,3])
assert.deepEqual(point(unit,130).order.slice().sort(),[0,1,3])
assert.equal(point(tie,40).order[0],0)
for(const {model,budget} of examples){
  const proof=report(model,budget)
  assert.equal(verify(JSON.parse(JSON.stringify(proof))).budgets,model.hi-model.lo+1)
  for(const part of proof.pieces)for(const b of [part.lo,part.hi]){
    assert.deepEqual(point(model,b).order,part.order)
  }
}
for(const m of [bad,null,{...tie,hi:1e9+1},{...tie,lo:-1},{...tie,groups:[]},
 {...tie,projects:[{name:'A',cost:2},{name:'a',cost:4}]},{...tie,groups:[{count:1e6+1,approve:[]}]},
 {...tie,groups:[{count:1,approve:[3]}]},{...tie,groups:[{count:1,approve:null}]},
 {...tie,groups:[{count:1,approve:[0],id:1}]},{...tie,projects:[{name:'A',cost:0}]}])
 assert.throws(()=>sweep(m))
assert.throws(()=>point(tie,1.1))
assert.throws(()=>stepping(city))
const huge={lo:1e9-10,hi:1e9,projects:[{name:'One',cost:1e9}],groups:[{count:1e6,approve:[0]}]}
assert.equal(point(huge,1e9).steps[0].cap,'1000/1')
assert.equal(sweep(huge).bands.length,2)
assert(verify(report(huge)).verified)
const proof=report(unit)
for(const mutate of [
 p=>p.pieces.shift(),p=>p.pieces[0].hi++,p=>p.pieces[0].order.push(0),p=>p.bands.pop(),
 p=>p.bands[1].spent++,p=>p.bands[1].winners.reverse().push(0),p=>p.budget=-1,
 p=>p.pieces.at(-1).order.reverse(),p=>p.format='other'
]){
  const t=structuredClone(proof)
  mutate(t);assert.throws(()=>verify(t))
}
// Even agreeing endpoint SETS do not certify a constant interval.
const forged=report({...unit,lo:128,hi:130})
forged.pieces=[{lo:128,hi:130,order:point(unit,128).order}]
forged.bands=[{...forged.bands[0],hi:130}]
assert.throws(()=>verify(forged))
console.log('Projection, tie order, single-unit reversal, integer limits, invalid inputs and 10 forged reports checked')
const {parseExact}=await import('../io.mjs')
for(const raw of ['{"cost":1000000000.00000001}','[1e-999]','{"lo":1,"lo":2}','{"lo":1,"l\\u006f":3}'])
  assert.throws(()=>parseExact(raw))
assert.deepEqual(parseExact('{"name":"E.3-e-\\\"two"}'),{name:'E.3-e-"two'})
const hidden=report({...city,lo:64743,hi:80673})
assert.deepEqual(hidden.pieces[0].order,hidden.pieces.at(-1).order)
hidden.pieces=[{...hidden.pieces[0],hi:80673}]
hidden.bands=[{...hidden.bands[0],hi:80673}]
assert.throws(()=>verify(hidden))
console.log('Unrounded integers, unique fields and equal-endpoint hidden reversal checked')
assert.throws(()=>parseExact('['.repeat(100000)),/depth/)
assert.throws(()=>parseExact('"unclosed'),/string/)
for(const name of ['A\uFE0F','\u3164'])assert.throws(()=>sweep({...tie,projects:[{name,cost:1}]}),/name/)
