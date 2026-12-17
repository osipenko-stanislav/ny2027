const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createApp} from '../server/app.mjs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const out=process.env.QA_OUTPUT ?? 'audit/mobile-layout'
fs.mkdirSync(out,{recursive:true})
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'ny-mobile-data-'))
const app=createApp({dataDir,password:'1234',sessionSecret:'q'.repeat(32),staticDir:root+'/dist',giftCodes:{'0:1648':'QA-TEST-CODE'}})
const base=await app.listen({host:'127.0.0.1',port:0})
const results=[]
let browser
async function ready(page){
 await page.goto(base)
 await page.getByLabel('Код доступа').fill('1234')
 await page.locator('[data-phase=entered]').waitFor()
 await page.evaluate(async()=>Promise.allSettled([...document.querySelectorAll('.scene img')].map(i=>i.decode())))
}
async function center(page,locator){
 const r=await locator.boundingBox(),v=page.viewportSize()
 await page.locator('.map-viewport').dispatchEvent('wheel',{deltaX:r.x+r.width/2-v.width/2,deltaY:r.y+r.height/2-v.height/2,cancelable:true})
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
}
async function point(locator){return locator.evaluate(el=>{
 const rect=el.getBoundingClientRect()
 for(let y=Math.max(2,rect.top+3);y<Math.min(innerHeight-2,rect.bottom-3);y+=3)
 for(let x=Math.max(2,rect.left+3);x<Math.min(innerWidth-2,rect.right-3);x+=3){
  if(document.elementFromPoint(x,y)===el)return {x,y}
 }
})}
try{
 for(const engine of ['chromium','webkit']){
  browser=await ({chromium,webkit}[engine]).launch(engine==='chromium'?{channel:'chrome'}:{})
  for(const reduce of [false,true]){
   const context=await browser.newContext({viewport:{width:375,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:reduce?'reduce':'no-preference'})
   const p=await context.newPage();p.setDefaultTimeout(15000)
   const errors=[];p.on('pageerror',e=>errors.push(e.message))
   await ready(p)
   const title=p.locator('[data-object="0:1656"]')
   const titleBox=await title.boundingBox()
   assert.ok(titleBox.x>=19&&titleBox.x+titleBox.width<=356,JSON.stringify(titleBox))
   assert.ok(Math.abs(titleBox.width-335)<1)
   await p.screenshot({path:`${out}/${engine}-${reduce}-map375.png`})
   // Keep the pixels unavailable through the first tap, even on a fast local server.
   let releaseMirror
   const mirrorGate=new Promise(resolve=>{releaseMirror=resolve})
   await p.route('**/mobile/mirror.png',async route=>{await mirrorGate;await route.continue()})
   const decor=p.locator('[data-object="0:1551"]');await center(p,decor)
   const dr=await decor.boundingBox();const tapPoint={x:dr.x+dr.width/2,y:dr.y+dr.height/2};assert.ok(tapPoint,'mirror touch area')
   assert.equal(await decor.locator('img').evaluate(i=>i.naturalWidth),0)
   await p.touchscreen.tap(tapPoint.x,tapPoint.y)
   releaseMirror()
   await p.waitForFunction(reduce=>{
    const image=document.querySelector('[data-object="0:1551"] img')
    return image.naturalWidth && image.style.transform && (reduce || image.style.transform!=='rotate(0deg)')
   },reduce,{timeout:3000})
   const transform=await decor.locator('img').evaluate(i=>i.style.transform)
   assert.equal(await p.getByRole('dialog').count(),0)
   if(!reduce)assert.ok(transform&&transform!=='rotate(0deg)',transform)
   else assert.equal(transform,'rotate(0deg)')
   await p.screenshot({path:`${out}/${engine}-${reduce}-mirror.png`})
   const target=p.locator('[data-team-id]').first();await center(p,target)
   const teamPoint=await point(target);assert.ok(teamPoint)
   if(engine==='chromium'){
    const cdp=await context.newCDPSession(p)
    const start=await p.locator('.scene').evaluate(e=>e.style.transform)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[teamPoint]})
    for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:teamPoint.x+80*i/8,y:teamPoint.y+30*i/8}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await p.waitForTimeout(100)
    assert.equal(await p.getByRole('dialog').count(),0,'no team opened by drag')
    assert.notEqual(await p.locator('.scene').evaluate(e=>e.style.transform),start)
    await center(p,target)
   }
   const tp=await point(target);await p.touchscreen.tap(tp.x,tp.y)
   await p.getByRole('button',{name:'Редактировать',exact:true}).waitFor()
   await p.waitForTimeout(500)
   const panel=p.locator('.td-panel')
   const rect=await panel.boundingBox()
   assert.equal(rect.x,0);assert.equal(rect.width,375);assert.ok(rect.y>=12&&rect.y<13)
   await p.screenshot({path:`${out}/${engine}-${reduce}-sheet375.png`})
   for(const size of [{width:320,height:568},{width:390,height:844},{width:600,height:844},{width:844,height:390},{width:768,height:1024},{width:1440,height:900},{width:375,height:844}]){
    await p.setViewportSize(size);await p.waitForTimeout(100)
    assert.equal(await p.locator('.td-scroll-area').evaluate(el=>el.scrollWidth-el.clientWidth),0)
    const box=await panel.boundingBox();assert.ok(box.x>=-1&&box.y>=0&&box.x+box.width<=size.width+1)
   }
   await p.getByRole('button',{name:'Редактировать',exact:true}).tap()
   const account=p.getByRole('textbox',{name:'Аккаунт',exact:true}).first()
   await account.fill('')
   // Change another value so the save is meaningful even when the seed account was empty.
   const leader=p.getByRole('textbox',{name:'Имя руководителя',exact:true}).first()
   await leader.fill('Mobile QA')
   const footer=p.locator('.td-edit-footer'),footerY=(await footer.boundingBox()).y
   await p.locator('.td-scroll-area').evaluate(el=>el.scrollTop=el.scrollHeight)
   assert.equal((await footer.boundingBox()).y,footerY)
   await p.screenshot({path:`${out}/${engine}-${reduce}-edit375.png`})
   const saved=p.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().includes('/api/teams/'))
   await p.getByRole('button',{name:'Сохранить изменения',exact:true}).tap()
   assert.equal((await saved).status(),200)
   await p.getByRole('button',{name:'Редактировать',exact:true}).waitFor()
   await p.getByRole('button',{name:'Закрыть',exact:true}).tap()
   await panel.waitFor({state:'detached'})
   await target.press('Enter');await p.getByRole('button',{name:'Редактировать',exact:true}).waitFor()
   await p.waitForTimeout(500)
   if(engine==='chromium'){
    const handle=p.locator('.td-sheet-handle'),r=await handle.boundingBox(),cdp=await context.newCDPSession(p)
    const pt={x:r.x+r.width/2,y:r.y+r.height/2}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]})
    for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pt.x,y:pt.y+300*i/12}]});await p.waitForTimeout(16)}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await panel.waitFor({state:'detached'})
   }else{await p.getByRole('button',{name:'Закрыть',exact:true}).tap();await panel.waitFor({state:'detached'})}
   await p.route('**/api/gifts/*',route=>route.fulfill({json:{description:'Подарочный сертификат на два билета в театр',code:'QA-TEST-CODE'}}))
   const gift=p.locator('[data-object="0:1648"]');await center(p,gift)
   const gr=await gift.boundingBox()
   await p.touchscreen.tap(gr.x+gr.width/2,gr.y+gr.height/2)
   await p.locator('.gift-dialog[data-visible]').waitFor()
   await p.getByRole('button',{name:'Скопировать промокод'}).waitFor()
   await p.waitForTimeout(500)
   assert.equal(await p.locator('.gift-dialog').evaluate(el=>el.scrollWidth-el.clientWidth),0)
   await p.screenshot({path:`${out}/${engine}-${reduce}-gift375.png`})
   await p.getByRole('button',{name:'Закрыть',exact:true}).tap()
   await p.locator('.gift-dialog').waitFor({state:'detached'})
   assert.deepEqual(errors,[])
   console.log('PASS',engine,reduce);results.push({engine,reduce,titleWidth:titleBox.width,tapReaction:true,sheet:true,resize:true,emptyAccountSaved:true,dragDoesNotClick:engine==='chromium'?true:null,swipe:engine==='chromium'?true:null})
   await context.close()
  }
  await browser.close();browser=undefined
 }
 console.log(JSON.stringify(results,null,2));fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2))
}finally{await browser?.close();await app.close();fs.rmSync(dataDir,{recursive:true,force:true})}
