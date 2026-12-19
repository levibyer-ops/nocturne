const $=s=>document.querySelector(s), el=t=>document.createElement(t)
const icons={moon:'M20 16A9 9 0 0 1 8 3a9.5 9.5 0 1 0 12 13ZM16 2v6m-3-3h6m1 4v3m-1.5-1.5h3',books:'M3 4v16h4V4zM10 4v16m3-15 4-1 4 15-4 1z',mark:'M5 4q0-2 2-2h10q2 0 2 2v18l-7-5-7 5z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',plus:'M12 4v16M4 12h16',open:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7'}
for(let i of document.querySelectorAll('i'))i.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[i.dataset.i]+'"/></svg>'
let timer
function note(t){$('#toast').textContent=t;$('#toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('#toast').hidden=true,3200)}
let state
try{state=JSON.parse(localStorage.nocturne||'null')}catch{}
state??={books:samples.map(({body,...b})=>b),mode:'Night',size:23,space:17,dim:0,zoom:100}
const books=state.books, persist=()=>{try{localStorage.nocturne=JSON.stringify(state)}catch{note('Storage unavailable. Changes may be lost.')}}
let db=new Promise((resolve,reject)=>{let q=indexedDB.open('Nocturne',1);q.onupgradeneeded=()=>q.result.createObjectStore('files');q.onsuccess=()=>resolve(q.result);q.onerror=reject})
const temporary=new Map();db.catch(()=>{});async function files(op,...args){let d=await db.catch(()=>null);if(!d){if(op==='get')return temporary.get(args[0]);if(op==='delete')return temporary.delete(args[0]);temporary.set(args[1],args[0]);note('Browser storage disabled. Reopen your file next session.');return}return new Promise((ok,fail)=>{let tx=d.transaction('files','readwrite'),q=tx.objectStore('files')[op](...args);tx.oncomplete=()=>ok(q.result);tx.onabort=fail})}
let prepared=null,marked=false,book,selected,pdf,n=1,total=1,generation=0,loading=false
const page=$('#page'),view=$('#view'),paper=$('#paper'),reader=$('#reader'),covers=new Map()

// Read only the EPUB package and spine. No book scripts or remote resources are loaded.
function epubArchive(buffer){
  const view=new DataView(buffer),u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true)
  const utf=new TextDecoder(),entries=new Map()
  let end=buffer.byteLength-22
  while(end>=Math.max(0,buffer.byteLength-65557)&&u32(end)!==0x06054b50)end--
  if(end<0||u32(end)!==0x06054b50)throw Error('Invalid EPUB archive.')
  let p=u32(end+16),budget=64*1024*1024
  for(let i=0;i<u16(end+10);i++){
    if(u32(p)!==0x02014b50)throw Error('Invalid EPUB directory.')
    const length=u16(p+28),name=utf.decode(new Uint8Array(buffer,p+46,length))
    entries.set(name.replace(/^\/+/,''),p)
    p+=46+length+u16(p+30)+u16(p+32)
  }
  return async name=>{
    const p=entries.get(name)
    if(p===undefined)throw Error('Missing EPUB section. Check the original file.')
    const start=u32(p+42),method=u16(p+10),size=u32(p+24)
    if(u16(p+8)&1)throw Error('Please use a DRM-free EPUB.')
    if(u32(start)!==0x04034b50)throw Error('Invalid EPUB entry.')
    if(size>16777216||(budget-=size)<0)throw Error('This EPUB has too much text to load safely.')
    const bytes=new Uint8Array(buffer,start+30+u16(start+26)+u16(start+28),u32(p+20))
    let out=bytes
    if(method===8){
      let decoder
      try{decoder=new DecompressionStream('deflate-raw')}catch{throw Error('EPUB decompression needs a newer browser. Try updating iOS.')}
      const stream=new Blob([bytes]).stream().pipeThrough(decoder).getReader()
      out=new Uint8Array(size)
      let at=0
      for(;;){
        const {done,value}=await stream.read()
        if(done)break
        if(at+value.length>size){await stream.cancel();throw Error('Invalid compressed section.')}
        out.set(value,at);at+=value.length
      }
      if(at!==size)throw Error('Incomplete EPUB section.')
    }else if(method!==0||bytes.length!==size)throw Error('Unsupported EPUB compression.')
    const source=out[0]===255&&out[1]===254?new TextDecoder('utf-16le').decode(out):out[0]===254&&out[1]===255?new TextDecoder('utf-16be').decode(out):utf.decode(out)
    const parser=new DOMParser()
    let doc=parser.parseFromString(source,'application/xml')
    if(doc.querySelector('parsererror')){
      const clean=source.replace(/&([a-zA-Z][a-zA-Z0-9]+);/g,(all,key)=>{
        if(['lt','gt','quot','apos','amp'].includes(key))return all
        const letter=parser.parseFromString(all,'text/html').body.textContent
        return letter===all?'&amp;'+key+';':letter
      })
      doc=parser.parseFromString(clean,'application/xml')
      if(doc.querySelector('parsererror'))throw Error('Unreadable EPUB section. Use a valid, DRM-free EPUB.')
    }
    return doc
  }
}
async function readEpub(data){
  const read=epubArchive(data)
  const all=(doc,tag)=>Array.from(doc.getElementsByTagNameNS('*',tag))
  const first=(doc,tag)=>all(doc,tag)[0]
  const root=first(await read('META-INF/container.xml'),'rootfile')?.getAttribute('full-path')
  if(!root)throw Error('No EPUB package found.')
  const opf=await read(root),manifest=new Map(all(opf,'item').map(i=>[i.getAttribute('id'),i]))
  const sections=[]
  let length=0
  for(const ref of all(opf,'itemref')){
    const item=manifest.get(ref.getAttribute('idref'))
    if(!item)throw Error('Incomplete EPUB reading order.')
    if(!/html|xml/.test(item.getAttribute('media-type')||''))continue
    const path=new URL(item.getAttribute('href'),new URL(root,'https://epub.invalid/'))
    if(path.origin!=='https://epub.invalid')throw Error('External chapters are unsupported.')
    const doc=await read(decodeURIComponent(path.pathname.slice(1))),body=first(doc,'body')
    if(!body)continue
    const parts=[]
    function walk(node){
      if(node.nodeType===3||node.nodeType===4){parts.push(node.nodeValue.replace(/\s+/g,' '));return}
      if(node.nodeType!==1)return
      const tag=node.localName.toLowerCase()
      if(/^(script|style|iframe|object|svg|audio|video|noscript)$/.test(tag)||node.hasAttribute('hidden'))return
      if(tag==='br'){parts.push('\n');return}
      const block=/^(p|h[1-6]|blockquote|section|article|li|div|tr|pre|aside|figure|hr)$/.test(tag)
      if(block)parts.push('\n\n')
      if(tag==='li')parts.push('• ')
      for(const child of node.childNodes)walk(child)
      if(block)parts.push('\n\n')
      if(tag==='td')parts.push(' ')
    }
    walk(body)
    const text=parts.join('').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim()
    if(!text)continue
    const label=(body.querySelector('h1,h2,h3,h4')?.textContent.trim()||first(doc,'title')?.textContent.trim()||text.split('\n')[0]).replace(/\s+/g,' ').slice(0,100)
    sections.push({label,text,start:length})
    length+=text.length
  }
  if(!sections.length)throw Error('No readable text. Choose a text-based, DRM-free EPUB.')
  return {sections,length,title:first(opf,'title')?.textContent.trim(),author:first(opf,'creator')?.textContent.trim()}
}
let epub=null,chapter=0
function chapterAt(pos){
  let i=epub.sections.length-1
  while(i&&epub.sections[i].start>pos)i--
  return i
}
function showSection(index){
  chapter=index
  page.textContent=epub.sections[index].text
  $('#title').textContent=epub.sections[index].label
  $('#chapters').value=index
}
function changeSection(index,last=false){
  if(index<0||index>=epub.sections.length)return
  showSection(index)
  book.pos=epub.sections[index].start
  layout()
  if(last)go(total)
}
function setupChapters(){
  let select=$('#chapters')
  if(!select){select=el('select');select.id='chapters';select.ariaLabel='Chapters';select.style.cssText='min-width:0;flex:1;background:var(--bg);color:inherit';$('#title').after(select)}
  select.hidden=!epub
  $('#title').hidden=!!epub
  select.replaceChildren()
  if(!epub)return
  epub.sections.forEach((section,i)=>select.add(new Option((i+1)+'. '+section.label,i)))
  select.onchange=()=>changeSection(+select.value)
  showSection(chapterAt(book.pos))
}

function library(){
$('#lib').classList.toggle('active',!marked);$('#marks').classList.toggle('active',marked)
$('#hero').hidden=marked||!books.length
let current=books.find(b=>b.id===state.last)||books[0]
if(current){
$('h1').textContent=current.name;$('#author').textContent=current.author||current.type
$('small').textContent=current.started?'Continue reading':current.type==='Sample'?'Featured sample':'Recently added'
$('#resume').lastChild.nodeValue=current.started?'Resume reading':'Start reading'
$('#status').hidden=!current.started;$('progress').value=current.pct;$('#status span').textContent=current.pct+'% read'
$('#resume').onclick=()=>openBook(current)}
$('#bar h2').textContent=marked?'Bookmarks':'My books'
let rows=marked||!!state.rows
$('#shelf').classList.toggle('rows',rows);$('#list').classList.toggle('active',rows);$('#grid').classList.toggle('active',!rows)
$('#list').hidden=$('#grid').hidden=marked
$('#shelf').replaceChildren()
for(let b of books)for(let m of marked?b.marks:[null]){
let card=el('div'),a=el('button'),c=el('canvas'),title=el('b'),info=el('span'),more=el('button')
card.className='card';a.className='read';c.width=600;c.height=900
if(!covers.has(b.id)){paint(c,b.art,b.name,b.author||b.type);covers.set(b.id,c)}else c.getContext('2d').drawImage(covers.get(b.id),0,0)
title.textContent=b.name;info.textContent=m?m.label:[b.author,b.type,b.started?b.pct+'%':null].filter(Boolean).join(' · ')
a.append(c,title,info);a.onclick=()=>openBook(b,m?.pos)
more.className='more';more.textContent=m?'×':'•••';more.ariaLabel=m?'Delete bookmark':'Book details'
more.onclick=()=>{if(m){b.marks.splice(b.marks.indexOf(m),1);persist();library();return}
selected=b;$('#detail p').textContent=b.name+' · '+b.type+' · '+b.marks.length+' bookmarks';$('#remove').textContent='Remove from device';$('#detail').showModal()}
card.append(a,more);$('#shelf').append(card)}
$('#hint').textContent=marked?($('#shelf').childElementCount?'':'Tap the bookmark icon while reading to save a page.'):'Add EPUB, PDF, TXT or MD files. Books and bookmarks stay in this browser.'
}
$('#lib').onclick=()=>{marked=false;library()};$('#marks').onclick=()=>{marked=true;library()}
for(let id of ['list','grid'])$('#'+id).onclick=()=>{state.rows=id==='list';persist();library()}
$('#remove').onclick=async e=>{if(!e.target.textContent.startsWith('Confirm')){e.target.textContent='Confirm removal including bookmarks';return}
try{if(selected.type!=='Sample')await files('delete',selected.id);books.splice(books.indexOf(selected),1);covers.delete(selected.id);persist();library();$('#detail').close()}catch{note('Could not remove this file.')}}
$('#start').onclick=()=>{$('#detail').close();openBook(selected,0)}
$('#add').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{let chosen=[...e.target.files];e.target.value='';let first
for(let f of chosen){try{
let type=f.name.split('.').pop().toUpperCase()
if(!['PDF','TXT','MD','EPUB'].includes(type)||!f.size)throw Error()
let id=f.name+'-'+f.size+'-'+f.lastModified,b=books.find(x=>x.id===id)
const bytes=await f.arrayBuffer()
if(type==='EPUB'){note('Reading EPUB…');const parsed=await readEpub(bytes);prepared={id,parsed};$('#toast').hidden=true}
await files('put',bytes,id)
if(!b){b={id,type,name:f.name.replace(/\.[^.]+$/,''),art:books.length%4+1,pos:0,pct:0,marks:[]};books.unshift(b)}
if(type==='EPUB'){b.name=prepared.parsed.title||b.name;b.author=prepared.parsed.author||'';covers.delete(id);if(chosen.length>1)prepared=null}
first??=b
}catch(err){prepared=null;note(err.message||'Could not add '+f.name+'. Check file type and available storage.')}}
marked=false;persist();library();if(first&&chosen.length===1)openBook(first)}
async function engine(){
for(let root of ['https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/','https://unpkg.com/pdfjs-dist@4.10.38/legacy/build/']){
try{let lib=await import(root+'pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs';return lib}catch{}}
throw Error('PDF reader unavailable. Check your internet connection.')}
async function openBook(b,pos=b.pos){
if(loading)return;loading=true
try{
let data=b.type==='Sample'?samples.find(s=>s.id===b.id).body:await files('get',b.id)
if(!data)throw Error('File missing. Add the original file again.')
epub=null
if(b.type==='EPUB'){
 pdf=null
 epub=prepared?.id===b.id?prepared.parsed:await readEpub(data)
 prepared=null
 pos=Math.min(pos,epub.length-1)
}
else if(b.type==='PDF'){note('Opening PDF…');let lib=await engine();pdf=await lib.getDocument({data,isEvalSupported:false}).promise;total=pdf.numPages;$('#toast').hidden=true}
else{pdf=null;page.textContent=typeof data==='string'?data:new TextDecoder(data[0]===255&&data[1]===254?'utf-16le':'utf-8').decode(data).replace(/\r\n?/g,'\n');if(!page.textContent.trim())throw Error('Empty text file.')}
book=b;book.pos=pos;book.started=true;state.last=b.id;$('#title').textContent=b.name;setupChapters()
if($('#listen'))$('#listen').hidden=!!pdf;$('#home').hidden=true;reader.hidden=false;reader.classList.remove('quiet');page.hidden=!!pdf;paper.hidden=!pdf;layout()
}catch(err){note(err.name==='PasswordException'?'Please use an unlocked PDF.':err.message||'Unable to open file.')}finally{loading=false}}
const stride=()=>page.getBoundingClientRect().width+40
function column(i){let r=document.createRange();r.setStart(page.firstChild,i);r.setEnd(page.firstChild,i+1);let box=r.getBoundingClientRect();return Math.max(0,Math.floor((box.left-page.getBoundingClientRect().left+page.scrollLeft+.5)/stride()))}
function offset(j){if(j<=0)return 0;if(j>=total)return page.firstChild.length;let l=0,h=page.firstChild.length;while(l<h){let mid=(l+h)>>1;if(column(mid)<j)l=mid+1;else h=mid}return l}
function layout(){if(!book)return
if(!pdf){page.style.fontSize=state.size+'px';page.style.lineHeight=state.space/10;page.scrollLeft=0;total=Math.max(1,Math.round((page.scrollWidth+40)/stride()))}
go(pdf?book.pos+1:column(book.pos-(epub?epub.sections[chapter].start:0))+1,true)}
let currentMark
async function go(num,keep=false){
if(!book)return
if(epub&&num<1&&chapter>0)return changeSection(chapter-1,true)
if(epub&&num>total&&chapter+1<epub.sections.length)return changeSection(chapter+1)
window.CSS?.highlights?.delete('nocturne');n=Math.min(total,Math.max(1,num));let g=++generation
let from=pdf?n-1:offset(n-1),to=pdf?n:offset(n)
if(epub){const base=epub.sections[chapter].start;from+=base;to+=base}
if(!keep)book.pos=from
book.pct=epub?(to===epub.length?100:Math.floor(100*from/epub.length)):total===1?100:Math.round((n-1)/(total-1)*100)
currentMark=book.marks.find(m=>m.pos>=from&&m.pos<to)
$('#save').classList.toggle('on',!!currentMark);$('#save').setAttribute('aria-pressed',!!currentMark)
$('#seek').max=total;$('#seek').value=n;$('#count').textContent=n+' / '+total;$('#prev').disabled=n===1&&(!epub||chapter===0);$('#next').disabled=n===total&&(!epub||chapter===epub.sections.length-1);persist()
view.scrollTop=view.scrollLeft=0
if(!pdf){page.scrollLeft=(n-1)*stride();return}
try{
let p=await pdf.getPage(n);if(g!==generation)return
let base=p.getViewport({scale:1}),scale=Math.min(view.clientWidth/base.width,view.clientHeight/base.height)*state.zoom/100
let v=p.getViewport({scale:scale*Math.min(2,Math.sqrt(6000000/(scale*scale*base.width*base.height)))})
let c=el('canvas');c.width=v.width;c.height=v.height;c.style.width=base.width*scale+'px'
let ctx=c.getContext('2d');await p.render({canvasContext:ctx,viewport:v}).promise;if(g!==generation)return
if(state.mode!=='Paper'){
let im=ctx.getImageData(0,0,c.width,c.height),d=im.data,[fg,bg]=palettes[state.mode]
for(let i=0;i<d.length;i+=4){let a=1-(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;for(let j=0;j<3;j++)d[i+j]=Math.round(bg[j]+(fg[j]-bg[j])*a)}ctx.putImageData(im,0,0)}
paper.replaceChildren(c)
}catch{if(g===generation){paper.textContent='Could not display this page. Try another page or file.'}}}
$('#back').onclick=()=>{generation++;pdf?.destroy();epub=pdf=book=null;reader.hidden=true;$('#home').hidden=false;paper.replaceChildren();page.textContent='';library()}
$('#save').onclick=()=>{if(currentMark){book.marks.splice(book.marks.indexOf(currentMark),1);note('Bookmark removed')}else{book.marks.push({pos:book.pos,label:pdf?'Page '+n:(epub?epub.sections[chapter].label+' · ':'')+page.textContent.slice(book.pos-(epub?epub.sections[chapter].start:0)).slice(0,75).trim()});note('Bookmark saved')}go(n,true)}
$('#prev').onclick=()=>go(n-1);$('#next').onclick=()=>go(n+1);$('#seek').oninput=e=>go(+e.target.value)
view.onclick=e=>{if(!getSelection().isCollapsed)return;let x=(e.clientX-view.getBoundingClientRect().left)/view.clientWidth;if(x<.32)go(n-1);else if(x>.68)go(n+1);else reader.classList.toggle('quiet')}
window.onkeydown=e=>{if(!book||$('dialog[open]')||['INPUT','SELECT'].includes(e.target.tagName))return;if(e.key==='ArrowLeft')go(n-1);if(e.key==='ArrowRight')go(n+1);if(e.key==='Escape')$('#back').click()}
const palettes={Night:[[244,238,227],[13,17,27]],Amber:[[239,174,89],[19,12,6]],Ember:[[255,0,0],[0,0,0]],Paper:[[52,39,29],[244,234,214]]}
for(let [name,[fg,bg]] of Object.entries(palettes)){let a=el('button');a.textContent=name;a.style.background='rgb('+bg+')';a.style.color='rgb('+fg+')';a.onclick=()=>{if(pdf)paper.replaceChildren();state.mode=name;style();layout()};$('#themes').append(a)}
function style(){document.documentElement.dataset.mode=state.mode;$('#shade').style.opacity=state.dim/100;for(let a of $('#themes').children)a.classList.toggle('chosen',a.textContent===state.mode);persist()}
for(let key of ['size','space','dim','zoom']){let input=$('#'+key);input.value=state[key];input.oninput=()=>{state[key]=+input.value;style();if(key!=='dim')layout()}}
for(let b of document.querySelectorAll('.settings'))b.onclick=()=>$('#prefs').showModal()
for(let b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close()
let resize;window.onresize=()=>{clearTimeout(resize);resize=setTimeout(layout,150)}
style();library()
import('./listen.js?v=1').then(({install})=>install({
 current(){
  const sections=epub?.sections||[{start:0,text:page.textContent}]
  function excerpt(pos){
   const s=sections[epub?chapterAt(pos):0]
   return s.text.slice(pos-s.start,pos-s.start+110).trim()
  }
  const sel=getSelection()
  return {book,sections,excerpt,notice:note,preview:excerpt(book.pos),selection:sel&&page.contains(sel.anchorNode)?sel.toString().slice(0,130):''}
 },
 jump(pos){
  book.pos=pos
  if(epub)showSection(chapterAt(pos))
  layout()
  const start=pos-(epub?epub.sections[chapter].start:0)
  const r=document.createRange()
  r.setStart(page.firstChild,start);r.setEnd(page.firstChild,Math.min(start+65,page.firstChild.length))
  if(window.CSS?.highlights&&window.Highlight)CSS.highlights.set('nocturne',new Highlight(r))
  else{getSelection().removeAllRanges();getSelection().addRange(r)}
 },
 persist
})).catch(()=>note('Listening controls could not load. Refresh to retry.'))

