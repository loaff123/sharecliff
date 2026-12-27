import assert from 'node:assert/strict'
import {sweep,stepping} from '../engine.mjs'
import {examples} from '../examples.mjs'
import {report} from '../report.mjs'
import {verify} from '../audit.mjs'
const [city,unit]=examples.map(e=>e.model)
function time(run){
  const start=performance.now(),result=run()
  return {ms:performance.now()-start,result}
}
function compare(m,n){
  const d=time(()=>stepping(m)),s=time(()=>sweep(m))
  assert.deepEqual(d.result,s.result.bands.map(({lo,winners})=>({lo,winners})))
  const times=[[],[]]
  for(let j=0;j<n;j++)for(let k=0;k<2;k++){
    const i=(j+k)%2
    times[i].push(time(()=>i?sweep(m):stepping(m)).ms)
  }
  const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]
  return {lo:m.lo,hi:m.hi,pieces:s.result.pieces.length,bands:d.result.length,stepMs:median(times[0]),sweepMs:median(times[1]),raw:times}
}
const summary={node:process.version,arch:process.arch,platform:process.platform,
  comparable:compare({...city,lo:62000,hi:82000},3),
  single:compare({...city,lo:70669,hi:70669},11)}
const large={...city,hi:1e9,projects:city.projects.map(v=>({...v,cost:v.cost*3000}))}
const {ms,result}=time(()=>report(large))
const rssKiB=process.resourceUsage().maxRSS
const a=time(()=>verify(result))
summary.scaled={...a.result,ms,rssKiB,proofMs:a.ms}
assert(ms<2000&&rssKiB<524288)
summary.coarse={stride:2,lo:128,hi:130,observed:stepping({...unit,lo:128,hi:130},2),actual:sweep({...unit,lo:128,hi:130}).bands}
assert.equal(summary.coarse.observed.length,1)
assert.equal(summary.coarse.actual.length,3)
let state=18273
const rand=n=>Math.floor((state=(Math.imul(state,1664525)+1013904223)>>>0)*n/4294967296)
const hard={lo:0,hi:1e9,
  projects:Array.from({length:16},(_,i)=>({name:'Project '+i,cost:10000+rand(30000)})),
  groups:Array.from({length:512},()=>({count:1+rand(200),approve:Array.from({length:16},(_,i)=>i).filter(()=>rand(2))}))}
summary.dense={seed:18273,projects:16,groups:512,ms:time(()=>assert.throws(()=>sweep(hard),/^Error: work$/)).ms,stop:'work'}
console.log(JSON.stringify(summary,null,2))
