// Exercise the packaged UI with fake native replies. Never open a user file or touch the system clipboard.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')

async function test(page){
  const errors=[]
  page.setDefaultTimeout(3000)
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const rows=['a','b','c'].map(key=>({
      name:key+'.txt',ext:'txt',status:'diff',size:30,refs:[],hash:'zip'+key,date:1000,
      candidates:[{path:'/test/private/'+key+'.txt',hash:'candidate'+key,refs:[],size:32,mtime:2000}]
    }))
    async function postMessage({op,target,text}){
      switch(op){
        case 'load':return [{kind:'pack',path:'/test/in.zip',name:'Example',sources:['/test/private']}]
        case 'scan':return {rows,hash:'source',size:300,missing:[],related:[]}
        case 'ready':return true
        case 'diff':return {message:'Preview unavailable'}
        case 'choose':return ['/test/out']
        case 'export':
          if(!window.tried){window.tried=true;throw Error('Simulated save error')}
          return {path:target,size:330,count:3,hash:'verified'}
        case 'copy':window.receipt=JSON.parse(text);return true
        default:throw Error(op)
      }
    }
    window.webkit={messageHandlers:{native:{postMessage}}}
  })
  const file=path.resolve(__dirname,'../Lastlook.app/Contents/Resources/web/index.html')
  await page.goto(pathToFileURL(file).href)
  const click=op=>page.locator('[data-do="'+op+'"]').first().click()
  await page.click('[data-index="0"]')
  await click('diff')
  await page.getByLabel('Next visible difference').click()
  assert.match(await page.innerText('.modalhead'),/b\.txt/)
  await click('stage')
  await click('review')
  await page.fill('#output','chosen.zip')
  await click('unstage')
  assert.equal(await page.inputValue('#output'),'chosen.zip')
  await click('save')
  assert.equal(await page.inputValue('#output'),'chosen.zip')
  await click('save')
  await click('manifest')
  const manifest=await page.evaluate(()=>window.receipt)
  assert.equal(manifest.verified.name,'chosen.zip')
  assert.equal(manifest.replacements,1)
  assert.deepEqual(manifest.files.map(f=>f.source),['archive','local','archive'])
  assert.ok(!JSON.stringify(manifest).includes('/test/'))
  assert.ok(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert.deepEqual(errors,[])
  console.log('Passed comparison navigation, selection, filename retention, retry and manifest')
}

;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try{await test(await browser.newPage({viewport:{width:965,height:655}}))}
  finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
