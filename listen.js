const words=s=>s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f’']/gu,'').match(/[\p{L}\p{N}]+/gu)||[]
function indexBook(sections){
 const list=[],starts=[]
 for(const s of sections)for(const m of s.text.matchAll(/[\p{L}\p{M}\p{N}’']+/gu)){
  const w=words(m[0])[0]
  if(w){list.push(w);starts.push(s.start+m.index)}
 }
 if(!list.length)throw Error('No searchable text in this book.')
 return {list,starts,flat:' '+list.join(' ')+' '}
}
function closest(starts,pos){
 let lo=0,hi=starts.length-1
 while(lo<hi){let m=(lo+hi)>>1;if(starts[m]<pos)lo=m+1;else hi=m}
 return lo
}
function findWords(idx,phrase){
 const query=words(phrase)
 if(query.length<3)throw Error('Enter at least three consecutive words.')
 const needle=' '+query.join(' ')+' ',at=idx.flat.indexOf(needle)
 if(at<0)throw Error('No match. Try fewer words or skip names that sound similar.')
 if(idx.flat.indexOf(needle,at+1)>=0)throw Error('Multiple matches. Include a few more words.')
 let count=0
 for(let i=0;i<at;i++)if(idx.flat[i]===' ')count++
 return count
}
function seconds(s){
 if(!/^\d+(?::[0-5]?\d){0,2}([.,]\d+)?$/.test(s.trim()))throw Error('Use a time like 1:23:45.')
 return s.trim().replace(',','.').split(':').reduce((sum,x)=>sum*60+Number(x),0)
}
function clock(t){t=Math.max(0,Math.floor(t));return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':')}
function parseVideo(s){
 const u=new URL(s.trim()),host=u.hostname.replace(/^(www\.|m\.|music\.)/,'')
 const id=host==='youtu.be'?u.pathname.split('/')[1]:['youtube.com','youtube-nocookie.com'].includes(host)?(u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|live|shorts)\/([^/]+)/)?.[1]):''
 if(!/^[\w-]{11}$/.test(id||''))throw Error('Paste a YouTube video link.')
 const time=u.searchParams.get('t')||u.searchParams.get('start')||u.hash.slice(3)||'0'
 const match=time.match(/^(?:(\d+)h)?(?:(\d+)m)?(\d+)s?$/)
 return {id,time:match?Number(match[1]||0)*3600+Number(match[2]||0)*60+Number(match[3]):/^\d+(:\d+){1,2}$/.test(time)?seconds(time):0}
}
function matchCaptions(idx,source){
 const cues=[]
 for(let line of source.replace(/\r/g,'').split('\n')){
  line=line.replace(/<[^>]*>/g,'').trim()
  if(!line||/^\d+$/.test(line))continue
  const m=line.match(/^\[?(\d+:\d{1,2}(?::\d{1,2})?(?:[.,]\d+)?)\]?(?:\s*-->\s*\S+.*)?\s*(.*)$/)
  if(m)cues.push({t:seconds(m[1]),text:m[2]})
  else if(cues.length)cues.at(-1).text+=' '+line
 }
 if(!cues.length)throw Error('Include timestamps such as 0:32 before each line.')
 const wanted=new Map(),all=[]
 for(const cue of cues){cue.start=all.length;all.push(...words(cue.text))}
 for(const cue of cues)for(let j=0;j<3&&cue.start+j+5<=all.length;j++)wanted.set(all.slice(cue.start+j,cue.start+j+5).join(' '),null)
 for(let i=0;i+5<=idx.list.length;i++){
  const key=idx.list.slice(i,i+5).join(' ')
  if(wanted.has(key))wanted.set(key,wanted.get(key)===null?i:-1)
 }
 let pairs=[]
 for(const cue of cues){
  for(let j=0;j<3;j++){
   const hit=wanted.get(all.slice(cue.start+j,cue.start+j+5).join(' '))
   if(hit!=null&&hit>=j){pairs.push([cue.t,hit-j]);break}
  }
 }
 // Reject isolated matches and keep a sequence in reading order.
 let good=[]
 for(let i=0;i<pairs.length;i++){
  const [t,w]=pairs[i],last=good.at(-1)
  if(last&&(t<=last[0]||w<=last[1]))continue
  if(pairs.slice(Math.max(0,i-3),i+4).some(([a,b])=>Math.abs(a-t)<180&&(b-w)/(a-t)>.3&&(b-w)/(a-t)<6))good.push([t,w])
 }
 if(good.length<2)throw Error('Too few matching lines. Check the recording or use Find words.')
 return good
}
function estimate(points,x,reverse=false){
 if(!points.length)return null
 const a=reverse?1:0,b=1-a
 let i=points.findIndex(p=>p[a]>=x)
 if(i>=0&&points[i][a]===x)return {value:points[i][b],exact:true}
 let left=points[i<0?points.length-1:Math.max(0,i-1)],right=points[i<0?points.length-1:i]
 let rate=left===right?(reverse?1/2.5:2.5):(right[b]-left[b])/(right[a]-left[a])
 return {value:Math.max(0,left[b]+(x-left[a])*rate),exact:false}
}
let ytReady
function youtube(){
 if(window.YT?.Player)return Promise.resolve(window.YT)
 if(!ytReady)ytReady=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  let fail=()=>{ytReady=null;reject(Error('Player unavailable. Open YouTube and enter the time manually.'))}
  let timer=setTimeout(fail,12000)
  window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT)}
  script.onerror=()=>{clearTimeout(timer);fail()}
  script.src='https://www.youtube.com/iframe_api'
  document.head.append(script)
 })
 return ytReady
}
export function install({current,jump,persist}){
 const style=document.createElement('style')
 style.textContent=`
 #audioPanel{width:min(94vw,540px);max-height:92dvh;padding:18px;overflow:auto}
 #audioPanel input,#audioPanel textarea{width:100%;font:16px system-ui;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:9px;padding:10px;min-height:44px}
 #audioPanel button,#audioPanel a{background:var(--bg);color:var(--fg);font:500 14px system-ui;padding:10px;border-radius:10px;text-align:center}
 #audioPanel .primary{background:var(--gold);color:var(--bg)}
 #audioPanel .line{display:flex;gap:8px;align-items:center;margin:9px 0}
 #audioPanel p{margin:8px 0} #audioPanel summary{cursor:pointer;padding:12px 0;color:var(--gold)}
 #audioPanel details{border-top:1px solid var(--line)} #audioPanel iframe{display:block;width:100%;aspect-ratio:16/9;min-height:200px;height:auto;border:none}
 #audioPanel output{display:block;font-size:14px;color:var(--gold);line-height:1.5;margin:10px 0}
 #audioPanel #audioTime{font-variant-numeric:tabular-nums;max-width:128px}
 #audioPanel #snippet{font:18px/1.45 Georgia;overflow-wrap:anywhere}
 #audioPanel a{text-decoration:underline} #audioPanel .wide{width:100%}
 #audioPanel [hidden]{display:none!important} #listen{flex-shrink:0}
 ::highlight(nocturne){background:color-mix(in srgb,var(--gold) 28%,transparent);text-decoration:underline}
 `
 document.head.append(style)
 const btn=document.createElement('button')
 btn.hidden=document.querySelector('#paper').hidden===false&&!document.querySelector('#reader').hidden;btn.id='listen';btn.ariaLabel='Listen';btn.title='Listen'
 btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></svg>'
 document.querySelector('#save').before(btn)
 const panel=document.createElement('dialog')
 panel.id='audioPanel';panel.setAttribute('aria-label','Audiobook')
 panel.innerHTML=`
 <div class="row"><h2>Audiobook</h2><button id="closeAudio" aria-label="Close audiobook">✕</button></div>
 <p id="audioBook"></p>
 <div id="screen"></div>
 <details id="source"><summary>YouTube recording</summary>
 <div class="line"><input id="url" aria-label="YouTube link" placeholder="Paste a YouTube link" type="url"><button id="connect">Connect</button></div>
 <p>Connecting loads YouTube’s player. Each recording keeps its own saved times on this device.</p></details>
 <div id="controls" hidden>
 <div class="line"><input id="audioTime" aria-label="Time in recording" placeholder="0:00:00"><button id="seekAudio">Go</button><a id="external" target="_blank" rel="noopener">YouTube ↗</a></div>
 <div class="line"><button id="toBook" class="primary">Read from here</button><button id="toAudio">Listen from page</button></div>
 <p id="syncState"></p>
 </div>
 <output id="audioNotice" aria-live="polite"></output>
 <p id="snippet"></p>
 <details id="sync"><summary>Match a passage</summary>
 <p>Pause at the beginning of a phrase. Enter the time above if you listened elsewhere. Type a few consecutive words to find them in the book.</p>
 <div class="line"><input id="phrase" placeholder="Words you heard" aria-label="Words you heard"><button id="find">Find</button></div>
 <p id="found"></p>
 <button id="useFound" class="primary wide" hidden>Read at this passage</button>
 <button id="anchor" class="wide">Match current page to this time</button>
 </details>
 <details id="transcript"><summary>Match timestamped captions</summary>
 <p>Paste timestamped lines from this recording or choose an SRT or VTT file. Matching runs on your device and replaces earlier matches for this recording.</p>
 <textarea id="lines" rows="4" placeholder="0:00 First line of narration…&#10;0:06 Next line…"></textarea>
 <input type="file" id="subs" aria-label="Select captions" accept=".srt,.vtt,.txt">
 <button class="primary wide" id="match">Match captions to book</button>
 </details>
 <button id="reset" class="wide">Clear matches</button>`
 document.body.append(panel)
 const setup=new URLSearchParams(location.hash.slice(1))
 const requested=setup.get('listen'),target=setup.get('book')?.toLowerCase()
 const validLink=/^[\w-]{11}$/.test(requested||'')&&target&&target.length<90
 if(validLink){
  const tip=document.createElement('p')
  tip.textContent='Audiobook ready for '+setup.get('book')+'. Open the book and tap the headphones to connect.'
  tip.style.cssText='color:var(--gold);text-align:center'
  document.querySelector('#hero').before(tip)
 }
 const q=id=>panel.querySelector('#'+id),say=s=>q('audioNotice').textContent=s
 let idx,context,track,player,timer,serial=0,found=null,manual=false
 const points=()=>track?.points||[]
 function position(value,reverse=false){
  if(points().length)return estimate(points(),value,reverse)
  const duration=player?.getDuration?.()||track?.duration
  if(!duration)return null
  if(!confirm('No matched passages yet. Estimate by percentage of the recording? Introductions, narration speed and different editions can shift this by many pages.'))return null
  return {value:reverse?value/idx.starts.length*duration:value/duration*idx.starts.length,exact:false}
 }
 function save(){if(track&&context){track.page=context.book.pos;persist()}}
 function time(t){
  track.time=Math.max(0,Math.floor(t));q('audioTime').value=clock(track.time)
  q('external').href='https://www.youtube.com/watch?v='+track.id+'&t='+track.time+'s'
 }
 function status(){
  const n=points().length
  q('controls').hidden=!track
  q('anchor').hidden=q('transcript').hidden=!track
  q('reset').hidden=!n
  q('source').open=!track
  q('sync').open=!n||!!context.selection
  q('syncState').textContent=n?n+' saved match'+(n===1?'.':'es • Times between matches are estimates.'):'Match a passage for accuracy. Without matches, jumps use the recording’s duration when available.'
  if(n)q('syncState').textContent+=' Outside saved times, estimates use 150 words/minute.'
  q('useFound').textContent=track?'Save time and read here':'Read at this passage'
 }
 function stop(){
  serial++;clearInterval(timer);player?.destroy?.();player=null;q('screen').replaceChildren()
 }
 function sample(){
  if(track&&!manual&&player?.getCurrentTime&&[1,2,0].includes(player.getPlayerState())){
   track.duration=player.getDuration()||track.duration;time(player.getCurrentTime());save()
  }
 }
 async function load(){
  stop();manual=false;status();time(track.time)
  const version=serial
  const yt=await youtube()
  if(!panel.open||version!==serial)return
  const tile=document.createElement('div');q('screen').append(tile)
  player=new yt.Player(tile,{videoId:track.id,width:'100%',height:230,playerVars:{start:track.time,playsinline:1,origin:location.origin},
    events:{onStateChange:e=>{if(version!==serial)return;if(e.data===1)manual=false;sample()},
    onError:()=>{if(version===serial)say('This recording cannot play here. Use YouTube ↗ and enter your timestamp manually.')}}})
  timer=setInterval(sample,2000)
 }
 function seek(t){
  manual=false;time(t);save()
  if(player?.seekTo){manual=true;player.seekTo(track.time,true);player.playVideo?.()}
  else say('Time saved. Tap YouTube ↗ to open at this point.')
 }
 function getTime(){
  if(manual)return seconds(q('audioTime').value)
  sample();return track.time
 }
 function anchor(w){
  if(!track)return
  const t=getTime()
  const rest=points().filter(([a,b])=>a!==t&&b!==w)
  if(rest.some(([a,b])=>(a-t)*(b-w)<0))throw Error('That conflicts with a saved match. Check the time or clear matches first.')
  track.points=[...rest,[t,w]].sort((a,b)=>a[0]-b[0])
  time(t);manual=true;save();status()
 }
 function readAt(w){
  const pos=idx.starts[Math.min(idx.starts.length-1,Math.max(0,Math.round(w)))]
  manual=true;stop();panel.close();jump(pos)
  if(track){track.page=pos;persist()}
 }
 function fromPage(){
  const m=position(closest(idx.starts,context.book.pos),true)
  if(!m)throw Error('Match a passage first so the player knows where to start.')
  say((m.exact?'Matched time at ':'Estimated time near ')+clock(m.value))
  return m.value
 }
 function action(id,fn){q(id).onclick=async()=>{try{await fn()}catch(err){say(err.message)}}}
 action('closeAudio',()=>panel.close())
 panel.onclose=()=>{sample();stop();save();idx=null;context=null;track=null;q('lines').value='';q('subs').value=''}
 window.addEventListener('pagehide',()=>{if(panel.open)sample()})
 btn.onclick=async()=>{
  try{
   context=current();found=null;manual=false
   idx=indexBook(context.sections)
   const b=context.book
   track=b.tracks?.['yt-'+b.activeVideo]
   q('audioBook').textContent=b.name
   q('snippet').textContent='“'+context.preview+'…”'
   q('phrase').value=context.selection||'';q('found').textContent='';q('useFound').hidden=true
   q('url').value=track?'https://youtu.be/'+track.id:''
   q('transcript').open=false;say('');status()
   if(validLink&&b.name.toLowerCase().includes(target)&&track?.id!==requested){
    const start=Math.max(0,Number(setup.get('t'))||0)
    q('url').value='https://youtu.be/'+requested+'?t='+start
    q('source').open=true
    say('Recording ready at '+clock(start)+'. Tap Connect or edit the link first.')
   }
   panel.showModal();panel.scrollTop=0
   if(track){
    if(points().length&&track.page!==b.pos)track.time=Math.floor(fromPage())
    await load()
   }
  }catch(err){if(panel.open)say(err.message);else alert(err.message)}
 }
 action('connect',async()=>{
  const {id,time:start}=parseVideo(q('url').value)
  sample();stop()
  const b=context.book
  b.tracks??={};b.activeVideo=id
  track=b.tracks['yt-'+id]??={id,time:start,page:b.pos,points:[]}
  if(start)track.time=start
  if(validLink&&id===requested&&Number(setup.get('duration'))>0&&Number(setup.get('duration'))<604800)track.duration=Number(setup.get('duration'))
  save();say('');await load()
 })
 q('audioTime').onblur=()=>{if(manual&&track){try{time(getTime());save()}catch{}}}
 q('audioTime').onfocus=()=>{manual=true;player?.pauseVideo?.()}
 q('audioTime').oninput=()=>{manual=true;try{q('external').href='https://www.youtube.com/watch?v='+track.id+'&t='+Math.floor(getTime())+'s'}catch{}}
 action('seekAudio',()=>seek(getTime()))
 action('toAudio',()=>seek(fromPage()))
 action('toBook',()=>{
  const t=getTime(),m=position(t)
  if(!m){q('sync').open=true;throw Error('Enter a phrase you just heard to locate your place.')}
  if(m.value>=idx.list.length||(points().length&&m.value===0&&t<points()[0][0]&&points()[0][1]===0))throw Error('Estimate outside the book. Match another phrase.')
  time(t);readAt(m.value)
  if(!m.exact)context.notice('Estimated position • check the highlighted words')
 })
 q('phrase').onfocus=()=>player?.pauseVideo?.()
 q('phrase').oninput=()=>{found=null;q('useFound').hidden=true;q('found').textContent=''}
 action('find',()=>{
  player?.pauseVideo?.()
  found=findWords(idx,q('phrase').value)
  q('found').textContent='“'+context.excerpt(idx.starts[found])+'…”'
  q('useFound').hidden=false;say('Passage found. Check the time before saving.')
 })
 action('useFound',()=>{if(found!==null){anchor(found);readAt(found)}})
 action('anchor',()=>{anchor(closest(idx.starts,context.book.pos));say('Matched this position to '+clock(track.time))})
 action('match',async()=>{
  const f=q('subs').files[0]
  const active=track
  if(f?.size>8000000)throw Error('Choose a captions file under 8 MB.')
  const raw=f?await f.text():q('lines').value
  if(!panel.open||active!==track)return
  const matches=matchCaptions(idx,raw)
  if(points().length&&!confirm('Replace saved matches for this recording?'))return
  track.points=matches;save();status();q('transcript').open=false
  say(matches.length+' passages matched, '+clock(matches[0][0])+' – '+clock(matches.at(-1)[0])+'.')
 })
 action('reset',()=>{if(confirm('Clear time matches for this recording?')){track.points=[];save();status();say('Matches cleared.')}})
}