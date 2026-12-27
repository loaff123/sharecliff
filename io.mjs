// JSON.parse establishes syntax. Scan the original tokens too, so a
// decimal or exponent cannot silently round to a valid integer.
export function parseExact(text){
  const stack=[]
  if(text.length>8388608)throw Error('size')
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    if(ch==='"'){
      const start=i
      while(++i<text.length&&text[i]!=='"')if(text[i]==='\\')i++
      if(i>=text.length)throw Error("string")
      let j=i+1
      while(/\s/.test(text[j]))j++
      if(text[j]===':'){
        const key=JSON.parse(text.slice(start,i+1)),current=stack.at(-1)
        if(current.has(key))throw Error('duplicate-key')
        current.add(key)
      }
    }else if(ch==='{'||ch==='['){
      if(stack.length>=10)throw Error('depth')
      stack.push(ch==='{'?new Set():null)
    }else if(ch==='}'||ch===']')stack.pop()
    else if(ch==='-'||ch==='.'||ch==='e'||ch==='E')throw Error('integer')
  }
  return JSON.parse(text)
}
