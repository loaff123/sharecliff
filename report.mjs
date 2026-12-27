import {sweep} from './engine.mjs'
export function report(model,budget=model.lo,computed=sweep(model)){
  const {bands,pieces}=computed
  return {format:'sharecliff/1',model,budget,bands,pieces}
}
