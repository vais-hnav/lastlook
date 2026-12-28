'use strict'
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q))
const view=$('#view'), dialog=$('#dialog')
const native=(op,params={})=>window.webkit.messageHandlers.native.postMessage({op,...params})
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const base=p=>p.split('/').pop(), short=p=>p.replace(/^\/Users\/[^/]+/,'~')
const size=x=>x>=1e6?(x/1e6).toFixed(2)+' MB':x>=1000?Math.round(x/1000)+' KB':x+' B'
const date=x=>new Date(x*1000).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const paths={
 folder:'M2 7V5q0-2 2-2h6l3 3h7q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM2 9h20',
 zip:'M4 4q0-2 2-2h9l5 5v13q0 2-2 2H6q-2 0-2-2ZM10 3v1m2 2v1m-2 2v1m2 2v1m-3 3h4v3H9Z',
 stack:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
 reload:'M20 5v5h-5m5 0A8.3 8.3 0 1 0 19 17',
 plus:'M12 5v14M5 12h14',right:'M5 12h14m-6-6 6 6-6 6',chev:'m9 6 6 6-6 6',
 arrow:'M6 18 18 6M7 6h11v11',x:'M6 6l12 12M6 18 18 6',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 6 5 5',
 check:'m4 12 5 5L20 6',clock:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM12 6v6l4 2',
 lock:'M6 10V8a6 6 0 0 1 12 0v2M4 10h16v11H4Zm8 4v3',
 info:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM12 11v5m0-9v.5',
 settings:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Zm7 10a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
 copy:'M9 9h11v12H9ZM5 15H3V3h11v2',
 file:'M5 2h10l4 4v16H5ZM9 12h6m-6 4h6M14 2v5h5',
 swap:'M3 8h17l-4-4M21 16H4l4 4', dots:'M5 12h.2M12 12h.2M19 12h.2'
}
const icon=(key,s=16)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key=='dots'?4:1.75}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
const button=(act,content,cl='',id='',title='')=>`<button class="${cl}" data-do="${act}" data-id="${esc(id)}" ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''}>${content}</button>`
const reveal=(p,label)=>button('reveal',esc(label||base(p))+icon('arrow',13),'link',p,short(p))
const tag=(s,cl='')=>`<span class="tag ${cl}">${esc(s)}</span>`
const fileicon=ext=>`<span class="sheet ${['pdf','docx','md','pages'].includes(ext)?ext:''}"><b>${esc(ext.slice(0,4).toUpperCase()||'FILE')}</b></span>`
const empty=(title,text,action='')=>`<div class="blank">${icon('stack',32)}<h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`
let library=[],results=[],index=0,tab='diff',query='',staged=new Set(),draftA=1,draftB=0,activeRow=-1,timer,epoch=0,token=0,busy=false
const current=()=>library[index], data=()=>results[index],rows=()=>data().rows
const persist=()=>native('persist',{items:library})
function toast(s){clearTimeout(timer);(dialog.open?dialog:document.body).append(toaster);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3500)}
function show(title,body,foot='',cls=''){
  token++
  document.body.append(toaster);toaster.hidden=true
  dialog.className=cls
  dialog.innerHTML=`<div class="modalhead"><h2>${title}</h2>${button('close',icon('x',19),'square','','Close')}</div><div class="modalbody">${body}</div>${foot?`<div class="modalfoot">${foot}</div>`:''}`
  if(!dialog.open){dialog.setAttribute('tabindex','-1');dialog.showModal();dialog.focus()}
  dialog.querySelector('.modalbody').scrollTop=0
}
function closeDialog(){token++;dialog.close();document.body.append(toaster);toaster.hidden=true}
const toaster=$('#toast')
const addBtn=()=>button('add',icon('plus',17)+'Add files','primary')
function chrome(){
  const item=current()
  const group=(kind,label)=>`<section><label>${label}</label>${library.map((x,i)=>{
    if(x.kind!==kind)return ''
    const result=results[i], count=result?.rows?.filter(r=>r.status==='diff').length
    return button('select',icon(kind==='pack'?'zip':'stack',18)+`<span>${esc(x.name)}</span>`+(result?.error?'!':kind=='pack'&&result?(count?`<b>${count}</b>`:result.rows.some(r=>r.status==='only')?icon('info',16):icon('check',16)):''),i===index?'nav active':'nav',i,x.name)
  }).join('')||'<small>No files yet</small>'}</section>`
  $('#side').innerHTML=`<div class="drag"></div><div class="brand"><div class="logo">${icon('check',23)}</div>Lastlook</div><div class="groups">${group('pack','Submissions')}${group('draft','Report drafts')}</div>
  ${button('about',icon('lock',15)+'Local only'+icon('info',15),'privacy','','How Lastlook works')}`
  $('#bar').innerHTML=`<div class="drag">${icon('folder',17)} Workspace ${item?icon('chev',13)+`<strong>${item.kind==='pack'?'Submissions':'Report drafts'}</strong>`:''}</div>${button('refresh',icon('reload',17),'square','','Refresh files (⌘R)')}${addBtn()}`
}
async function refresh(){
  if(busy)return
  const turn=++epoch
  closeDialog()
  staged=new Set()
  results=[]
  chrome()
  render()
  await Promise.all(library.map(async (item,i)=>{
    let res
    try{res=await native('scan',{item})}catch(e){res={error:e.message}}
    if(turn!==epoch)return
    results[i]=res
    if(res.rows)res.rows.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name))
    chrome()
    if(i===index){reset();render()}
  }))
}
const alternatives=r=>r.candidates.some(c=>c.hash!==r.candidates[0].hash)
function rank(r){return ({diff:0,only:10,same:20})[r.status]+(r.ext==='docx'?0:r.ext==='pdf'?1:2)}
function reset(){
  query=''
  tab=data()?.rows?.some(r=>r.status==='diff')?'diff':'all'
  draftA=1;draftB=0
}
function selectItem(i){
  if(i===index)return
  if(data())data().selection=staged
  staged=results[i]?.selection||new Set();index=i;reset();chrome();render()
}
async function addFiles(files){
  if(busy||dialog.open)return
  if(!files)files=await native('choose',{kind:'add',prompt:'Choose a submission ZIP or select Word drafts to compare.'})
  if(!files.length)return
  const docs=files.filter(p=>/\.docx$/i.test(p))
  const items=files.filter(p=>/\.zip$/i.test(p)).map(path=>({kind:'pack',path,name:base(path).replace(/([ _-]submission)?\.zip$/i,''),sources:[]}))
  if(docs.length)items.push({kind:'draft',paths:docs,name:base(docs[0]).replace(/\.docx$/i,'').replace(/([_-]draft)?[ _-]v[\d.]+$/i,'').replaceAll('_',' ')})
  if(!items.length)return toast('Choose a ZIP or DOCX file.')
  let first
  for(const item of items){
    let i=library.findIndex(x=>x.kind===item.kind&&(x.kind==='pack'?x.path===item.path:x.paths.some(p=>item.paths.includes(p))))
    if(i<0){i=library.push(item)-1}
    else if(item.kind==='draft')library[i].paths=[...new Set([...library[i].paths,...item.paths])]
    if(first===undefined)first=i
  }
  index=first
  await persist();await refresh()
  if(current().kind==='pack'&&!current().sources.length&&!data().error)settings()
}
function render(){
  const item=current(),result=data()
  if(!item){view.innerHTML=empty('Your workspace','Add a ZIP or a set of Word drafts to get started.',addBtn());return}
  if(!result){view.innerHTML=empty('Checking files…',item.name);return}
  if(result.error){view.innerHTML=empty(item.name,result.error,button('remove','Remove from workspace','secondary'));return}
  if(item.kind==='draft'){renderDraft();return}
  const counts={all:rows().length,diff:0,same:0,only:0,other:rows().filter(alternatives).length}
  rows().forEach(r=>counts[r.status]++)
  const pill=counts.diff?tag(counts.diff+' different','orange'):''
  view.innerHTML=`<div class="scroller"><div class="hero"><div class="eyebrow">${icon('zip',16)} Submission ZIP</div>
    <h1 title="${esc(item.name)}">${esc(item.name)}</h1>
    <div class="meta">${reveal(item.path)}<i></i>${size(result.size)}<i></i>${counts.all} files</div>
    <div class="stats">${pill}${counts.same?tag(counts.same+' identical','green'):''}${counts.only?tag(counts.only+' ZIP only'):''}</div>
    <img alt="" src="art.svg"></div>
  <div class="source">${button('settings',icon('settings')+'Comparison folders'+tag(item.sources.length),'plain')}${result.missing.length?tag('Folder unavailable','orange'):''}<div class="fill"></div>${button('hash',icon('copy',14)+'SHA-256','quiet','','Copy ZIP checksum')}</div>
  ${!item.sources.length?`<div class="notice">${icon('info')} Add a comparison folder to check project files. ${button('settings','Choose folder','link')}</div>`:''}
  ${result.related.length?`<div class="notice">${icon('clock',17)}<span>${result.related.length} newer Pages ${result.related.length===1?'file':'files'} beside this ZIP</span>${button('related','View files '+icon('chev',14),'link')}</div>`:''}
  <div class="tabs">${[['diff','Differences'],['all','All files'],...(counts.only||!counts.other?[['only','ZIP only']]:[]),...(counts.other?[['other','Alternates']]:[])].map(([key,title])=>button('tab',title+tag(counts[key]),tab===key?'on':'',key)).join('')}<div class="fill"></div>
  <div class="search">${icon('search')}<input type="search" placeholder="Find a file" aria-label="Find a file" value="${esc(query)}"></div></div>
  <div id="list"></div></div><footer></footer>`
  $('input[type=search]').oninput=e=>{query=e.target.value;list()}
  list()
}
function filtered(){
  return rows().map((r,i)=>[r,i]).filter(([r])=>(tab==='all'||r.status===tab||(tab==='other'&&alternatives(r)))&&r.name.toLowerCase().includes(query.toLowerCase()))
}
function box(i,checked,label){return `<input type="checkbox" aria-label="${esc(label)}" data-index="${i}" ${checked?'checked':''}>`}
function list(){
  const subset=filtered(),diffs=subset.filter(([r])=>r.status==='diff')
  const header=(tab==='other'?'<p>These files have different local copies. Open Details or Compare and switch the comparison file to inspect another version.</p>':'')+`<div class="row heading">${diffs.length?box(-1,diffs.every(([,i])=>staged.has(i)),'Select visible differences'):'<span></span>'}<span>File in ZIP</span><span>Local version</span><span></span></div>`
  $('#list').innerHTML=subset.length?header+subset.map(([r,i])=>{
    const local=r.candidates[0],change=r.status==='diff',ref=local&&r.refs.join()!=local.refs.join()&&r.refs.length&&local.refs.length
    const name=base(r.name)
    return `<div class="row ${staged.has(i)?'picked':''}">${change?box(i,staged.has(i),'Use local '+name):'<span></span>'}
    <div class="filename" title="${esc(r.name)}">${fileicon(r.ext)}<div><strong>${esc(name)}</strong><small>${esc(r.name.slice(0,-name.length)||'/')}</small></div></div>
    <div class="version" title="${esc(local?short(local.path):'No matching file found')}">${local?`${ref?`<code>${esc(r.refs[0])} → ${esc(local.refs[0])}</code>`:change?date(local.mtime):'<span class="match">'+icon('check',14)+' Identical</span>'}<small>${size(local.size)} · ${esc(base(local.path.split('/').slice(0,-1).join('/')))}</small>`:'ZIP only'}</div>
    ${button('diff',(change?'Compare':'Details')+icon('chev',14),change?'compare':'quiet',i)}</div>`
  }).join(''):empty(query?'No matching files':tab==='diff'?'No differences found':'No ZIP-only files',query?'Try another file name.':tab==='diff'?'Only files with a local match are compared.':'Every entry has a local counterpart.')
  const selectAll=$('[data-index="-1"]')
  if(selectAll)selectAll.indeterminate=diffs.some(([,i])=>staged.has(i))&&!selectAll.checked
  $('footer').innerHTML=`<div>${staged.size?`<strong>${staged.size} local ${staged.size===1?'version':'versions'} selected</strong>${button('clear','Clear','link')}`:'Select local versions to include in a new ZIP.'}</div>${button('review','Review copy '+icon('right',17),'primary')}</footer>`
}
function related(){
  show('Newer Pages files','<p>These names resemble a report in your ZIP. Modified dates are a clue only. Check the contents in Pages before exporting a PDF or Word copy.</p>'+data().related.map(p=>`<div class="line">${fileicon('pages')}${reveal(p)}<div class="fill"></div>${button('open','Open '+icon('arrow',14),'secondary',p)}</div>`).join(''))
}
function settings(){
  const item=current()
  show('Comparison folders',`<p>Lastlook checks paths in order, with or without the ZIP’s outer folder. The first match wins. Same-name Office files and PDFs beside the ZIP are checked last.</p>
    ${item.sources.map((p,i)=>`<div class="line">${i+1} ${icon('folder')}${reveal(p,short(p))}<div class="fill"></div>${i?button('up','Move up','quiet',i):''}${button('drop',icon('x'),'square',i,'Remove folder')}</div>`).join('')}
    <div class="line">${button('folder',icon('plus')+'Add folder','secondary')}</div>
    <p>Changes refresh the file list and clear temporary selections. Files outside the ZIP are never added automatically.</p>`,
    button('remove','Remove submission','danger')+'<div class="fill"></div>'+button('close','Done','primary'))
}
async function changeFolders(action,i){
  const sources=current().sources
  if(action==='folder'){
    const [path]=await native('choose',{kind:'folder',prompt:'Choose a project or export folder to compare with this ZIP.'})
    if(!path||sources.includes(path))return
    sources.push(path)
  }else if(action==='drop')sources.splice(i,1)
  else sources.splice(i-1,0,sources.splice(i,1)[0])
  await persist();await refresh();if(!data().error)settings()
}
const hashline=h=>`<code title="${esc(h)}">${h.slice(0,12)}…</code>`
const values=(name,sizeBytes,time,hash)=>`<div class="vbox"><strong>${name}</strong><small>${date(time)} · ${size(sizeBytes)} · ${hashline(hash)}</small></div>`
let comparison=null,offset=0
function diffHTML(res){
  if(res.message)return empty(res.message,'SHA-256 checksums identify byte-level changes.')
  comparison=res
  return `<div class="summary"><b>− ${res.removed}</b><b>+ ${res.added}</b> ${res.unit} · Text only<div class="fill"></div>
  <label class="numeric"><input type="checkbox" id="numbers"> Changed numbers</label>
  <div class="search">${icon('search')}<input type="search" id="findchange" placeholder="Find changes" aria-label="Find in changes"></div></div>
  <div id="pairs"></div><p>Text comparison excludes layout and images. Up to 5,000 pairs, 5,000 characters per line.</p>`
}
function pairs(start=0){
  offset=start
  const q=$('#findchange').value.toLowerCase(),numbers=$('#numbers').checked
  const hits=comparison.changes.filter(x=>(!numbers||x.numeric)&&(!q||[x.old,x.new].some(bits=>bits.map(([s])=>s).join('').toLowerCase().includes(q))))
  const piece=(bits,n)=>bits.length?`<div><small>${n}</small><span>${bits.map(([s,on])=>on?`<mark>${esc(s)}</mark>`:esc(s)).join('')}</span></div>`:'<div></div>'
  const nav=`<div class="pager">${hits.length?offset+1+'–'+Math.min(offset+50,hits.length)+' of '+hits.length+' pairs':'No matching changes'}<div class="fill"></div>${offset?button('prev','← Previous','quiet'):''}${offset+50<hits.length?button('next','Next →','quiet'):''}</div>`
  $('#pairs').innerHTML=(hits.length>50||numbers||q?nav:'')+hits.slice(offset,offset+50).map(x=>`<div class="pair">${piece(x.old,x.a)}${piece(x.new,x.b)}</div>`).join('')+(hits.length>50?nav:'')
}
async function loadDiff(request){
  const turn=++token
  try{
    const res=await native('diff',request)
    if(turn!==token||!$('#changes'))return
    $('#changes').innerHTML=diffHTML(res)
    if(res.changes){
      $('#findchange').oninput=()=>pairs()
      $('#numbers').onchange=()=>pairs()
      pairs()
    }
  }catch(e){if(turn===token)$('#changes').innerHTML=empty('Preview unavailable',e.message)}
}
// Moving through the filtered list leaves every replacement choice unchanged.
function differenceNav(i){
  const ids=filtered().filter(([r])=>r.status==='diff').map(([,id])=>id)
  const at=ids.indexOf(i)
  if(at<0||ids.length<2)return ''
  const step=(delta,label,arrow)=>button('diff',arrow,'square',ids[(at+delta+ids.length)%ids.length],label+' visible difference')
  return `<div class="differenceNav" role="group" aria-label="Visible differences">${step(-1,'Previous','←')}<span>${at+1} of ${ids.length}</span>${step(1,'Next','→')}</div>`
}
function compare(i){
  activeRow=i
  const r=rows()[i],c=r.candidates[0],change=r.status==='diff'
  const choices=r.candidates.map((c,j)=>`<option value="${j}">${esc(short(c.path))}</option>`).join('')
  show(fileicon(r.ext)+esc(base(r.name)),`
  <div class="twocol">${values('In ZIP · '+esc(base(current().path)),r.size,r.date,r.hash)}
  ${c?values('Local · '+reveal(c.path),c.size,c.mtime,c.hash):'<div>No local match</div>'}</div>
  <div class="line">Compare with ${c?`<select id="candidate" aria-label="Local comparison file">${choices}</select>`:''}${button('replace','Choose file…','secondary')}</div>
  <div id="changes">${change?'Reading changes…':empty(c?'Identical files':'ZIP only',c?'The SHA-256 checksums match.':'Choose a local version to compare.')}</div>`,
  (change?differenceNav(i):'')+'<div class="fill"></div>'+button('keep',change?'Keep ZIP version':'Done','secondary',i)+(change?button('stage',icon('check')+'Use local version','primary',i):''),'wide')
  if(c)$('#candidate').onchange=e=>pick(i,+e.target.value)
  if(change)loadDiff({zip:current().path,name:r.name,right:c.path,oldHash:r.hash,newHash:c.hash})
}
function pick(i,j){
  const r=rows()[i]
  r.candidates.unshift(...r.candidates.splice(j,1))
  r.status=r.hash===r.candidates[0].hash?'same':'diff'
  staged.delete(i)
  if(!filtered().length)tab='all'
  chrome();render();compare(i)
}
async function replace(){
  const i=activeRow,r=rows()[i]
  const [path]=await native('choose',{kind:'replace',prompt:'Compare another version of '+base(r.name),ext:r.ext})
  if(!path)return
  if(r.ext&&!path.toLowerCase().endsWith('.'+r.ext))return toast('Choose a .'+r.ext+' file.')
  const candidate=await native('candidate',{path})
  r.candidates=r.candidates.filter(c=>c.path!==path)
  r.candidates.push(candidate)
  pick(i,r.candidates.length-1)
}
function reviewNotes(){
  const refs=new Map(),notes=[]
  const paths=new Map(rows().map((r,i)=>[r.name.toLowerCase(),i]))
  rows().forEach((r,i)=>{
    const chosen=staged.has(i)?r.candidates[0]:r
    for(const ref of chosen.refs){
      if(!refs.has(ref))refs.set(ref,[])
      refs.get(ref).push(r.name)
    }
    if(r.ext==='docx'){
      const pdf=paths.get(r.name.slice(0,-4).toLowerCase()+'pdf')
      if(pdf!==undefined&&staged.has(i)!==staged.has(pdf))notes.push('Only one of '+r.name+' and its PDF will be replaced. Check that they agree.')
    }
  })
  if(refs.size>1)notes.push('Multiple revision references in this copy. '+[...refs].map(([ref,names])=>ref+' in '+names.join(', ')).join(' · '))
  return notes
}
function manifest(out){
  const files=rows().map((r,i)=>{
    const local=staged.has(i),chosen=local?r.candidates[0]:r
    return {entry:r.name,source:local?'local':'archive',bytes:chosen.size,sha256:chosen.hash}
  })
  return JSON.stringify({
    original:{name:base(current().path),sha256:data().hash},
    verified:{name:base(out.path),sha256:out.hash,bytes:out.size},
    replacements:staged.size,files
  },null,2)
}
function review(name=base(current().path).slice(0,-4)+'-reviewed.zip'){
  const notes=reviewNotes()
  const list=[...staged].map(i=>`<div class="line">${fileicon(rows()[i].ext)}<div class="fill wrap"><strong>${esc(rows()[i].name)}</strong><small>${esc(short(rows()[i].candidates[0].path))}</small></div>${button('unstage',icon('x'),'square',i,'Keep ZIP version')}</div>`).join('')
  show('Review copy',`<p>${staged.size} replacement${staged.size===1?'':'s'} · ${rows().length-staged.size} file${rows().length-staged.size===1?'':'s'} kept from ${esc(base(current().path))}. Your original stays untouched.</p>
  ${notes.map(n=>`<div class="notice">${icon('info')}<span>${esc(n)}</span></div>`).join('')}
  ${list||'<p>No replacements selected. This will repack the current file contents.</p>'}
  <label for="output">New ZIP name</label><input id="output" value="${esc(name)}"> `,
  button('close','Back','secondary')+'<div class="fill"></div>'+button('save','Save verified copy…'+icon('right'),'primary'))
}
async function save(){
  const name=$('#output').value.trim()
  if(!/^[^/:\x00-\x1f]+\.zip$/i.test(name)||name.startsWith('.'))return toast('Enter a filename ending in .zip, without slashes.')
  const [dir]=await native('choose',{kind:'save',prompt:'Choose where to save '+name+'. Existing files are never overwritten.'})
  if(!dir)return
  const changes=Object.fromEntries([...staged].map(i=>[rows()[i].name,rows()[i].candidates[0]]))
  busy=true
  show('Verifying copy…','<p>Checking every output file against its expected SHA-256 checksum.</p>')
  try{
    const out=await native('export',{zip:current().path,hash:data().hash,changes,target:dir+'/'+name})
    show('Copy verified',`<p>All ${out.count} files match the selected versions. ${size(out.size)} saved locally.</p><div class="line">${icon('zip')}${reveal(out.path)}</div><p class="wrap">SHA-256<br><code>${out.hash}</code></p>`,
    button('copy','Copy checksum','secondary',out.hash)+button('manifest','Copy manifest','secondary','','Copy file names, sources, sizes and checksums as JSON')+'<div class="fill"></div>'+button('reveal','Show in Finder','primary',out.path))
    const receipt=manifest(out)
    $('#dialog [data-do="manifest"]').onclick=async()=>{
      try{await native('copy',{text:receipt});toast('File list and checksums copied as JSON')}
      catch(e){toast(e.message)}
    }
  }catch(e){review(name);toast(e.message)}finally{busy=false}
}
function renderDraft(){
  const drafts=data().drafts,a=drafts[draftA],b=drafts[draftB]
  const opts=n=>drafts.map((d,i)=>`<option value="${i}" ${i===n?'selected':''}>${esc(d.version||base(d.path))} · ${date(d.mtime)}</option>`).join('')
  function chooser(d,key,i){
    return `<div class="vbox"><label>${key==='before'?'Base draft':'Compare to'}</label><select aria-label="${key}" id="${key}">${opts(i)}</select><div class="line">${reveal(d.path,'Finder')}${button('open','Open Word file '+icon('arrow',13),'link',d.path)}${d.pages?button('open','Pages '+icon('arrow',13),'link',d.pages):''}</div></div>`
  }
  view.innerHTML=`<div class="scroller"><div class="drafthead"><div class="eyebrow">${icon('stack')} ${drafts.length} Word drafts</div><h1>${esc(current().name)}</h1>${button('remove',icon('x')+' Remove set','quiet')}</div>
  ${a?`<div class="twocol">${chooser(a,'before',draftA)}${chooser(b,'after',draftB)}</div><div id="changes">Comparing drafts…</div>`:empty('Add another Word file','Select both versions together to compare them.',addBtn())+reveal(b.path)}</div>`
  if(!a)return
  $('#before').onchange=e=>{const i=+e.target.value;if(i===draftB)draftB=draftA;draftA=i;renderDraft()}
  $('#after').onchange=e=>{const i=+e.target.value;if(i===draftA)draftA=draftB;draftB=i;renderDraft()}
  loadDiff({name:a.path,right:b.path})
}
function about(){
  show('About Lastlook',`<p>Lastlook compares ZIP entries with local files by SHA-256. It checks matching paths only. ZIP only means there’s no matching local file. It doesn’t check whether a submission meets course requirements.</p>
  <p>Use Compare to inspect text and choose replacements. Review copy checks for mixed revision references in Word, Markdown and text files, then verifies each saved file. Nothing is submitted.</p>
  <p>For drafts, add several DOCX files together. Numbered siblings like Report_v0.17.docx are picked up automatically. Drafts are sorted by modification time.</p>
  <p>Everything runs locally. Only your list of paths and project names is saved. Refresh (⌘R) restores the default comparisons and clears selections.</p>`)
}
document.addEventListener('change',e=>{
  if(!e.target.matches('[data-index]'))return
  const i=+e.target.dataset.index
  const set=j=>e.target.checked?staged.add(j):staged.delete(j)
  if(i<0)filtered().forEach(([r,j])=>{if(r.status==='diff')set(j)})
  else set(i)
  list()
})

document.addEventListener('click',async e=>{
  const el=e.target.closest('button')
  if(!el||busy||el.dataset.do==='manifest')return
  const {do:act,id}=el.dataset,i=Number(id)
  try {
    switch(act){
      case 'next':case 'prev':pairs(offset+(act==='next'?50:-50));$('.summary').scrollIntoView();break
      case 'select':selectItem(i);break
      case 'refresh':await refresh();toast('Files refreshed');break
      case 'add':await addFiles();break
      case 'tab':tab=id;render();break
      case 'settings':settings();break
      case 'about':about();break
      case 'related':related();break
      case 'open':case 'reveal':await native(act,{path:id});break
      case 'copy':case 'hash':await native('copy',{text:id||data().hash});toast('Checksum copied');break
      case 'close':closeDialog();break
      case 'diff':compare(i);break
      case 'replace':await replace();break
      case 'keep':case 'stage':act==='stage'?staged.add(i):staged.delete(i);closeDialog();list();break
      case 'clear':staged.clear();list();break
      case 'unstage':staged.delete(i);list();review($('#output').value);break
      case 'review':review();break
      case 'save':await save();break
      case 'up':case 'folder':case 'drop':await changeFolders(act,i);break
      case 'remove':show('Remove '+esc(current().name)+'?','<p>This only removes the item from Lastlook. All files on disk stay where they are.</p>',button('close','Cancel','secondary')+'<div class="fill"></div>'+button('confirm','Remove','danger'));break
      case 'confirm':library.splice(index,1);index=0;await persist();await refresh();break
    }
  }catch(e){toast(e.message)}
})
dialog.addEventListener('close',()=>{if(!dialog.open){dialog.replaceChildren();document.body.append(toaster);toaster.hidden=true}})
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else token++})
document.addEventListener('keydown',e=>{if(e.metaKey&&e.key==='f')(dialog.open?$('#dialog #findchange'):$('#view input[type=search]'))?.focus()})
async function start(){
  library=await native('load')
  await refresh()
  await native('ready')
}
start().catch(e=>{view.innerHTML=empty('Couldn’t load workspace',e.message)})
