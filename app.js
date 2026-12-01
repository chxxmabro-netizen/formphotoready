'use strict';
const $=id=>document.getElementById(id);

/* ---------- language ---------- */
let urdu=false;
try{urdu=localStorage.getItem('fpr_lang')==='ur'}catch(e){}
const T=(en,ur)=>urdu?ur:en;
function applyLang(){
  document.querySelectorAll('[data-ur]').forEach(e=>{if(e.dataset.en===undefined)e.dataset.en=e.textContent;e.textContent=urdu?e.dataset.ur:e.dataset.en});
  $('lang').textContent=urdu?'English':'Roman Urdu';
  fillPresets();pickTitle();
}
$('lang').onclick=()=>{urdu=!urdu;try{localStorage.setItem('fpr_lang',urdu?'ur':'en')}catch(e){}applyLang()};

/* ---------- helpers ---------- */
function say(text){const m=$('msg');m.textContent=text||'';m.hidden=!text;if(text)m.scrollIntoView({block:'nearest'})}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function loadImage(file){return new Promise((ok,no)=>{const url=URL.createObjectURL(file),im=new Image();im.onload=()=>{
  // keep very large camera pictures at a size every phone can handle
  const k=Math.min(1,3000/Math.max(im.naturalWidth,im.naturalHeight)),c=canvas(Math.max(1,Math.round(im.naturalWidth*k)),Math.max(1,Math.round(im.naturalHeight*k))),g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);ok(c)};
  im.onerror=()=>{URL.revokeObjectURL(url);no(new Error('image'))};im.src=url})}
const blobOf=(c,q)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('blob')),'image/jpeg',q));
// mark the JPEG as 300 DPI, which some forms and photo shops read
async function dpi300(blob){const b=new Uint8Array(await blob.arrayBuffer());
  if(b[2]===0xFF&&b[3]===0xE0&&b[6]===0x4A&&b[7]===0x46){b[13]=1;b[14]=1;b[15]=44;b[16]=1;b[17]=44}
  return new Blob([b],{type:'image/jpeg'})}
// best quality that fits under the limit
async function fit(c,limit){let best=await blobOf(c,.95);if(best.size<=limit)return{blob:best,ok:true};
  let lo=.05,hi=.95,found=null;for(let i=0;i<8;i++){const q=(lo+hi)/2,b=await blobOf(c,q);if(b.size<=limit){found=b;lo=q}else hi=q}
  if(found)return{blob:found,ok:true};const small=await blobOf(c,.05);return{blob:small,ok:small.size<=limit}}
// scale down in halves so small outputs stay sharp
function resample(src,sx,sy,sw,sh,w,h){let c=canvas(Math.max(1,Math.round(sw)),Math.max(1,Math.round(sh))),g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(src,-sx,-sy);
  while(c.width>w*2&&c.height>h*2){const d=canvas(Math.round(c.width/2),Math.round(c.height/2));d.getContext('2d').drawImage(c,0,0,d.width,d.height);c=d}
  const o=canvas(w,h),og=o.getContext('2d');og.imageSmoothingQuality='high';og.drawImage(c,0,0,w,h);return o}
// remove shadows and make paper white, keeping the ink dark
function cleanPaper(c){const w=c.width,h=c.height,g=c.getContext('2d'),img=g.getImageData(0,0,w,h),d=img.data;
  const cell=Math.max(8,Math.round(Math.max(w,h)/16)),nx=Math.ceil(w/cell),ny=Math.ceil(h/cell),paper=new Float32Array(nx*ny),gray=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)gray[i]=d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const v=[];for(let y=j*cell;y<Math.min(h,(j+1)*cell);y+=2)for(let x=i*cell;x<Math.min(w,(i+1)*cell);x+=2)v.push(gray[y*w+x]);v.sort((a,b)=>a-b);paper[j*nx+i]=v[Math.floor(v.length*.85)]||255}
  const at=(i,j)=>paper[Math.min(ny-1,Math.max(0,j))*nx+Math.min(nx-1,Math.max(0,i))];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const fx=x/cell-.5,fy=y/cell-.5,i=Math.floor(fx),j=Math.floor(fy),tx=fx-i,ty=fy-j;
    const bg=(at(i,j)*(1-tx)+at(i+1,j)*tx)*(1-ty)+(at(i,j+1)*(1-tx)+at(i+1,j+1)*tx)*ty;
    const r=gray[y*w+x]/Math.max(60,bg),k=Math.min(1,Math.max(0,(r-.5)/.33)),p=(y*w+x)*4;
    for(let n=0;n<3;n++){const ink=d[p+n]*.65;d[p+n]=ink+(255-ink)*k}}
  g.putImageData(img,0,0)}
const kbText=n=>(n/1024).toFixed(1)+' KB';
const urls={};
function link(a,blob,name){if(urls[a.id])URL.revokeObjectURL(urls[a.id]);urls[a.id]=URL.createObjectURL(blob);a.href=urls[a.id];a.download=name;return urls[a.id]}

/* ---------- photo and signature ---------- */
const PRESETS={
  photo:[['Passport 35×45 mm (413×531)','Passport 35×45 mm (413×531)',413,531],['2×2 inch (600×600)','2×2 inch (600×600)',600,600],['1×1.25 inch (300×375)','1×1.25 inch (300×375)',300,375],['Small form photo (200×230)','Chhoti form photo (200×230)',200,230],['Keep full photo, only reduce KB','Poori photo, sirf KB kam karein','full'],['My own size','Apna size','custom']],
  sign:[['Signature 300×100','Signature 300×100',300,100],['Signature 140×60','Signature 140×60',140,60],['Signature 600×200','Signature 600×200',600,200],['Thumb impression 240×240','Angoothe ka nishan 240×240',240,240],['My own size','Apna size','custom']]};
let mode='photo';
const state={photo:{img:null,preset:0,kb:50},sign:{img:null,preset:0,kb:20}};
const cur=()=>state[mode];
function fillPresets(){const s=$('preset');s.innerHTML='';PRESETS[mode==='sign'?'sign':'photo'].forEach((p,i)=>s.add(new Option(urdu?p[1]:p[0],i)));if(mode!=='pdf')s.value=cur().preset}
function pickTitle(){if(mode==='pdf')return;$('pickTitle').textContent=cur().img?T('Change picture','Tasveer badlein'):mode==='photo'?T('Choose photo','Photo chunein'):T('Choose a picture of your signature','Signature ki tasveer chunein')}
function target(){const p=PRESETS[mode][cur().preset],img=cur().img;
  if(p[2]==='full'){const k=Math.min(1,1600/Math.max(img.width,img.height));return{w:Math.round(img.width*k),h:Math.round(img.height*k)}}
  if(p[2]==='custom'){const n=id=>Math.min(4000,Math.max(20,Math.round(+$(id).value)||20));return{w:n('cw'),h:n('ch')}}
  return{w:p[2],h:p[3]}}

// view: zoom is relative to "just covers the frame"; cx, cy are the picture point in the middle
const view={zoom:1,cx:0,cy:0,fw:1,fh:1};
const maxZoom=6;
const scale=()=>{const i=cur().img;return Math.max(view.fw/i.width,view.fh/i.height)*view.zoom};
function clamp(){const i=cur().img,s=scale(),hw=view.fw/s/2,hh=view.fh/s/2;view.cx=Math.min(i.width-hw,Math.max(hw,view.cx));view.cy=Math.min(i.height-hh,Math.max(hh,view.cy))}
function resetView(){const i=cur().img;view.zoom=1;view.cx=i.width/2;view.cy=i.height/2;$('zoom').value=0;layout()}
function layout(){if(!cur()||!cur().img)return;const t=target(),maxW=Math.min(520,$('editor').clientWidth-58),maxH=340,k=Math.min(maxW/t.w,maxH/t.h),c=$('crop'),dpr=Math.min(2,window.devicePixelRatio||1);
  view.fw=t.w*k;view.fh=t.h*k;c.style.width=view.fw+'px';c.style.height=view.fh+'px';c.width=Math.round(view.fw*dpr);c.height=Math.round(view.fh*dpr);draw()}
function draw(){const i=cur().img,c=$('crop'),g=c.getContext('2d');clamp();const s=scale(),r=c.width/view.fw;
  g.setTransform(1,0,0,1,0,0);g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.setTransform(s*r,0,0,s*r,c.width/2-view.cx*s*r,c.height/2-view.cy*s*r);g.drawImage(i,0,0)}
function setZoom(z){view.zoom=Math.min(maxZoom,Math.max(1,z));$('zoom').value=Math.round(Math.log(view.zoom)/Math.log(maxZoom)*100);draw();stale()}
const stale=()=>{$('result').hidden=true};

const pts=new Map();let pinch=0;
$('crop').addEventListener('pointerdown',e=>{e.preventDefault();try{$('crop').setPointerCapture(e.pointerId)}catch(_){}pts.set(e.pointerId,{x:e.clientX,y:e.clientY});pinch=0});
$('crop').addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p||!cur().img)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(pts.size===1){const s=scale();view.cx-=dx/s;view.cy-=dy/s;draw();stale()}
  else{const [a,b]=[...pts.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch)setZoom(view.zoom*d/pinch);pinch=d}});
for(const n of['pointerup','pointercancel'])$('crop').addEventListener(n,e=>{pts.delete(e.pointerId);pinch=0});
$('crop').addEventListener('wheel',e=>{e.preventDefault();setZoom(view.zoom*(e.deltaY<0?1.08:.92))},{passive:false});
$('zoom').oninput=e=>setZoom(Math.pow(maxZoom,e.target.value/100));
$('rotate').onclick=()=>{const i=cur().img,c=canvas(i.height,i.width),g=c.getContext('2d');g.translate(c.width,0);g.rotate(Math.PI/2);g.drawImage(i,0,0);cur().img=c;stale();resetView()};
$('preset').onchange=e=>{cur().preset=+e.target.value;showCustom();stale();resetView()};
function showCustom(){$('custom').hidden=PRESETS[mode][cur().preset][2]!=='custom'}
$('cw').oninput=$('ch').oninput=()=>{stale();resetView()};
$('kb').oninput=e=>{cur().kb=+e.target.value;stale()};
$('chips').onclick=e=>{if(e.target.tagName==='BUTTON'){$('kb').value=cur().kb=+e.target.textContent;stale()}};
$('clean').onchange=stale;

$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;say('');const m=mode;
  try{const img=await loadImage(f);state[m].img=img;if(mode!==m)return;showEditor();resetView();stale()}
  catch(err){say(T('This picture could not be opened. Please use a JPG or PNG photo, or take a screenshot of it.','Ye tasveer nahi khuli. JPG ya PNG photo lagayein, ya us ka screenshot le lein.'))}};
function showEditor(){const s=cur();$('work').hidden=!s.img;pickTitle();fillPresets();$('kb').value=s.kb;$('cleanRow').hidden=mode!=='sign';showCustom()}

$('make').onclick=async()=>{say('');const btn=$('make');btn.disabled=true;
  try{const t=target(),s=scale(),sw=view.fw/s,sh=view.fh/s,full=PRESETS[mode][cur().preset][2]==='full';
    const limit=Math.max(5,+$('kb').value||50)*1024;
    let out=resample(cur().img,view.cx-sw/2,view.cy-sh/2,sw,sh,t.w,t.h);if(mode==='sign'&&$('clean').checked)cleanPaper(out);
    let r=await fit(out,limit);
    // a full photo may also get smaller in pixels to reach the limit
    for(let i=0;full&&!r.ok&&i<12;i++){out=resample(out,0,0,out.width,out.height,Math.max(40,Math.round(out.width*.82)),Math.max(40,Math.round(out.height*.82)));r=await fit(out,limit)}
    const blob=await dpi300(r.blob),name=(mode==='sign'?'signature':'photo')+'-'+out.width+'x'+out.height+'.jpg';
    $('preview').src=link($('download'),blob,name);
    $('info').textContent=(r.ok?'✅ ':'⚠️ ')+out.width+' × '+out.height+' px · '+kbText(blob.size)+' · JPG';
    $('result').hidden=false;
    if(!r.ok)say(T('This size cannot go that low. Choose a bigger KB limit or fewer pixels.','Ye size itna chhota nahi ho sakta. KB barhayein ya pixel kam karein.'));
    $('result').scrollIntoView({block:'nearest',behavior:'smooth'})}
  catch(err){say(T('Something went wrong. Try a smaller picture.','Kuch ghalat hua. Chhoti tasveer se koshish karein.'))}
  btn.disabled=false};

/* ---------- PDF ---------- */
const docs=[];
function listDocs(){const l=$('list');l.innerHTML='';docs.forEach((d,i)=>{const li=document.createElement('li'),im=new Image(),n=document.createElement('span');im.src=d.thumb;im.alt='';n.textContent=(i+1)+'. '+d.name;li.append(im,n);
  for(const[label,title,off,fn]of[['↑','Move up',i===0,()=>{docs.splice(i-1,0,...docs.splice(i,1))}],['↓','Move down',i===docs.length-1,()=>{docs.splice(i+1,0,...docs.splice(i,1))}],['⟳','Rotate',false,()=>{const s=d.img,c=canvas(s.height,s.width),g=c.getContext('2d');g.translate(c.width,0);g.rotate(Math.PI/2);g.drawImage(s,0,0);d.img=c;d.thumb=thumbOf(c)}],['✕','Remove',false,()=>docs.splice(i,1)]]){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.disabled=off;b.onclick=()=>{fn();$('pdfResult').hidden=true;listDocs()};li.append(b)}
  l.append(li)});$('pdfWork').hidden=!docs.length}
const thumbOf=c=>resample(c,0,0,c.width,c.height,Math.max(1,Math.round(c.width*108/Math.max(c.width,c.height))),Math.max(1,Math.round(c.height*108/Math.max(c.width,c.height)))).toDataURL('image/jpeg',.7);
$('files').onchange=async e=>{const fs=[...e.target.files];e.target.value='';say('');let bad=0;
  for(const f of fs){if(docs.length>=20){say(T('20 pictures is the limit for one PDF.','Ek PDF mein zyada se zyada 20 tasveerein.'));break}
    try{const img=await loadImage(f);docs.push({name:f.name,img,thumb:thumbOf(img)})}catch(err){bad++}}
  if(bad)say(T(bad+' picture(s) could not be opened. Use JPG or PNG.',bad+' tasveer nahi khuli. JPG ya PNG lagayein.'));$('pdfResult').hidden=true;listDocs()};
$('per').onchange=$('pdfkb').oninput=()=>{$('pdfResult').hidden=true};

// a small PDF writer: A4 pages holding JPEG pictures
async function buildPdf(pics,per){const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const push=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.length};
  const obj=(n,body,stream)=>{offs[n]=len;push(n+' 0 obj\n'+body+'\n');if(stream){push('stream\n');push(stream);push('\nendstream\n')}push('endobj\n')};
  const pages=[];for(let i=0;i<pics.length;i+=per)pages.push(pics.slice(i,i+per));
  push('%PDF-1.4\n');let n=3;const kids=[];
  for(const group of pages){const page=n++,content=n++,names=[];let ops='';
    for(let k=0;k<group.length;k++){const p=group[k],id=n++,W=595,H=842,m=28,boxH=per===2?(H-m*3)/2:H-m*2,boxW=W-m*2,s=Math.min(boxW/p.w,boxH/p.h),w=p.w*s,h=p.h*s,x=(W-w)/2,y=per===2?(k===0?H-m-boxH:m)+(boxH-h)/2:(H-h)/2;
      names.push('/Im'+k+' '+id+' 0 R');ops+='q '+w.toFixed(2)+' 0 0 '+h.toFixed(2)+' '+x.toFixed(2)+' '+y.toFixed(2)+' cm /Im'+k+' Do Q\n';
      obj(id,'<< /Type /XObject /Subtype /Image /Width '+p.w+' /Height '+p.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.data.length+' >>',p.data)}
    const body=enc.encode(ops);obj(content,'<< /Length '+body.length+' >>',body);
    obj(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << '+names.join(' ')+' >> >> /Contents '+content+' 0 R >>');kids.push(page+' 0 R')}
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>');
  const start=len;push('xref\n0 '+n+'\n0000000000 65535 f \n');for(let i=1;i<n;i++)push(String(offs[i]).padStart(10,'0')+' 00000 n \n');
  push('trailer\n<< /Size '+n+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');
  return{blob:new Blob(parts,{type:'application/pdf'}),pages:pages.length}}

$('makePdf').onclick=async()=>{say('');const btn=$('makePdf');btn.disabled=true;
  try{const limit=Math.max(50,+$('pdfkb').value||500)*1024,per=+$('per').value;let out=null,ok=false;
    // try the sharpest version first, then smaller ones
    for(const[side,q]of[[2200,.9],[2000,.82],[1700,.75],[1500,.65],[1300,.55],[1100,.5],[950,.45],[800,.4],[650,.35],[500,.3]]){
      const pics=[];for(const d of docs){const k=Math.min(1,side/Math.max(d.img.width,d.img.height)),c=resample(d.img,0,0,d.img.width,d.img.height,Math.max(1,Math.round(d.img.width*k)),Math.max(1,Math.round(d.img.height*k)));
        pics.push({w:c.width,h:c.height,data:new Uint8Array(await(await blobOf(c,q)).arrayBuffer())})}
      out=await buildPdf(pics,per);if(out.blob.size<=limit){ok=true;break}}
    link($('pdfDownload'),out.blob,'documents.pdf');
    $('pdfInfo').textContent=(ok?'✅ ':'⚠️ ')+out.pages+' '+T(out.pages>1?'pages':'page','page')+' · '+kbText(out.blob.size)+' · PDF';
    $('pdfResult').hidden=false;
    if(!ok)say(T('The PDF is still bigger than your limit. Use fewer pictures or a bigger limit.','PDF abhi bhi limit se bari hai. Tasveerein kam karein ya limit barhayein.'));
    $('pdfResult').scrollIntoView({block:'nearest',behavior:'smooth'})}
  catch(err){say(T('Could not make the PDF. Try fewer pictures.','PDF nahi bani. Kam tasveerein lagayein.'))}
  btn.disabled=false};

/* ---------- tabs ---------- */
function open(tab){mode=tab;say('');document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab));
  $('editor').hidden=tab==='pdf';$('pdf').hidden=tab!=='pdf';if(tab!=='pdf'){stale();showEditor();layout()}}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>open(b.dataset.tab));
addEventListener('resize',()=>{if(mode!=='pdf')layout()});
applyLang();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
