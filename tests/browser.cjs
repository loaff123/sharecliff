const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const files=['amsterdam.json','examples.mjs','audit.mjs','worker.mjs','io.mjs','app.mjs','engine.mjs','report.mjs','site.css','index.html','LICENSE']
const root=process.env.STATIC_ROOT||path.resolve(__dirname,'..')
const server=require('node:http').createServer((req,res)=>{
  const name=req.url.slice('/sharecliff/'.length)||'index.html'
  if(!req.url.startsWith('/sharecliff/')||!files.includes(name))return res.writeHead(404).end()
  res.setHeader('Content-Type',({mjs:'text/javascript',html:'text/html',css:'text/css',json:'application/json'})[name.split('.').at(-1)]||'text/plain')
  res.end(fs.readFileSync(path.join(root,name)))
})
async function run(browser,url,width){
 const mobile=width<500
 const p=await browser.newPage({viewport:{width,height:mobile?844:940},isMobile:mobile,hasTouch:mobile})
 p.setDefaultTimeout(24000)
 const errors=[],issues=[],requests=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 p.on('requestfailed',r=>errors.push(r.url()))
 p.on('request',r=>requests.push(r.url()))
 p.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.url())})
 const shot=async name=>{if(process.env.CAPTURE)await p.screenshot({path:path.join(process.env.CAPTURE,width+'-'+name+'.png'),fullPage:true})}
 const scan=async()=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   issues.push(...await p.evaluate(async()=> (await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])))
 }
 const get=id=>p.textContent('#'+id)
 const file=obj=>p.setInputFiles('#file',{name:'data.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))})
 const click=id=>mobile?p.tap('#'+id):p.click('#'+id)
 const preset=id=>p.selectOption('#scenario',String(id))
 const ready=()=>p.waitForFunction(()=>document.querySelector('#title').textContent.includes('One more euro'))
 const {verify}=await import('../audit.mjs')
 async function download(name){
    const event=p.waitForEvent('download')
    await click('save')
    const data=fs.readFileSync(await (await event).path(),'utf8')
    assert(data.length<8388608)
    const result=JSON.parse(data)
    verify(result)
    if(process.env.CAPTURE)fs.writeFileSync(path.join(process.env.CAPTURE,width+name+'.json'),data)
    return result
 }
 await p.goto(url);await ready()
 await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
 const budget=async b=>p.waitForFunction(v=>document.querySelector('#budget').value===String(v),b)
 await scan();await shot('demo')
 if(mobile){
   const scroller=p.locator(".replay > .scroll")
   await scroller.focus();await scroller.press("ArrowRight")
   await p.waitForFunction(()=>document.querySelector(".replay > .scroll").scrollLeft>0)
   assert.equal(await p.locator("#prev").evaluate(n=>n.offsetTop===document.getElementById("next").offsetTop),true)
 }
 assert.match(await get('spent'),/−€4,500/)
 assert.match(await get("crossing"),/2,513.802566/)
 assert.match(await get("crossing"),/2,513.611979/)
 assert.equal(await p.locator('#bands button').count(),14)
 assert.match(await p.locator('#prices .win').textContent(),/Street garden/)
 await click('before');assert.match(await p.locator('#prices .win').textContent(),/Planter seats/)
 await p.click('#wallets summary');assert.equal(await p.locator('#charges tr').count(),64)
 await p.click('#wallets summary');await click('after')
 const proof=await download('proof')
 await click('next');await budget(80674);await click('prev');await budget(70669)
 await click('minus');await budget(70668);await click('plus')
 await p.press('#slider','ArrowLeft');await budget(70668)
 await click('reset');await click('zoom')
 await p.locator('.rail').first().click({position:{x:5,y:9}})
 assert(+await p.inputValue('#budget')<70669)
 await preset(1);await budget(129);await click('lang');await shot('zh');await scan()
 assert.match(await get('change'),/阅览室/)
 await click('plus');await budget(130);assert.match(await get('change'),/入选/)
 await preset(2);await budget(40)
 await click('edit')
 await p.fill('#lo','101');await click('apply')
 await p.waitForFunction(()=>document.querySelector('#formError').innerText.includes('10 亿'))
 await p.fill('#lo','25')
 await click('addProject')
 await p.locator('#projectRows .row:last-child input').first().fill('学校')
 await p.click("#groupEdit summary")
 await click('addGroup')
 await p.locator('#groupRows tbody tr:last-child input').last().check()
 await scan();await shot('edit')
 await click('apply');await p.waitForSelector('#editor',{state:'hidden'})
 const custom=await download('custom')
 assert.equal(custom.model.projects.at(-1).name,'学校')
 assert.deepEqual(custom.model.groups.at(-1).approve,[3])
 await file(proof);await budget(70669)
 assert.deepEqual(await download('back'),proof)
 proof.bands[0].spent++
 await file(proof)
 await p.waitForFunction(()=>document.querySelector('#alert').textContent.includes('失败'))
 assert.equal((await download('unchanged')).bands[0].spent,0)
 await file({...custom.model,lo:0,hi:0})
 await budget(0);assert(await p.isDisabled('#minus'));assert(await p.isDisabled('#plus'))
 await scan()
 await p.reload();await ready()
 assert(requests.every(u=>u.startsWith(url)))
 console.log(JSON.stringify({width,requests:requests.length,errors,issues}))
 assert.deepEqual(errors,[]);assert.deepEqual(issues,[])
 await p.close()
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
   if(!process.argv[2])await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
   const url=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/sharecliff/'
   for(const width of [1280,390])await run(browser,url,width)
 }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
