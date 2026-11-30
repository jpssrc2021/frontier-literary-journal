const menuButton=document.querySelector('.menu-toggle');const nav=document.querySelector('.site-nav');if(menuButton&&nav){menuButton.addEventListener('click',()=>{const open=nav.classList.toggle('open');menuButton.setAttribute('aria-expanded',String(open));menuButton.textContent=open?'Close':'Menu'});nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{nav.classList.remove('open');menuButton.setAttribute('aria-expanded','false');menuButton.textContent='Menu'}));}
const year=document.getElementById('year');if(year)year.textContent=new Date().getFullYear();

async function loadEditorialBoard(){
 const target=document.getElementById('editorial-grid'); if(!target)return;
 const api='https://api.github.com/repos/jpssrc2021/frontier-literary-journal/contents/content/editorial-board?ref=main';
 const rawBase='https://raw.githubusercontent.com/jpssrc2021/frontier-literary-journal/main/';
 const parse=(source)=>{const match=source.match(/^---\\s*\\n([\\s\\S]*?)\\n---/);if(!match)return null;const meta={};match[1].split(/\\r?\\n/).forEach(line=>{const m=line.match(/^([\\w-]+):\\s*(.*)$/);if(m)meta[m[1]]=m[2].replace(/^["']|["']$/g,'').trim();});return meta;};
 try{
  const response=await fetch(api,{headers:{Accept:'application/vnd.github+json'}});
  if(!response.ok)throw new Error('Editorial records unavailable');
  const files=(await response.json()).filter(x=>x.type==='file'&&x.name.endsWith('.md'));
  const people=(await Promise.all(files.map(async file=>{const r=await fetch(rawBase+file.path);if(!r.ok)return null;const m=parse(await r.text());return m?{...m,slug:file.name.replace(/\\.md$/,'')}:null;}))).filter(Boolean);
  people.sort((a,b)=>(Number(a['display_order']||99)-Number(b['display_order']||99))||String(a.title||'').localeCompare(String(b.title||'')));
  target.innerHTML='';
  people.forEach(person=>{
   const card=document.createElement('article');card.className='editor-card';
   const photo=document.createElement('div');photo.className='editor-photo';
   if(person.photo){const img=document.createElement('img');img.src=person.photo.startsWith('http')?person.photo:new URL(person.photo.replace(/^\\//,''),location.origin+'/').href;img.alt='Portrait of '+(person.title||'editor');img.loading='lazy';img.onerror=()=>{photo.innerHTML='<span>'+initials(person.title)+'</span>';};photo.appendChild(img);}
   else{const placeholder=document.createElement('span');placeholder.textContent=initials(person.title);photo.appendChild(placeholder);}
   const name=document.createElement('h3');name.textContent=person.title||'Editorial Team';
   const position=document.createElement('p');position.className='editor-position';position.textContent=person.position||'Editorial Member';
   card.append(photo,name,position);
   if(person.institution){const institution=document.createElement('p');institution.className='editor-institution';institution.textContent=person.institution;card.appendChild(institution);}
   target.appendChild(card);
  });
  if(!people.length)target.innerHTML='<p class="publisher-note">Editorial profiles will appear here once added in the Content Manager.</p>';
 }catch(error){target.innerHTML='<p class="publisher-note">Editorial profiles are temporarily unavailable. Please refresh the page later.</p>';}
}
function initials(name){return String(name||'FLJ').split(/\\s+/).filter(Boolean).slice(0,2).map(x=>x.replace(/[^A-Za-z]/g,'').charAt(0)).join('').toUpperCase()||'FLJ';}
loadEditorialBoard();
/* Apply the logo selected in Decap CMS > Website Settings. */
async function loadSiteBranding(){
 const holder=document.getElementById('site-logo-wrap');
 if(!holder)return;
 try{
  const response=await fetch('/content/site-settings.yml',{cache:'no-store'});
  if(!response.ok)throw new Error('Site settings unavailable');
  const settings=await response.text();
  const match=settings.match(/^logo:\s*["']?([^\\r\\n"']+)["']?\s*$/m);
  if(!match||!match[1].trim())return;
  const logoPath=match[1].trim();
  const image=document.createElement('img');
  image.src=logoPath.startsWith('http')?logoPath:(logoPath.startsWith('/')?logoPath:'/'+logoPath);
  image.alt='Frontier Literary Journal logo';
  image.className='site-logo-image';
  image.onload=()=>{holder.replaceChildren(image);holder.classList.add('has-logo');};
  image.onerror=()=>{console.warn('FLJ logo image could not be loaded:',image.src);};
 }catch(error){console.warn('FLJ branding could not be loaded:',error);}
}
loadSiteBranding();
