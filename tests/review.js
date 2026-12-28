// Run with node tests/review.js. Exercise the bundled review logic without loading the workspace.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const source=fs.readFileSync(__dirname+'/../web/app.js','utf8').split('start().catch')[0]
const context=vm.createContext({document:{querySelector:()=>({addEventListener(){}}),addEventListener(){}}})
vm.runInContext(source,context)
const run=code=>vm.runInContext(code,context)
run(`
library=[{path:'/private/in.zip'}]
results=[{hash:'before',rows:[
 {name:'a&b/p.docx',ext:'docx',refs:['1'],hash:'old',size:5,candidates:[{path:'/private/doc',refs:['2'],hash:'new',size:7}]},
 {name:'a&b/p.PDF',ext:'pdf',refs:['1'],hash:'pdf',size:9}
]}]`)
assert.equal(run('reviewNotes().length'),0)
run('staged.add(0)')
assert.equal(run('reviewNotes().length'),2)
const receipt=run("manifest({path:'/private/out.zip',hash:'after',size:20})")
assert(!receipt.includes('/private'))
const {original,verified,files}=JSON.parse(receipt)
assert.equal(original.name,'in.zip')
assert.equal(verified.sha256,'after')
assert.deepEqual(files,[
 {entry:'a&b/p.docx',source:'local',bytes:7,sha256:'new'},
 {entry:'a&b/p.PDF',source:'archive',bytes:9,sha256:'pdf'}
])
run(`
results[0].rows=[
 {name:'folder/a.pdf',status:'diff'}, {name:'b.pdf',status:'same'},
 {name:'c.docx',status:'diff'}, {name:'folder/d.pdf',status:'diff'}
]
tab='all'; query='PDF'`)
assert.match(run('differenceNav(0)'),/1 of 2/)
assert.equal(run('differenceNav(1)'), '')
assert.equal(run('differenceNav(2)'), '')
assert.equal(run(`differenceNav(3).match(/data-id="0"/g).length`),2)
assert.equal(run(`query='d.pdf';differenceNav(3)`),'')
assert.equal(run('staged.size'),1)
