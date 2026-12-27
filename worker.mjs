import {sweep} from './engine.mjs'
import {verify} from './audit.mjs'
import {parseExact} from './io.mjs'
import {report} from './report.mjs'

self.onmessage=async({data})=>{
  try{
    let {model,budget,file}=data
    if(file){
      if(file.size>8388608)throw Error('size')
      const input=parseExact(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
      if(input&&Object.hasOwn(input,'format')){
        verify(input)
        model=input.model
        budget=input.budget
      }else model=input
    }
    const result=sweep(model)
    budget=Math.max(model.lo,Math.min(model.hi,budget??result.losses[0]?.at??model.lo))
    verify(report(model,budget,result))
    postMessage({model,budget,result})
  }catch(e){postMessage({error:e.message})}
}
