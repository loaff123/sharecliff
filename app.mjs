import {examples} from './examples.mjs'
import {point} from './engine.mjs'
import {report} from './report.mjs'

const $=id=>document.getElementById(id)
const el=(tag,text='',cls='')=>{
  const n=document.createElement(tag)
  n.textContent=text;n.className=cls
  return n
}
function button(text,fn){
  const b=el('button',text)
  b.type='button';b.onclick=fn
  return b
}
const code=i=>String.fromCharCode(65+i)
const fmt=x=>x.toLocaleString('en-US')
const t=(en,zh)=>zhMode?zh:en
const money=x=>(index===0?'€':'')+fmt(x)
const titles=[['Amsterdam · Centrum','阿姆斯特丹 · 市中心'],['One-unit reversal','一单位逆转'],['A tied vote','平票案例'],['Custom model','自定义模型']]
const translated=[['口袋公园','移除硬铺装','树下长椅','花箱座椅','街角花园','墙面绿化'],['阅览室','工具借用站','自行车架','遮荫树'],['北园','南园','种子交换']]
const name=i=>zhMode&&translated[index]?translated[index][i]:model.projects[i].name
let focusAt=0,index=0,model,result,start,B,zoom=false,zhMode=false,round,paths,draft,worker
function localize(){
  document.documentElement.lang=t('en','zh-CN')
  $('lang').textContent=t('简中','English')
  for(const n of document.querySelectorAll('[data-t]'))n.textContent=t(...n.dataset.t.split('|'))
  for(const n of document.querySelectorAll('[data-a]'))n.setAttribute('aria-label',t(...n.dataset.a.split('|')))
  $('scenario').replaceChildren(...examples.map((_,i)=>new Option(t(...titles[i]),i)))
  $('scenario').value=index
}
function message(e){
  return ({
    work:t('Calculation limit reached. Try fewer choices or a shorter range.','计算超限，请减少项目或缩小预算范围。'),
    proof:t('Proof failed. The file was rejected.','证明校验失败，未导入文件。'),
    range:t('Use a range from 0 to 1,000,000,000 in ascending order.','预算范围为 0 至 10 亿，下限不能超过上限。'),
    count:t('Use positive group counts with at most one million people in total.','每组至少一人，总人数不超过一百万。'),
    cost:t('Costs must be integers from 1 to 1,000,000,000.','成本为 1 至 10 亿的整数。'),
    duplicate:t('Use distinct project names.','请使用不同的项目名称。'),
    name:t('Use visible names up to 50 characters.','请使用不超过 50 个字符的可见名称。'),
    size:t('File exceeds 8 MiB.','文件超过 8 MiB。'),
    worker:t('Could not run the calculation. Check browser support for module workers.','无法启动计算，请检查浏览器是否支持模块工作线程。')
  })[e]||t('Invalid data. Import a model or a complete proof with whole numbers.','数据无效，请导入使用整数的模型或完整证明。')
}
function alertText(s){$('alert').textContent=s;$('alert').hidden=!s}
function compute(i,input){
  worker?.terminate()
  const editing=$('editor').open
  if(editing)lockDraft(true)
  $("save").disabled=$("edit").disabled=true
  $('apply').disabled=true
  alertText('')
  const note=s=>editing?$('formError').textContent=s:alertText(s)
  note(t('Calculating…','计算中…'))
  let w
  try{w=worker=new Worker('./worker.mjs',{type:'module'})}catch{worker=w;finish({error:"worker"});return}
  w.onerror=()=>finish({error:'worker'})
  w.onmessage=e=>finish(e.data)
  w.postMessage(input)
  function finish(data){
    if(worker!==w)return
    w?.terminate();worker=null
    $('apply').disabled=false
    lockDraft(false);$("save").disabled=$("edit").disabled=false
    if(model||!data.error)for(const n of document.querySelectorAll("[inert]"))n.inert=false
    if(data.error){
      $('scenario').value=index
      note(message(data.error));return
    }
    $('editor').close();alertText('')
    model=data.model;result=data.result;index=i;start=B=data.budget;zoom=false
    if(i===3)examples[3]={model,budget:B}
    rebuild()
  }
}
function rebuild(){
  localize()
  $('title').textContent=[t('One more euro changes the winners','多一欧元，谁会落选？'),t('What a two-unit step misses','步长为二会漏掉什么？'),t('Which garden goes first?','哪座花园优先？'),t('Explore your budget','探索你的预算')][index]
  $('context').textContent=fmt(result.voters)+t(' ballots · ',' 张选票 · ')+[
    t('Six of 60 projects, modelled under Equal Shares. This is a what-if analysis of 2022 data, not the official result.','选取 2022 年 60 个项目中的 6 个，按平等份额法模拟，非官方结果。'),
    t('Constructed example. Compare budgets 128, 129 and 130.','构造案例。请对比预算 128、129 和 130。'),
    t('Constructed example. Swap the two garden names in the editor to see the effect of input order.','构造案例。在编辑器中互换两座花园名称，查看输入顺序的影响。'),
    t('Local calculation. Export a proof to keep your inputs and results.','本地计算。导出证明可保存输入和结果。')
  ][index]
  const {bands,pieces,losses}=result
  $('stats').textContent=fmt(model.hi-model.lo+1)+t(' budgets · ',' 个预算点 · ')+losses.length+t(' loss boundaries',' 处落选')
  $('cert').textContent=bands.length+t(' intervals · ',' 个区间 · ')+pieces.length+t(' verified pieces',' 个已验证分段')
  $('loss').replaceChildren(new Option(losses.length?t('Jump to loss','跳到落选'):t('No losses','无落选'),''),...losses.map((l,i)=>new Option((i+1)+' / '+losses.length+' · '+money(l.at),l.at)))
  $('loss').firstChild.disabled=true
  $('loss').disabled=!losses.length
  $('bands').replaceChildren(...bands.map(b=>{
    const btn=button('',()=>{move(b.lo);$('budget').focus()})
    btn.append(el('span',fmt(b.lo)+' – '+fmt(b.hi)),el('span',b.winners.map(i=>code(i)+' '+name(i)).join(' · ')||t('None','无')),el('span',money(b.spent)))
    return btn
  }))
  move(B)
}
function chart(){
  const radius=Math.max(3,Math.ceil((model.hi-model.lo)/50))
  const lo=zoom?Math.max(model.lo,focusAt-radius):model.lo,hi=zoom?Math.min(model.hi,focusAt+radius):model.hi
  if(B<lo||B>hi){focusAt=B;return chart()}
  Object.assign($("slider"),{min:lo,max:hi,value:B})
  const size=hi-lo+1
  $('zoom').setAttribute('aria-pressed',zoom)
  $('zoom').textContent=zoom?t('Full range','完整范围'):t('Focus on change','聚焦变化')
  const root=$('chart')
  root.replaceChildren()
  model.projects.forEach((_,j)=>{
    const row=el('div','','track'),label=el('span'),rail=el('div','','rail')
    label.append(el('b',code(j)),name(j));label.title=name(j)
    row.append(label,rail);root.append(row)
    const spans=[]
    for(const b of result.bands){
      if(b.hi<lo||b.lo>hi||!b.winners.includes(j))continue
      if(spans.at(-1)?.hi===b.lo-1)spans.at(-1).hi=b.hi
      else spans.push({lo:b.lo,hi:b.hi})
    }
    for(const s of spans){
      const a=Math.max(lo,s.lo),b=Math.min(hi,s.hi)
      const bar=el('i','',s.hi===B-1?'lost':s.lo===B&&B>model.lo?'added':'')
      bar.style.left=100*(a-lo)/size+'%'
      bar.style.width=100*(b-a+1)/size+'%'
      bar.title=name(j)+' · '+fmt(s.lo)+' – '+fmt(s.hi)
      rail.append(bar)
    }
  })
  const axis=el('div'),mark=el('div')
  axis.id='axis';mark.id='marker'
  for(const v of new Set([lo,...(hi-lo>=10&&hi<=999999?[Math.round((lo+hi)/2)]:[]),hi]))axis.append(el('span',fmt(v)))
  mark.style.left='calc(var(--gutter) + (100% - var(--gutter)) * '+((B-lo+.5)/size)+')'
  root.append(axis,mark)
  root.onclick=e=>{
    const rect=root.querySelector('.rail').getBoundingClientRect()
    if(e.clientX>=rect.left&&e.clientX<=rect.right)move(Math.min(hi,lo+Math.floor(size*(e.clientX-rect.left)/rect.width)))
  }
}
function move(value){
  if(!model)return
  B=Math.min(model.hi,Math.max(model.lo,value))
  $('budget').value=B
  $('minus').disabled=$('before').disabled=B===model.lo
  $('plus').disabled=B===model.hi
  const losses=result.losses
  $('loss').value=losses.some(v=>v.at===B)?B:''
  $('prev').disabled=!losses.some(v=>v.at<B)
  $('next').disabled=!losses.some(v=>v.at>B)
  $('bands').querySelector('[aria-current]')?.removeAttribute('aria-current')
  $('bands').children[result.bands.findIndex(b=>b.hi>=B)].setAttribute('aria-current','true')
  chart()
  const now=point(model,B),old=B>model.lo?point(model,B-1):null
  paths=[old,now]
  const change=$('change')
  change.replaceChildren(el('p',old?money(B-1)+' → '+money(B):t('First budget','预算起点')))
  if(old)for(const losing of [true,false]){
    const [from,to]=losing?paths:[now,old]
    for(const i of from.order)if(!to.order.includes(i)){
      const item=el('div','','changeitem'+(losing?'':' gain'))
      item.append(el('b',losing?t('Out','落选'):t('In','入选')),code(i)+' · '+name(i))
      change.append(item)
    }
  }
  if(change.childElementCount===1)change.append(el('p',old?t('Same projects as before','获资助项目不变'):now.order.map(name).join(' · ')||t('None funded','无项目获资助')))
  const stat=(label,v,cls='')=>{
    const row=el('div',label,cls)
    row.append(el('strong',v));return row
  }
  $('spent').replaceChildren(stat(t('Allocated','已分配'),money(now.spent)),stat(t('Unspent','未分配'),money(B-now.spent)))
  if(old)$('spent').append(stat(t('Allocation change','分配额变化'),(now.spent<old.spent?'−':now.spent>old.spent?'+':'')+money(Math.abs(now.spent-old.spent)),'total'))
  $('before').textContent=old?money(B-1):'—'
  $('after').textContent=money(B)
  round=0
  if(old)while(round<now.order.length&&old.order[round]===now.order[round])round++
  if(old&&round===now.order.length&&round===old.order.length)round=Math.max(0,round-1)
  replay(1)
}
function decimal(cell,f,digits){
  if(!f){cell.textContent='—';return}
  const [a,b]=f.split('/').map(Number)
  cell.textContent=(a/b).toLocaleString('en-US',{maximumFractionDigits:digits})
  cell.title=f
}
function replay(s){
  const v=paths[s]
  round=Math.min(round,v.steps.length)
  $('before').setAttribute('aria-pressed',s===0)
  $('after').setAttribute('aria-pressed',s===1)
  $('steps').replaceChildren(...[...v.order,null].map((i,j)=>{
    const btn=button(i===null?t('Stop','停止'):(j+1)+' · '+code(i),()=>{round=j;replay(s);$('steps').children[j].focus()})
    btn.setAttribute('aria-pressed',round===j)
    return btn
  }))
  $('spend').textContent=t('Total allocated ','总分配额 ')+money(v.spent)
  const step=v.steps[round]
  compareRounds()
  $('reason').textContent=step?code(step.winner)+' · '+name(step.winner)+t(' wins this round. Effective votes equal cost divided by the smallest cap that covers it. A dash means too little support money.',' 在本轮入选。有效票数为成本除以刚好筹足款项的人均支付上限。横线表示支持者余额不足。'):v.stop.length?t('No remaining project has enough money among its supporters.','剩余项目的支持者余额都不足。'):t('All projects are funded.','全部项目均已获资助。')
  $('prices').replaceChildren(...(step?.options??v.stop).map(o=>{
    const i=o.id,win=i===step?.winner,row=el('tr','',win?'win':'')
    row.append(el('td',(win?'✓ ':'')+code(i)+' · '+name(i)),el('td',money(model.projects[i].cost)),el('td',fmt(result.approvals[i])))
    for(const [f,d] of [[o.available,2],[o.cap,6],[o.effective,6]])decimal(row.insertCell(),f,d)
    return row
  }))
  $('wallets').hidden=!step
  $('charges').replaceChildren(...(step?model.groups.map((g,i)=>{
    const row=el('tr')
    row.append(el('td',g.approve.map(code).join(' ')||'—'),el('td',fmt(g.count)),el('td',step.payments[i]))
    return row
  }):[]))
}

const number=s=>/^\d+$/.test(s)?Number(s):NaN
function input(label,value,update){
  const field=el('input')
  field.setAttribute('aria-label',label)
  field.value=value
  field.oninput=()=>update(field.value)
  return field
}
function removeButton(label,disabled,fn){
  const b=button('×',()=>{fn();editRows()})
  b.disabled=disabled;b.setAttribute('aria-label',t('Remove ','移除')+label)
  return b
}
function editRows(){
  const {projects,groups}=draft
  $('addProject').disabled=projects.length>=16
  $('addGroup').disabled=groups.length>=512
  $('projectRows').replaceChildren(...projects.map((p,i)=>{
    const row=el('div','','row')
    row.append(el('span',code(i),'badge'),input(t('Name ','名称 ')+code(i),p.name,v=>p.name=v),input(t('Cost ','成本 ')+code(i),p.cost,v=>p.cost=v),removeButton(code(i),projects.length===1,()=>{
      projects.splice(i,1)
      for(const g of groups)g.approve=g.approve.filter(j=>j!==i).map(j=>j>i?j-1:j)
    }))
    return row
  }))
  const table=el('table'),head=table.createTHead().insertRow()
  head.append(el('th',t('People','人数')),...projects.map((_,i)=>el('th',code(i))),el('th',t('Delete','删除')))
  const body=table.createTBody()
  groups.forEach((g,j)=>{
    const row=body.insertRow(),label=t('Group ','组合 ')+(j+1)
    row.insertCell().append(input(label,g.count,v=>g.count=v))
    projects.forEach((_,i)=>{
      const box=el('input')
      box.type='checkbox';box.checked=g.approve.includes(i);box.setAttribute('aria-label',label+' · '+code(i))
      box.onchange=()=>{g.approve=box.checked?[...g.approve,i].sort((a,b)=>a-b):g.approve.filter(n=>n!==i)}
      row.insertCell().append(box)
    })
    row.insertCell().append(removeButton(label,groups.length===1,()=>groups.splice(j,1)))
  })
  $('groupRows').replaceChildren(table)
}
$('edit').onclick=()=>{
  if(!model||worker)return
  $('formError').textContent=''
  draft=structuredClone(model)
  $('lo').value=draft.lo;$('hi').value=draft.hi
  editRows();$('editor').showModal()
}
$('addProject').onclick=()=>{draft.projects.push({name:'',cost:1});editRows();$('projectRows').lastChild.querySelector('input').focus()}
$('addGroup').onclick=()=>{
  draft.groups.push({count:1,approve:[]});editRows()
  $('groupEdit').open=true
  $('groupRows').querySelector('tbody tr:last-child input').focus()
}
$('close').onclick=()=>{cancelEdit();$("editor").close()}
function lockDraft(state){
  for(const n of document.querySelectorAll("#editor .limits,#editor details"))n.inert=state
}
$("editor").oncancel=cancelEdit
function cancelEdit(){
  worker?.terminate();worker=null;lockDraft(false)
  $("apply").disabled=$("save").disabled=$("edit").disabled=false
}
$('form').onsubmit=e=>{
  e.preventDefault()
  compute(3,{model:{lo:number($('lo').value),hi:number($('hi').value),
    projects:draft.projects.map(p=>({name:p.name.trim(),cost:number(p.cost)})),
    groups:draft.groups.map(g=>({count:number(g.count),approve:g.approve}))},budget:B})
}
$('load').onclick=()=>$('file').click()
$('file').onchange=e=>{
  const file=e.target.files[0]
  if(file)compute(3,{file})
  e.target.value=''
}
$('save').onclick=()=>{
  if(!model||worker)return
  const data=new Blob([JSON.stringify(report(model,B,result))],{type:'application/json'})
  const a=el('a');a.download='sharecliff-'+B+'.json';a.href=URL.createObjectURL(data);a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('lang').onclick=()=>{zhMode=!zhMode;if(model)rebuild();else localize()}
$('scenario').onchange=e=>compute(+e.target.value,examples[e.target.value])
$('loss').onchange=e=>move(+e.target.value)
$('next').onclick=()=>move(result.losses.find(l=>l.at>B).at)
$('prev').onclick=()=>move(result.losses.findLast(l=>l.at<B).at)
$('minus').onclick=()=>move(B-1)
$('plus').onclick=()=>move(B+1)
$('slider').oninput=e=>move(+e.target.value)
$('budget').onchange=e=>{
  const n=number(e.target.value)
  if(!Number.isInteger(n)||n<model.lo||n>model.hi){
    alertText(t('Enter a whole budget in ','请输入范围内的整数预算 ')+fmt(model.lo)+' – '+fmt(model.hi))
    e.target.value=B
  }else{alertText('');move(n)}
}
$('budget').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('before').onclick=()=>replay(0)
$('after').onclick=()=>replay(1)
$('zoom').onclick=()=>{zoom=!zoom;focusAt=B;chart()}
$('reset').onclick=()=>{zoom=false;alertText('');move(start)}
localize();compute(0,examples[0])

// Only compare prices at the first different decision. Later rounds
// can have different wallets and even different candidate sets.
function compareRounds(){
  const box=$('crossing')
  box.hidden=true
  const [a,b]=paths.map(p=>p?.steps[round])
  if(!a||!b||a.winner===b.winner||paths[0].order.slice(0,round).some((id,i)=>paths[1].order[i]!==id))return
  const heading=el('div')
  heading.append(el('span',t('Project','项目')),el('span',money(B-1)),el('span',money(B)))
  box.replaceChildren(el('p',t('First split · effective votes in round ','首次分歧 · 有效票数 · 第 ')+(round+1)+t(' · ✓ selected',' 轮 · ✓ 入选')),heading)
  for(const i of [a.winner,b.winner]){
    const row=el('div')
    row.append(el('span',code(i)+' · '+name(i)))
    for(const step of [a,b]){
      const selected=i===step.winner
      const cell=el(selected?'strong':'span')
      decimal(cell,step.options.find(v=>v.id===i).effective,6)
      if(selected)cell.prepend('✓ ')
      row.append(cell)
    }
    box.append(row)
  }
  box.hidden=false
}
