import {parseExact} from './io.mjs'
import fs from 'node:fs'
import demo from './amsterdam.json' with {type:'json'}
import {sweep,point} from './engine.mjs'
import {report} from './report.mjs'
import {verify} from './audit.mjs'
function read(path){
  const stat=fs.statSync(path)
  if(!stat.isFile()||stat.size>8*1024*1024)throw Error('file limit')
  return parseExact(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(path)))
}
try{
  const [action,path,value,...rest]=process.argv.slice(2)
  if(rest.length)throw Error('usage')
  if(!action){
    const r=sweep(demo)
    console.log('Amsterdam Centrum 2022 · six-project counterfactual')
    console.log(r.voters,'ballots |',r.bands.length,'funded sets in sequence |',r.losses.length,'loss boundaries')
    for(const b of [70668,70669]){
      const t=point(demo,b)
      console.log(b,t.order.map(i=>demo.projects[i].name).join(' + '),'| spent',t.spent)
    }
  }else if(action==='--check'&&path&&!value)console.log(JSON.stringify(verify(read(path))))
  else if(action==='--json'&&!path)console.log(JSON.stringify(report(demo,70669)))
  else if(action==='--input'&&path&&!value)console.log(JSON.stringify(report(read(path))))
  else if(action==='--point'&&path&&value!==undefined&&/^\d+$/.test(value)){
    const data=read(path)
    const isProof=Object.hasOwn(data,'format')
    if(isProof)verify(data)
    console.log(JSON.stringify(point(isProof?data.model:data,Number(value)),null,2))
  }else throw Error('usage')
}catch(e){
  console.error('Cannot complete:',e instanceof SyntaxError?'JSON':e.code||e.message)
  process.exitCode=1
}
