import {refundExample,revisedExample} from './demo.mjs';
import {scenarios,cases} from './cases.mjs';
import {check,combine} from './check.mjs?v=4';
import {loadModel} from './model.mjs';

const $=id=>document.getElementById(id);
const names={supported:'Supported',contradicted:'Contradicted',partially_supported:'Partial',unsupported:'Unsupported',review:'Review'};
const icons={
  plus:'M12 5v14M5 12h14',
  edit:'M4 16 16 4l4 4-12 12H4ZM13 7l4 4',
  tick:'M5 12l5 5L20 6',
  warn:'M12 3 2 21h20ZM12 10v4m0 3v.1',
  chat:'M4 4h16v13H9l-5 4ZM8 9h8m-8 4h5',
  scan:'M8 3H4v5m12-5h4v5M4 16v5h4m12-5v5h-4M3 12h18',
  lab:'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
  chart:'M4 4v16h17M9 15v-5m5 5V5m5 10v-3',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3h.01',
  file:'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h5',
  spark:'M10 3Q10 12 2 13Q10 13 10 22Q11 13 19 13Q10 12 10 3ZM19 2v6m-3-3h6',
  layers:'m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7Zm6 10h4v4h-4Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  lock:'M6 10h12v11H6Zm2 0V7a4 4 0 0 1 8 0v3',
  down:'m6 9 6 6 6-6'
};
function icon(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [k,v] of Object.entries({width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true})) svg.setAttribute(k,v);
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',icons[key]);svg.append(path);return svg;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));
function el(tag,text='',cls=''){
  const node=document.createElement(tag);
  node.textContent=text;node.className=cls;return node;
}
const pill=v=>el('span',names[v],'pill '+v);
let report, version=0, modelPromise;
function counts(){
  for(const field of ['reference','answer']){
    const value=$(field).value.trim();
    $(field+'Count').textContent=(value?value.split(/\s+/).length:0)+' words';
  }
  $('mode').textContent=[$('required').value.trim()?'Required facts':'',$('neural').checked?'MobileBERT':''].filter(Boolean).join(' · ');
}
function invalidate(){
  version++;counts();$('report').hidden=true;$('notice').textContent='';
}
function load(item){
  for(const key of ['reference','answer','required']) $(key).value=item[key]??'';
  $('scenario').value=String(scenarios.indexOf(item));
  invalidate();
  if(item.answer) analyze();
}
function showExample(visible){
  $('example').hidden=!visible;
  $('manual').hidden=visible;
  $('custom').hidden=!visible;
  location.hash='analyze';
  window.scrollTo(0,0);
}
function edit(item){
  showExample(false);
  load(item);
}
$('scenario').add(new Option('Custom text','-1'));
scenarios.forEach((s,i)=>$('scenario').add(new Option(s.title,i)));
$('scenario').onchange=()=>load(scenarios[$('scenario').value]??{});
$('clear').onclick=()=>{load({});$('reference').focus();};
for(const key of ['reference','answer','required','neural']) $(key).oninput=()=>{
  if(key==='reference' && $('scenario').value!=='-1') $('required').value='';
  if(key!=='neural') $('scenario').value='-1';
  invalidate();
};
$('settings').onclick=()=>{
  $('config').hidden=!$('config').hidden;
  $('settings').setAttribute('aria-expanded',String(!$('config').hidden));
};
$('help').onclick=()=>document.querySelector('dialog').showModal();
$('close').onclick=()=>document.querySelector('dialog').close();

async function analyze(){
  const ticket=++version;
  const data=check($('reference').value,$('answer').value,$('required').value);
  if(!$('reference').value.trim()||!data.claims.length){
    $('notice').textContent='Enter a reference policy and an answer with at least one claim.';return;
  }
  report=data;render();$('notice').textContent='';
  if(!$('neural').checked)return;
  $('notice').textContent='Showing rule checks while MobileBERT loads…';
  try{
    modelPromise??=loadModel(percent=>{
      if(ticket===version)$('notice').textContent='MobileBERT download · '+percent+'% · Rule checks are ready below.';
    });
    const predict=await modelPromise;
    const claims=[];
    for(const c of data.claims){
      if(ticket!==version)return;
      claims.push(combine(c,await predict(c.evidence,c.text)));
    }
    if(ticket!==version)return;
    report={...data,claims};
    $('notice').textContent='MobileBERT checked '+claims.filter(c=>c.model).length+' of '+claims.length+' claims. It skips long pairs and claims without evidence.';
    render();
  }catch(error){
    console.warn('Model unavailable',error.message);
    modelPromise=null;
    if(ticket===version)$('notice').textContent='MobileBERT unavailable. Showing rule checks only. Try again with a network connection.';
  }
}
$('run').onclick=()=>{analyze();($('report').hidden?$('notice'):$('report')).scrollIntoView({block:'nearest'});};
// Keep the claim, its evidence and the underlying rule together in both views.
function claimRow(c){
  const row=el('details','','box'), summary=el('summary','','claim'), detail=el('div','','detail');
  const text=el('span'), source=el('span','','source');
  const conflict=c.verdict==='contradicted';
  const added=c.verdict==='partially_supported';
  for(const part of c.text.split(/(\b\w+\b)/g)){
    const flag=(conflict||added)&&c.unmatched.includes(part.toLowerCase());
    text.append(flag?el('mark',part):document.createTextNode(part));
  }
  for(const part of (c.evidence||'No matching policy sentence').split(/(\b(?:\d+|not|never|no)\b)/i)){
    const flag=conflict && /^(?:\d+|not|never|no)$/i.test(part) &&
      !c.text.toLowerCase().split(/\b/).includes(part.toLowerCase());
    source.append(flag?el('mark',part):document.createTextNode(part));
  }
  summary.append(pill(c.verdict),text,source,icon('down'));
  detail.append(el('p',c.reason));
  if(c.model)detail.append(el('p','MobileBERT · '+names[c.model.label]+' · '+Math.round(c.model.score*100)+'% model score (uncalibrated)'));
  row.append(summary,detail);
  return row;
}

let corrected=false;
function compare(useRevision){
  corrected=useRevision;
  const item=corrected?revisedExample:refundExample;
  const {claims}=check(item.reference,item.answer);
  const count=claims.filter(c=>c.verdict!=='supported').length;
  $('original').setAttribute('aria-pressed',String(!corrected));
  $('corrected').setAttribute('aria-pressed',String(corrected));
  $('result').textContent=count?count+' of '+claims.length+' claims need attention':claims.length+' of '+claims.length+' claims supported';
  $('result').prepend(icon(count?'warn':'tick'));
  $('change').textContent=corrected?'The deadline matches and the voucher promise is gone.':'The policy allows 30 days and makes no mention of a voucher.';
  $('swap').textContent=corrected?'Compare with AI draft':'Try the corrected reply';
  $('demoRows').replaceChildren(...claims.map(claimRow));
}
$('original').onclick=()=>compare(false);
$('corrected').onclick=()=>compare(true);
$('swap').onclick=()=>compare(!corrected);
$('editDemo').onclick=()=>{
  edit(corrected?revisedExample:refundExample);
  $('answer').focus({preventScroll:true});
};
$('custom').onclick=()=>{
  showExample(false);
  $('reference').focus({preventScroll:true});
};
$('backDemo').onclick=()=>{
  showExample(true);
  $('custom').textContent=$('reference').value||$('answer').value?'Resume my check':'Check my own text';
  $('custom').prepend(icon('plus'));
};
$('guideDemo').onclick=()=>{$('close').click();compare(false);$('backDemo').click();};
$('guideCustom').onclick=()=>{$('close').click();$('custom').click();};

function render(filter='all'){
  const {claims,missing}=report;
  $('report').hidden=false;
  $('total').textContent=claims.length+(claims.length===1?' claim':' claims');
  $('filters').replaceChildren();$('rows').replaceChildren();$('missing').replaceChildren();
  for(const [v,title] of Object.entries({all:'All',...names})){
    const count=claims.filter(c=>v==='all'||c.verdict===v).length;
    if(!count)continue;
    const b=el('button',title,v);b.append(el('span',count));
    b.setAttribute('aria-pressed',String(filter===v));
    b.onclick=()=>render(v);$('filters').append(b);
  }
  for(const c of claims.filter(c=>filter==='all'||filter===c.verdict)){
    $('rows').append(claimRow(c));
  }
  if(missing.length){
    const box=el('div','','box');box.append(el('h3','Missing required facts'));
    for(const fact of missing)box.append(el('p',fact));
    $('missing').append(box);
  }
}
$('download').onclick=()=>{
  const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  a.download='groundlens.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
for(const group of scenarios){
  const box=el('details','','box');
  box.open=group===scenarios[0];
  const heading=el('summary',group.title);
  heading.append(el('small',group.cases.length+' claims'),icon('down'));
  box.append(heading,el('blockquote',group.reference));
  for(const item of cases.filter(c=>c.title===group.title)){
    const b=el('button',item.answer);b.append(pill(item.expected));b.onclick=()=>edit(item);box.append(b);
  }
  $('library').append(box);
}
function table(head,rows){
  const box=el('div','','box scroll'),t=el('table');
  for(const [i,row] of [head,...rows].entries()){
    const tr=el('tr');
    for(const value of row){
      const cell=el(i?'td':'th');if(i)cell.dataset.label=head[tr.children.length];
      cell.append(value);tr.append(cell);
    }
    t.append(tr);
  }
  box.append(t);$('scores').append(box);
}
async function evaluation(){
  const results=await (await fetch('./results.json')).json();
  const methods=['baseline','rules','neural','hybrid'];
  const labels=['Python baseline','Rules','MobileBERT','Hybrid'];
  table(['Method','Exact matches','Support precision','Support recall','Support F1'],methods.map((m,i)=>{
    const tp=results.filter(r=>r.expected==='supported'&&r[m]==='supported').length;
    const pos=results.filter(r=>r.expected==='supported').length;
    const predicted=results.filter(r=>r[m]==='supported').length;
    const pct=x=>(100*x).toFixed(1)+'%';
    return [labels[i],results.filter(r=>r.expected===r[m]).length+' / '+results.length,pct(tp/predicted),pct(tp/pos),pct(2*tp/(predicted+pos))];
  }));
  $('scores').append(el('p','Saved development run. Precision and recall treat only Supported as positive. The model has three labels, so it cannot predict Partial or Review. This small set was used during development and does not estimate real-world accuracy.'));
  $('scores').append(el('h2','Where predictions differ'));
  table(['Open claim','Expected',...labels],results.filter(r=>methods.some(m=>r[m]!==r.expected)).map(r=>{
    const b=el('button',r.answer);b.onclick=()=>edit(r);
    return [b,pill(r.expected),...methods.map(m=>pill(r[m]))];
  }));
}
function route(){
  const page=['lab','evaluation'].includes(location.hash.slice(1))?location.hash.slice(1):'analyze';
  for(const a of document.querySelectorAll('nav a')){
    const id=a.hash.slice(1);$(id).hidden=id!==page;
    if(id===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  window.scrollTo(0,0);
}
window.onhashchange=route;route();load({});compare(false);
evaluation().catch(()=>$('scores').textContent='Could not load saved results. Open through the local web server or the live site.');
