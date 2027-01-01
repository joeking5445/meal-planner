// The planner's screens. Data comes from /api (see src/worker.js).
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const AISLES=['Produce','Meat and seafood','Dairy and eggs','Pasta, grains and bread','Sauces, cans and jars','Spices, oils and baking','Other'];
const GUESS=[[4,/sauce|broth|stock|salsa|marinara|canned|vinegar|aminos|juice|beans|soy|jar|tamari/],[5,/salt|black pepper|flakes|powder|dried|cumin|paprika|\boil\b|flour|sugar|starch|spray|yeast|ground ginger|seeds?\b|flax/],[1,/chicken|beef|turkey|pork|sausage|steak|shrimp|salmon|fish|bacon|lamb|tofu|cod/],[2,/milk|cheese|butter|egg|yogurt|cream|parm|pecorino/],[3,/pasta|rice|bread|tortilla|noodle|fettuccine|orecchiette|cracker|quinoa|bun/],[0,/onion|garlic|pepper|broccoli|kale|spinach|carrot|potato|zucchini|avocado|scallion|shallot|parsley|cilantro|ginger|lemon|lime|lettuce|tomato|parsnip|mushroom|greens|basil|apple|banana|cucumber|celery|squash/]];
const guess=n=>AISLES[(GUESS.find(g=>g[1].test(n.toLowerCase()))||[6])[0]];
const SWAP=[[/ground/i,['Ground chicken','Ground turkey','Ground beef','Ground pork']],[/sausage/i,['Chicken sausage','Pork sausage','Turkey sausage','Plant-based sausage']],[/chicken|beef|steak|pork|turkey|shrimp|salmon|tofu/i,['Chicken breast','Chicken thighs','Sirloin steak','Shrimp','Pork tenderloin','Tofu']]];
let S={view:'meals',q:'',tag:'',sheet:null},R={},W={},X={},C={},rev=-1,busy=0,blob=null,loaded=false,tt;
const today=()=>{const d=new Date;return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const copy=o=>JSON.parse(JSON.stringify(o)),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const toast=m=>{const t=$('toast');($('dlg').open?$('dlg'):document.body).append(t);t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,3200)};
/* server: screen updates first, then saves go out one at a time, in order */
const api=async(path,opts)=>{let r;try{r=await fetch('/api/'+path,opts)}catch{throw Error('no connection')}
 if(r.status===401){location.href='/login';throw Error('please log in again')}
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'try again');return j};
const post=(path,data)=>api(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
const M={recipes:()=>R,week:()=>W,extras:()=>X,checks:()=>C};let line=Promise.resolve();
const load=async()=>{if(busy)return;const j=await api('state?rev='+rev);if(busy)return;if(j.rev!==rev){rev=j.rev;R=j.recipes;W=j.week;X=j.extras;C=j.checks;loaded=true;draw()}};
const saveAll=ops=>{for(const{col,id,data}of ops){const m=M[col]();if(data===null)delete m[id];else m[id]=data}draw();busy++;
 return line=line.then(()=>post('ops',{ops})).then(()=>{busy--;return true},e=>{busy--;rev=-1;toast('Couldn’t save: '+e.message);load().catch(()=>{});return false})};
const save=(col,id,data)=>saveAll([{col,id,data}]);
/* amounts */
const FR={'½':.5,'¼':.25,'¾':.75,'⅓':1/3,'⅔':2/3,'⅛':.125,'⅜':.375,'⅝':.625,'⅞':.875};
const U={teaspoon:'tsp',teaspoons:'tsp',tsps:'tsp',tablespoon:'tbsp',tablespoons:'tbsp',tbsps:'tbsp',cups:'cup',pound:'lb',pounds:'lb',lbs:'lb',ounce:'oz',ounces:'oz',cloves:'clove',cans:'can',jars:'jar',gallon:'gal',gallons:'gal',bunches:'bunch',packages:'package',bags:'bag'};
const NUM='(\\d+(?:\\.\\d+)?\\s*[½¼¾⅓⅔⅛⅜⅝⅞]|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?|[½¼¾⅓⅔⅛⅜⅝⅞])';
const num=s=>{let v=0;s=s.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g,c=>{v+=FR[c];return''}).trim();for(const p of s.split(/\s+/).filter(Boolean)){const a=p.split('/');v+=a[1]?a[0]/a[1]:+a[0]}return v};
const parseAmt=a=>{const m=String(a||'').trim().match(new RegExp('^'+NUM+'\\s*([a-z]*)\\.?$','i'));if(!m)return null;const u=m[2].toLowerCase();return{v:num(m[1]),u:U[u]||u}};
const fmt=v=>{const w=Math.floor(v+.02),f=v-w;if(f<.03)return''+w;for(const k in FR)if(Math.abs(f-FR[k])<.045)return(w||'')+k;return''+(Math.round(v*10)/10)};
const VOL={tsp:1,tbsp:3,cup:48},WT={oz:1,lb:16},PL={cup:'cups',clove:'cloves',can:'cans',jar:'jars',bag:'bags',package:'packages'};
const lab=(v,u)=>fmt(v)+(u?' '+(v>1.02&&PL[u]||u):'');
const sum=as=>{const g={},raw=[];for(const a of as.flatMap(x=>String(x||'').split(' + '))){if(!a)continue;const p=parseAmt(a);if(!p){raw.includes(a)||raw.push(a);continue}const k=VOL[p.u]?'V':WT[p.u]?'W':p.u;g[k]=(g[k]||0)+p.v*(VOL[p.u]||WT[p.u]||1)}
 return Object.entries(g).map(([k,v])=>k==='V'?(v>=12?lab(v/48,'cup'):v>=3?lab(v/3,'tbsp'):lab(v,'tsp')):k==='W'?(v>=16?lab(v/16,'lb'):lab(v,'oz')):lab(v,k)).concat(raw).join(' + ')};
const parseLine=l=>{l=l.replace(/^[-•*\s]+/,'').trim();const m=l.match(new RegExp('^'+NUM+'\\s*(.*)$'));let amt='',name=l;if(m){amt=m[1];name=m[2];const u=name.match(/^([a-z]+)\.?\s+(.+)$/i);if(u&&(U[u[1].toLowerCase()]||Object.values(U).includes(u[1].toLowerCase()))){amt+=' '+u[1];name=u[2]}}
 const c=name.indexOf(',');let note='';if(c>0){note=name.slice(c+1).trim();name=name.slice(0,c)}name=name.trim();name=name[0]?.toUpperCase()+name.slice(1);return{name,amt,note,aisle:guess(name)}};
const key=n=>n.toLowerCase().trim().replace(/oes\b/g,'o').replace(/([a-z]{3})s\b/g,'$1').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'x';
const items=()=>{const g={};const put=(i,src)=>{const k=key(i.name);(g[k]??={k,name:i.name,aisle:i.aisle||'Other',as:[],src:[]}).as.push(i.amt);if(!g[k].src.includes(src))g[k].src.push(src)};
 for(const id in W)for(const i of W[id].ings||[])if(i.on)put(i,W[id].name);for(const id in X)put(X[id],'Added by you');
 return Object.values(g).map(i=>({...i,amt:sum(i.as)})).map(i=>({...i,done:!!C[i.k]&&C[i.k].amt===i.amt}))};
const plain=()=>items().filter(i=>!i.done).sort((a,b)=>AISLES.indexOf(a.aisle)-AISLES.indexOf(b.aisle)).map(i=>i.name+(i.amt?' ('+i.amt+')':'')).join('\n');
const APPLE=/iPhone|iPad|Macintosh/.test(navigator.userAgent);
/* views */
const src=p=>!p?'':p.startsWith('img/')?'/'+p:'/api/photo/'+encodeURIComponent(p);
const pic=(r,c='')=>r?.photo?`<img class="${c}" src="${E(src(r.photo))}" alt="${E(r.name)}" loading="lazy">`:'';
const last=r=>(r.cooked||[]).slice().sort().pop();
const ago=r=>{const l=last(r);if(!l)return'Not logged as cooked yet';const d=Math.round((new Date(today()+'T12:00')-new Date(l+'T12:00'))/864e5);return d<=0?'Cooked today':d===1?'Cooked yesterday':d<14?`Cooked ${d} days ago`:d<60?`Cooked ${Math.round(d/7)} weeks ago`:`Cooked ${Math.round(d/30)} months ago`};
const card=(id,r,extra)=>`<article class="card${W[id]?' on':''}"><button class="ph" data-a="see" data-id="${E(id)}" aria-label="View ${E(r.name)}">${pic(r)||E(r.name[0])}</button><div><h3>${E(r.name)}</h3><small>${E(extra||(r.tags||[]).join(', '))}</small>${W[id]?`<button class="alt" data-a="pick" data-id="${E(id)}">On your list, edit</button>`:`<button class="go" data-a="pick" data-id="${E(id)}">Add to week</button>`}</div></article>`;
const names=o=>Object.keys(o).sort((a,b)=>(o[a].name||'').localeCompare(o[b].name||''));
let lastHTML={};const put=(id,h)=>{if(lastHTML[id]!==h){lastHTML[id]=h;$(id).innerHTML=h}};
function draw(){
 const v=S.view;for(const s of['meals','list','ideas'])$(s).hidden=s!==v;$('ttl').textContent={meals:'Select meals',list:'This week',ideas:'Ideas'}[v];$('q').hidden=v!=='meals';
 document.querySelectorAll('nav button').forEach(b=>(b.dataset.a===v||v==='ideas'&&b.dataset.a==='meals')?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 const n=Object.keys(W).length;$('nb').textContent=n;
 const tags=[...new Set(Object.values(R).flatMap(r=>r.tags||[]))].sort();if(S.tag&&!tags.includes(S.tag)&&loaded)S.tag='';
 put('tags',['',...tags].map(t=>`<button data-a="tag" data-t="${E(t)}" aria-pressed="${t===S.tag}">${E(t||'All')}</button>`).join(''));
 const q=S.q.toLowerCase().trim(),ids=names(R).filter(id=>{const r=R[id];return(!S.tag||(r.tags||[]).includes(S.tag))&&(!q||(r.name+' '+(r.tags||[]).join(' ')+' '+(r.ings||[]).map(i=>i.name).join(' ')).toLowerCase().includes(q))});
 if(loaded){$('state').hidden=!!ids.length;$('state').textContent=Object.keys(R).length?'No meals match. Try another word or tag.':'No recipes yet. Tap Add recipe to start.'}
 $('cnt').textContent=loaded?ids.length+(ids.length===1?' recipe':' recipes'):'';put('grid',ids.map(id=>card(id,R[id])).join(''));
 put('wk',names(W).map(id=>`<div class="wk">${pic(R[id])||'<i></i>'}<b>${E(W[id].name)}</b><button class="txt" data-a="pick" data-id="${E(id)}">Edit</button><button class="txt" data-a="drop" data-id="${E(id)}" aria-label="Remove ${E(W[id].name)}">Remove</button></div>`).join('')||'<p class="soft">Nothing picked yet. Choose meals and their ingredients show up here.</p>');
 const L=items(),open=L.filter(i=>!i.done).length;$('left').textContent=L.length?`${open} of ${L.length} left to get`:'';$('fin').hidden=!L.length&&!n;$('cp').disabled=!open;$('sr2').hidden=!open||!APPLE;$('how').hidden=!APPLE;$('sn').textContent=!open?'Add meals or items and you can send them from here.':APPLE?`Adds your ${open} unchecked ${open===1?'item':'items'} to Reminders, one by one.`:'Open this on an iPhone to send items to Reminders, or copy them.';$('sr2').href='shortcuts://run-shortcut?name=Add%20Groceries&input=text&text='+encodeURIComponent(plain());
 put('lc',AISLES.map(a=>{const l=L.filter(i=>i.aisle===a).sort((x,y)=>x.name.localeCompare(y.name));return l.length?`<section><h3>${a}</h3>${l.map(i=>`<button class="it" data-a="chk" data-k="${E(i.k)}" aria-pressed="${i.done}"><span class="ck"></span><span>${E(i.name)}<small>${E(i.src.join(', '))}</small></span><em>${E(i.amt)}</em></button>`).join('')}</section>`:''}).join(''));
 const have=new Set(Object.values(W).flatMap(w=>(w.ings||[]).filter(i=>i.on).map(i=>key(i.name))));
 const id2=Object.keys(R).filter(id=>!W[id]).sort((a,b)=>(last(R[a])||'').localeCompare(last(R[b])||'')||R[a].name.localeCompare(R[b].name));
 put('ig',id2.map(id=>{const sh=(R[id].ings||[]).filter(i=>!i.skip&&have.has(key(i.name))).map(i=>i.name.toLowerCase());return`<div class="wk">${pic(R[id])||'<i></i>'}<b>${E(R[id].name)}<br><span class="soft" style="font-weight:400;font-size:14px">${E(ago(R[id]))}${sh.length?'. Shares '+E(sh.slice(0,3).join(', ')):''}</span></b><button class="go" data-a="pick" data-id="${E(id)}">Add</button></div>`}).join('')||'<p class="soft">Everything is already in this week.</p>');
}
/* sheet */
const ingRow=(i,x,pick)=>{const o=S.sheet.open===x,sw=o&&SWAP.find(s=>s[0].test(i.name)&&i.aisle==='Meat and seafood');return`<div class="ing${pick&&!i.on?' off':''}"><div>${pick?`<button class="t" data-a="tog" data-x="${x}" aria-pressed="${!!i.on}" aria-label="Buy ${E(i.name)}"><span class="ck"></span></button>`:''}<button class="n" data-a="open" data-x="${x}" aria-expanded="${o}"><span>${E(i.name)}<small>${i.est?'<i class="sug">Suggested</i>':''}${E(i.note||'')}</small></span><em>${E(i.amt)}</em><u class="soft">${o?'Done':'Edit'}</u></button></div>${o?`<div class="ed"><label>Ingredient<input data-f="name" data-x="${x}" value="${E(i.name)}"></label><label>Amount<input data-f="amt" data-x="${x}" value="${E(i.amt)}"></label>${sw?`<div class="chips"><span class="soft">Swap for</span>${sw[1].filter(s=>s!==i.name).map(s=>`<button data-a="swap" data-x="${x}" data-s="${E(s)}">${E(s)}</button>`).join('')}</div>`:''}<label>Aisle<select data-f="aisle" data-x="${x}">${AISLES.map(a=>`<option${a===i.aisle?' selected':''}>${a}</option>`).join('')}</select></label><button class="alt" data-a="rm" data-x="${x}">Remove ingredient</button></div>`:''}</div>`};
const adder='<div class="row"><input id="ai" placeholder="Add an ingredient, like 1 lb shrimp" aria-label="Add an ingredient"><button class="alt" data-a="addi">Add</button></div>';
function sheet(){
 const s=S.sheet,d=$('dlg');if(!s){if(d.open)d.close();return}const top=d.scrollTop;let h='';
 const x='<button class="txt" data-a="close">Close</button>';
 if(s.type==='see'){const r=R[s.id];if(!r){S.sheet=null;return sheet()}
  h=`${pic(r,'hero')}<div class="hd"><h2>${E(r.name)}</h2>${x}</div><p class="soft">${E([r.serves&&'Serves '+r.serves,ago(r),r.source].filter(Boolean).join('. '))}</p>${/^https?:\/\//.test(r.url||'')?`<p><a href="${E(r.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit">Open the original recipe</a></p>`:''}${r.note?`<p class="note">${E(r.note)}</p>`:''}<h3>Ingredients</h3><ul style="padding-inline-start:20px">${(r.ings||[]).map(i=>`<li>${E([i.amt,i.name].filter(Boolean).join(' '))}${i.note?`<span class="soft">, ${E(i.note)}</span>`:''}</li>`).join('')}</ul>${(r.steps||[]).length?`<h3>Steps</h3><ol>${r.steps.map(t=>`<li>${E(t)}</li>`).join('')}</ol>`:''}<label style="margin-top:16px">Log a day you cooked it<input type="date" id="cd" max="${today()}"></label><div class="ft"><button class="go" data-a="pick" data-id="${E(s.id)}">${W[s.id]?'Edit ingredients':'Add to week'}</button><button class="alt" data-a="edit" data-id="${E(s.id)}">Edit recipe</button></div>`}
 if(s.type==='which')h=`<div class="hd"><h2>Which meal?</h2>${x}</div><p class="soft">You said “${E(s.said)}.”</p>${s.ids.filter(id=>R[id]).map(id=>`<div class="wk">${pic(R[id])||'<i></i>'}<b>${E(R[id].name)}</b><button class="go" data-a="pick" data-id="${E(id)}">${W[id]?'Edit':'Choose'}</button></div>`).join('')}<div class="ft"><button class="alt" style="flex:1" data-a="fresh">None of these, add it as a new meal</button></div>`;
 if(s.type==='pick'){const a=s.ings.map((i,n)=>[i,n]),sec=(t,p)=>{const l=a.filter(([i])=>!!i.pantry===p);return l.length?`<h3>${t}</h3>${l.map(([i,n])=>ingRow(i,n,true)).join('')}`:''};
  h=`<div class="hd"><h2>${E(s.name)}</h2>${x}</div><p class="soft">Checked items go on your shopping list. Tap Edit to swap or change one.</p>${sec('To buy',false)}${adder}${sec('Pantry: check any you’re out of',true)}<label class="sv"><input type="checkbox" id="sr"${s.keep?' checked':''}>Save these changes to the recipe too</label><div class="ft"><button class="go" data-a="confirm">${W[s.id]?'Update list':'Confirm ingredients'} (${s.ings.filter(i=>i.on).length})</button></div>`}
 if(s.type==='form'){const r=s.r;
  h=`<div class="hd"><h2>${s.id?'Edit recipe':'Add recipe'}</h2>${x}</div>${filler(s)}${filled(s)?`
  <div class="f"><label>Name<input data-r="name" value="${E(r.name)}"></label><label>Photo of the dish${blob?' (new photo chosen)':r.photo?' (has one)':''}<input type="file" id="df" accept="image/*"></label><label>Tags, separated by commas<input data-r="tags" value="${E(r.tags)}"></label><label>Serves<input data-r="serves" value="${E(r.serves)}"></label></div><h3>Ingredients</h3>${r.ings.map((i,n)=>ingRow(i,n,false)).join('')||'<p class="soft">None yet.</p>'}${adder}<div class="f"><label>Steps, one per line<textarea data-r="steps" rows="6">${E(r.steps)}</textarea></label><label>Notes<textarea data-r="note" rows="2">${E(r.note)}</textarea></label></div>${s.id?(s.del?`<div class="note"><p>Delete this recipe for good?</p><div class="row"><button class="go" data-a="del1">Delete</button><button class="alt" data-a="del0">Keep it</button></div></div>`:'<div class="row"><button class="txt" data-a="del">Delete recipe</button></div>'):''}<div class="ft"><button class="go" data-a="saver"${s.busy?' disabled':''}>Save recipe</button></div>`:''}`}
 $('sh').innerHTML=h;if(!d.open)d.showModal();d.scrollTop=s.fresh?0:top;s.fresh=false;
}
const MIC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>',STOP='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>';
const filled=s=>!!(s.id||s.hand||s.r.ings.length||s.r.name);
const filler=s=>{const f=filled(s),had=s.r.ings.length>0,on=rec?.on;return`<div class="talk${f?' small':''}"><button class="mic${on?' live':''}" data-a="talk"${s.busy?' disabled':''} aria-label="${on?'Stop and fill in the recipe':'Talk to describe the meal'}">${on?STOP:MIC}</button><b role="status">${E(s.busy||(on?'Listening. Tap when you’re done':had?'Tap and say what to change':'Tap and describe the meal'))}</b>${f||s.busy?'':`<p class="soft">${on?'Say what’s in it, how much, and how you make it. Whatever you remember is fine.':'Like “turkey tacos with black beans, corn and lime crema.” Missing ingredients get suggested for you.'}</p>`}${on||s.busy?'':`<div class="other">${s.id?'':'<button class="txt" data-a="way" data-m="link">Paste a link</button>'}<button class="txt" data-a="way" data-m="type">Type it</button>${s.id?'':'<button class="txt" data-a="way" data-m="page">Use a photo or paste</button>'}${f?'':'<button class="txt" data-a="hand">Fill in by hand</button>'}</div>`}</div>${s.way==='type'&&!on?`<div class="note"><div class="f" style="margin:0"><textarea id="sy" rows="3" aria-label="Describe the meal" placeholder="${had?'Like: use turkey, and make it for six':'Describe the meal'}">${E(s.say)}</textarea><button class="go" data-a="fill"${s.busy?' disabled':''}>${had?'Update recipe':'Fill in the recipe'}</button></div></div>`:''}${s.way==='link'&&!on?`<div class="note"><div class="f" style="margin:0"><label>Recipe link<input id="lk" type="url" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="https://" value="${E(s.link)}"></label><button class="go" data-a="grab"${s.busy?' disabled':''}>Get recipe</button></div></div>`:''}${s.way==='page'&&!on?`<div class="note"><div class="f" style="margin:0"><label>Photo of the recipe page<input type="file" id="pf" accept="image/*"></label><textarea id="pt" rows="3" placeholder="Or paste a recipe" aria-label="Recipe text">${E(s.paste)}</textarea><button class="go" data-a="read"${s.busy?' disabled':''}>Read recipe</button></div></div>`:''}`};
const openSheet=o=>{blob=null;S.sheet={...o,fresh:true,open:-1};sheet()};
const list=()=>S.sheet.type==='form'?S.sheet.r.ings:S.sheet.ings;
const addIng=()=>{const v=$('ai').value.trim();if(!v)return;list().push({...parseLine(v),on:true});sheet();$('ai').focus()};
const shrink=async f=>{const b=await createImageBitmap(f),k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',.85))};
const clean=({on,...i})=>({...i,skip:!on});
const b64=b=>new Promise((ok,no)=>{const f=new FileReader;f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)});
const useDraft=(s,j)=>{s.r={...s.r,name:j.name||s.r.name,serves:j.serves||s.r.serves,tags:j.tags.join(', '),steps:j.steps.join('\n'),note:j.note||s.r.note,ings:j.ings.map(i=>({...i,aisle:i.aisle==='Other'?guess(i.name):i.aisle}))};s.open=-1;s.way='';s.say='';s.paste=''};
const work=async(s,label,job)=>{s.busy=label;sheet();try{await job()}catch(e){toast(e.message||'Something went wrong')}s.busy='';if(S.sheet===s)sheet()};
const readRecipe=async()=>{const s=S.sheet,f=$('pf').files[0];s.paste=$('pt').value;if(!f&&/^https?:\/\/\S+$/i.test(s.paste.trim()))return grab(s,s.paste);if(!f&&!s.paste.trim())return toast('Choose a photo or paste the recipe first');
 let im=null;try{if(f)im=await shrink(f)}catch{return toast('That photo couldn’t be opened. Try a screenshot of it.')}
 work(s,'Reading the recipe…',async()=>{const j=await post('read',{text:s.paste,image:im?await b64(im):null});if(S.sheet!==s)return;useDraft(s,j);if(im)blob=im;toast('Filled in. Check the ingredients, then save.')})};
const LINK=/https?:\/\/[^\s"'<>]+/i;
const grab=(s,text)=>{const url=(String(text||'').match(LINK)||[])[0]||(/^[\w-]+(\.[\w-]+)+\/\S+$/.test(String(text).trim())?'https://'+text.trim():'');if(!url)return toast('Paste a web link first');
 const bare=u=>String(u||'').replace(/^https?:\/\/(www\.)?/,'').replace(/[?#].*$/,'').replace(/\/$/,''),have=Object.keys(R).find(id=>R[id].url&&bare(R[id].url)===bare(url));if(have){openSheet({type:'see',id:have});return toast('You already saved this one')}
 s.link=url;s.way='link';work(s,'Getting the recipe…',async()=>{const j=await post('link',{url});if(S.sheet!==s)return;
  const d=j.draft||{name:j.plain.name,serves:j.plain.serves,tags:[],steps:j.plain.steps,note:'',ings:j.plain.ings.map(l=>{const i=parseLine(l),p=i.aisle===AISLES[5];return{...i,pantry:p,skip:p}})};
  useDraft(s,d);s.r.url=j.url;s.r.source=j.source;s.link='';
  if(j.image)try{const[h,b]=j.image.split(','),x=atob(b);blob=await shrink(new Blob([Uint8Array.from(x,c=>c.charCodeAt(0))],{type:h.slice(5,h.indexOf(';'))}))}catch{}
  toast('Got it. Check the ingredients, then save.')})};
const fill=async s=>{const had=s.r.ings.length>0;const{name,serves,note,tags,steps,ings}=s.r;
 const j=await post('fill',{said:s.say,current:had?{name,serves,note,tags:tags.split(',').map(t=>t.trim()),steps:steps.split('\n'),ings:ings.map(i=>({name:i.name,amt:i.amt,note:i.note,aisle:i.aisle,pantry:!!i.pantry,optional:!!i.skip&&!i.pantry,suggested:!!i.est}))}:null});
 if(S.sheet!==s)return;useDraft(s,j);toast(had?'Updated. Check the ingredients.':'Filled in. Check the ingredients, then save.')};
const fillMeal=()=>{const s=S.sheet;if(!s.r.ings.length&&LINK.test(s.say))return grab(s,s.say);if(!s.say.trim())return toast('Describe the meal first');work(s,'Filling in the recipe…',()=>fill(s))};
/* recording: tap once to talk, again to stop; the sound is sent as a small WAV that every phone can make */
let rec=null;
const toWav=async b=>{const X=window.AudioContext||window.webkitAudioContext,c=new X,a=await c.decodeAudioData(await b.arrayBuffer());c.close();
 const o=new OfflineAudioContext(1,Math.max(1,Math.ceil(a.duration*16000)),16000),n=o.createBufferSource();n.buffer=a;n.connect(o.destination);n.start();const d=(await o.startRendering()).getChannelData(0),v=new DataView(new ArrayBuffer(44+d.length*2)),t=(p,x)=>[...x].forEach((h,i)=>v.setUint8(p+i,h.charCodeAt(0)));
 t(0,'RIFF');v.setUint32(4,36+d.length*2,true);t(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);t(36,'data');v.setUint32(40,d.length*2,true);
 d.forEach((x,i)=>v.setInt16(44+i*2,Math.max(-1,Math.min(1,x))*32767,true));return new Blob([v],{type:'audio/wav'})};
const endRec=()=>{const r=rec;rec=null;if(!r)return null;clearTimeout(r.timer);return new Promise(ok=>{const done=()=>{r.stream?.getTracks().forEach(t=>t.stop());ok(r.bits.length?new Blob(r.bits,{type:r.m.mimeType}):null)};if(r.m?.state==='recording'){r.m.onstop=done;r.m.stop()}else{r.stream?.getTracks().forEach(t=>t.stop());ok(null)}})};
const startRec=async()=>{const s=S.sheet,me=rec={bits:[],on:false};
 try{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw{name:'none'};const st=await navigator.mediaDevices.getUserMedia({audio:true});
  if(rec!==me||S.sheet!==s){st.getTracks().forEach(t=>t.stop());if(rec===me)rec=null;return}
  me.stream=st;me.m=new MediaRecorder(st);me.m.ondataavailable=e=>e.data.size&&me.bits.push(e.data);me.m.start();me.on=true;me.timer=setTimeout(()=>{if(rec===me)talk()},150e3);sheet()}
 catch(e){me.stream?.getTracks().forEach(t=>t.stop());if(rec===me)rec=null;if(S.sheet===s){s.way='type';sheet()}toast(e.name==='NotAllowedError'?'The microphone is off for this site. Allow it in your browser settings, or type it here.':'The microphone isn’t available here. You can type it instead.')}};
const talk=async()=>{const s=S.sheet;if(!rec)return startRec();if(!rec.on)return;const got=endRec();
 work(s,'Listening back…',async()=>{const b=await got;if(!b)throw Error('Nothing was recorded. Try again.');const wav=await toWav(b).catch(()=>b);const{text}=await api('voice',{method:'POST',headers:{'content-type':wav.type||'audio/wav'},body:wav});if(S.sheet!==s)return;
  s.say=text;s.busy='Filling in the recipe…';sheet();try{await fill(s)}catch(e){s.way='type';throw e}})};
async function saveRecipe(){
 const s=S.sheet,r=s.r;if(!r.name.trim())return toast('Give the recipe a name');s.busy='Saving…';sheet();let photo=r.photo||'';
 if(blob)try{photo=(await api('photo',{method:'POST',headers:{'content-type':'image/jpeg'},body:blob})).id}catch(e){toast('The photo didn’t upload: '+(e?.message||''));s.busy='';return sheet()}
 const id=s.id||key(r.name).slice(0,40)+'-'+uid();
 const ok=await save('recipes',id,{...(R[id]||{}),name:r.name.trim(),serves:r.serves,note:r.note,photo,url:r.url||'',source:r.source||'',cooked:R[id]?.cooked||[],tags:[...new Set(r.tags.split(',').map(t=>t.trim().toLowerCase()).filter(Boolean))],steps:r.steps.split('\n').map(t=>t.trim()).filter(Boolean),ings:r.ings.filter(i=>i.name.trim()).map(({on,est,...i})=>i)});
 s.busy='';if(!ok)return sheet();blob=null;if(s.plan){A.pick({dataset:{id}});return toast('Recipe saved. Now check what to buy.')}S.sheet=null;sheet();toast('Recipe saved')}
const form=(id)=>{const r=id?R[id]:{};openSheet({type:'form',id,paste:'',say:'',way:'',link:'',r:{name:r.name||'',serves:r.serves||'',tags:(r.tags||[]).join(', '),steps:(r.steps||[]).join('\n'),note:r.note||'',photo:r.photo||'',url:r.url||'',source:r.source||'',ings:copy(r.ings||[])}})};
const finish=log=>{const ops=[];for(const id in W){if(log&&R[id])ops.push({col:'recipes',id,data:{...R[id],cooked:[...new Set([...(R[id].cooked||[]),today()])].slice(-60)}});ops.push({col:'week',id,data:null})}for(const id in C)ops.push({col:'checks',id,data:null});for(const id in X)ops.push({col:'extras',id,data:null});$('fc').hidden=true;S.view='meals';if(ops.length)saveAll(ops);else draw();toast(log?'Logged and cleared':'Cleared')};
const A={
 meals(){S.view='meals';draw();scrollTo(0,0)},list(){S.view='list';draw();scrollTo(0,0)},ideas(){S.view='ideas';draw();scrollTo(0,0)},
 tag(b){S.tag=b.dataset.t;draw()},see(b){openSheet({type:'see',id:b.dataset.id})},close(){S.sheet=null;sheet()},new(){form('')},edit(b){form(b.dataset.id)},
 pick(b){const id=b.dataset.id,w=W[id],r=R[id];openSheet({type:'pick',id,name:(r||w).name,keep:false,ings:w?copy(w.ings):copy(r.ings||[]).map(({skip,...i})=>({...i,on:!skip}))})},
 tog(b){const i=list()[b.dataset.x];i.on=!i.on;sheet()},open(b){S.sheet.open=S.sheet.open==b.dataset.x?-1:+b.dataset.x;sheet()},
 swap(b){const i=list()[b.dataset.x];i.name=b.dataset.s;i.note='';i.on=true;sheet()},rm(b){list().splice(b.dataset.x,1);S.sheet.open=-1;sheet()},addi:addIng,
 confirm(){const s=S.sheet,ings=s.ings.filter(i=>i.name.trim());save('week',s.id,{name:s.name,ings,added:W[s.id]?.added||today()});if(s.keep&&R[s.id])save('recipes',s.id,{...R[s.id],ings:ings.map(clean)});S.sheet=null;sheet();toast('On your shopping list')},
 drop(b){save('week',b.dataset.id,null)},chk(b){const i=items().find(i=>i.k===b.dataset.k);save('checks',i.k,i.done?null:{amt:i.amt})},
 async copy(){const t=plain();try{await navigator.clipboard.writeText(t);toast('Copied')}catch{toast('Copying was blocked here')}},
 finish(){$('fc').hidden=false;$('fc').scrollIntoView({block:'center'})},finx(){$('fc').hidden=true},fin1(){finish(true)},fin0(){finish(false)},
 fresh(){newMeal(S.sheet.said)},async link(b){const u=location.origin+'/#'+b.dataset.k+'=';try{await navigator.clipboard.writeText(u);toast('Copied')}catch{toast('Press and hold the address to copy it')}},
 grab(){grab(S.sheet,S.sheet.link)},
 fill:fillMeal,talk,way(b){const s=S.sheet;s.way=s.way===b.dataset.m?'':b.dataset.m;sheet();($('sy')||$('lk'))?.focus()},hand(){S.sheet.hand=true;sheet()},
 read:readRecipe,saver:saveRecipe,del(){S.sheet.del=true;sheet()},del0(){S.sheet.del=false;sheet()},del1(){const id=S.sheet.id;S.sheet=null;sheet();save('recipes',id,null);toast('Recipe deleted')}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)A[b.dataset.a](b)});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset;if(t.id==='q'){S.q=t.value;draw()}else if(d.f){const i=list()[d.x];i[d.f]=t.value}else if(d.r)S.sheet.r[d.r]=t.value;else if(t.id==='lk')S.sheet.link=t.value;else if(t.id==='sy')S.sheet.say=t.value;else if(t.id==='pt')S.sheet.paste=t.value;else if(t.id==='sr')S.sheet.keep=t.checked});
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='df'&&t.files[0]){try{blob=await shrink(t.files[0]);toast('Photo ready. Save to keep it.')}catch{toast('That photo couldn’t be opened')}}
 if(t.id==='cd'&&t.value){const id=S.sheet.id;save('recipes',id,{...R[id],cooked:[...new Set([...(R[id].cooked||[]),t.value])].slice(-60)});sheet();toast('Logged')}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='ai'){e.preventDefault();addIng()}if(e.key==='Enter'&&e.target.id==='lk'){e.preventDefault();A.grab()}});
$('xf').addEventListener('submit',e=>{e.preventDefault();const v=$('xi').value.trim();if(v){save('extras',uid(),parseLine(v));$('xi').value=''}});
$('dlg').addEventListener('close',()=>{endRec();S.sheet=null;document.body.append($('toast'))});
/* "Plan a Meal" from Siri: the shortcut opens /#say=chicken%20parm. Nothing is saved until the person confirms. */
const FILLER=new Set('a an the and with of for in on to my our some that this thing dish meal recipe please i we im were want wanna make making have having cook cooking do lets let add plan tonight tomorrow week dinner lunch monday tuesday wednesday thursday friday saturday sunday'.split(' '));
const words=s=>s.toLowerCase().replace(/['’]/g,'').split(/[^a-z0-9]+/).filter(w=>w&&!FILLER.has(w)).map(w=>w.length>3?w.replace(/s$/,''):w);
const alike=(a,b)=>a===b||Math.min(a.length,b.length)>3&&(a.startsWith(b)||b.startsWith(a));
const matches=said=>{const q=words(said);if(!q.length)return{all:[],some:[]};const l=names(R).map(id=>{const n=words(R[id].name);return{id,hit:q.filter(w=>n.some(x=>alike(w,x))).length/q.length}}).sort((a,b)=>b.hit-a.hit);
 return{all:l.filter(m=>m.hit===1).map(m=>m.id),some:l.filter(m=>m.hit>=.5).map(m=>m.id)}};
const newMeal=said=>{form('');const s=S.sheet;s.say=said;s.plan=true;work(s,'Filling in the recipe…',async()=>{try{await fill(s)}catch(e){s.way='type';throw e}})};
const heard=()=>{const m=location.hash.match(/^#(say|link)=(.*)$/);if(!m||!loaded)return;history.replaceState(null,'','/');
 let said='';try{said=decodeURIComponent(m[1]==='say'?m[2].replace(/\+/g,' '):m[2]).trim().slice(0,m[1]==='say'?500:3000)}catch{}
 if(!said)return toast('Nothing came through. Try again.');endRec();
 if(m[1]==='link'){form('');return grab(S.sheet,said)}
 const{all,some}=matches(said);if(all.length===1)return A.pick({dataset:{id:all[0]}});
 if(some.length)return openSheet({type:'which',said,ids:some.slice(0,6)});newMeal(said)};
window.addEventListener('hashchange',heard);
/* start, then check for the other phone's changes every few seconds while the app is on screen */
const check=()=>{if(document.visibilityState==='visible')load().then(heard).catch(e=>{if(!loaded){$('state').hidden=false;$('state').textContent='Couldn’t load your recipes: '+e.message+'. Trying again…'}})};
$('siri').hidden=$('share').hidden=!APPLE;$('lu').textContent=location.origin+'/#link=';$('su').textContent=location.origin+'/#say=';
draw();check();setInterval(check,5000);document.addEventListener('visibilitychange',check);
/* a recipe whose photo file is gone shows no broken image */
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove()},true);
