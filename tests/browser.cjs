#!/usr/bin/env node
'use strict';
// The portable app -> load a real pair -> inspect a path -> export -> reopen.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {chromium}=require('playwright-core'),{pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const G=require('..'),V=require('../src/export.js');
const root=path.resolve(__dirname,'..');
const out=path.resolve(process.env.QA_OUT || path.join(root,'.qa','browser'));
const entry=pathToFileURL(path.resolve(process.env.STUDIO_PATH || path.join(root,'index.html'))).href;
const allWidths=[320,335,355,365,366,375,390,411,440,480,510,550,551,560,600,660,710,711,768,812,866,867,890,920,960,1024,1050,1051,1152,1200,1280,1366,1440,1728];
const file=f=>path.join(out,f);
const examples=['baseline.folded','revised.folded'].map(name=>({name,text:fs.readFileSync(path.join(root,'examples',name),'utf8')}));
const graph=G.compare(...examples);
const errors=[],net=[];
async function open(browser,locale,width=1440,touch=false,href=entry){
  const c=await browser.newContext({locale,offline:true,hasTouch:touch,isMobile:touch,acceptDownloads:true,
    viewport:{width,height:touch?864:944},reducedMotion:'reduce'});
  c.setDefaultTimeout(5500);
  c.on('request',r=>{if(/^https?:|^wss?:/.test(r.url()))net.push(r.url())});
  const p=await c.newPage();
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto(href);await p.waitForSelector('.frame');return p;
}
const shot=(p,name)=>p.screenshot({path:file(name+'.png')});
async function download(p,id,target){
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
  a.equal(await d.failure(),null);
  const name=target||d.suggestedFilename();await d.saveAs(file(name));
  return fs.readFileSync(file(name),'utf8');
}
async function layout(p,w){
  await p.setViewportSize({width:w,height:w<550?844:940});
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const issues=await p.evaluate(()=>{
    const bad=[],rect=e=>e.getBoundingClientRect();
    if(document.documentElement.scrollWidth>innerWidth)bad.push('document');
    for(const s of ['.brand','.nav','#pair','.row','.listHead','.toolbar','.key','#detail','.top','.actions','.title','.switch']){
      for(const e of document.querySelectorAll(s)){
        if(!e.offsetWidth)continue;
        if(e.scrollWidth>e.clientWidth+2)bad.push(s+' overflow '+(e.scrollWidth-e.clientWidth));
        const visible=[...e.children].filter(v=>v.clientWidth);
        for(let i=1;i<visible.length;i++){
          const prev=rect(visible[i-1]),next=rect(visible[i]);
          if(prev.right>next.left+1 && prev.left<next.right-1 && prev.top<next.bottom-1 && prev.bottom>next.top+1)bad.push(s+' overlap');
        }
      }
    }
    for(const e of document.querySelectorAll('.frame')){
      const texts=e.querySelectorAll('text');
      const box=rect(e.querySelector('rect'));
      if(texts.length && rect(texts[0]).right>box.right+1)bad.push('frame label '+texts[0].textContent);
      if(texts.length===2 && rect(texts[0]).right>rect(texts[1]).left)bad.push('frame delta');
    }
    const unnamed=[...document.querySelectorAll('button,input,textarea')].filter(e=>e.offsetWidth && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.labels?.length);
    if(unnamed.length)bad.push('unlabelled controls');
    return bad;
  });
  a.deepEqual(issues,[],w+'px: '+issues.join(', '));
}
async function desktop(browser){
  const p=await open(browser,'zh-CN');
  try{
    await shot(p,'desktop-zh');
    for(const lang of ['zh-CN','en']){
      a.equal(await p.locator('html').getAttribute('lang'),lang);
      for(const w of allWidths)await layout(p,w);
      await layout(p,1440);
      if(lang==='en')await shot(p,'desktop-en');
      await p.click('#language');
    }
    console.log('PASS '+allWidths.length+' widths × 2 languages; labels, buttons, stacking and responsive graph');
    a.equal(await p.locator('.frame').count(),36);
    a.equal(await p.innerText('#detail h2'),'blendTile');
    a.equal(await p.innerText('#detail strong'),'+15.00 pp');
    const paint=p.locator('g[aria-label^="paint ·"]').first();
    await paint.hover();a.match(await p.innerText('#hover'),/19\.00 pp/);
    await paint.click();a.match(await p.innerText('#bread'),/paint/);a.equal(await p.innerText('#detail strong'),'+19.00 pp');
    await p.press('body','/');await p.keyboard.type('path:renderer;paint;raster;composite;blendTile');
    a.equal(await p.locator('.row').count(),1);a.equal(await p.innerText('.row .label'),'blendTile');
    await p.fill('#search','sample');
    a.equal(await p.locator('.row').count(),2);
    await p.keyboard.press('Escape');a.equal(await p.inputValue('#search'),'');
    await p.keyboard.press('Escape');a.equal(await p.innerText('#detail h2'),'renderer');
    await p.click('.crumb:first-child');await p.click('#flip');
    a.match(await p.locator('.frame').first().getAttribute('transform'),/ 165\)/);
    await p.click('#flip');
    await p.click('#self');await p.click('#orderDelta');await p.click('#orderDelta');
    a.equal(await p.locator('.row .label').first().innerText(),'copy');
    await p.click('.row');a.equal(await p.innerText('#detail h2'),'copy');
    await p.click('#zoom');a.equal(await p.locator('.frame').count(),1);
    await p.click('.crumb:first-child');await p.click('#next');a.ok(await p.isEnabled('#previous'));
    await p.click('#previous');await p.click('#swap');a.equal(await p.innerText('#detail strong'),'−15.00 pp');
    await p.click('#swap');await p.click('#guide');await p.keyboard.press('Escape');
    await paint.focus();await p.keyboard.press('Enter');a.match(await p.innerText('#bread'),/paint/);
    await p.click('.crumb:first-child');
    console.log('PASS pointer and keyboard zoom, flip, search, table sort, pagination, swap and exact share deltas');
    await p.click('#export');
    a.equal(await download(p,'saveJSON'),G.serialize(graph));
    a.equal(await download(p,'saveCSV'),V.csv(graph));
    a.equal(await download(p,'saveSVG'),V.svg(graph,'zh'));
    await p.keyboard.press('Escape');
    await p.click('#slot1');
    await p.fill('#text1','ok 2\nbad; 9');await p.click('#apply');
    a.match(await p.innerText('#problem'),/B .*第 2 行/);
    await p.setInputFiles('#file1',{name:'invalid.folded',mimeType:'text/plain',buffer:Buffer.from([255,254,253])});
    await p.waitForFunction(()=>document.querySelector('#problem').textContent.includes('UTF-8'));
    await p.keyboard.press('Escape');
    a.equal(await p.locator('#slot1 strong').innerText(),examples[1].name);
    await p.click('#slot0');await p.fill('#name0','新基线');
    await p.fill('#text0','job;<span>demo</span> 5\njob;🌿 5');await p.click('#apply');
    a.equal(await p.locator('#slot0 strong').innerText(),'新基线');
    a.equal(await p.locator('#chart span').count(),0);
    await p.click('#open');await p.setInputFiles('#load',file('pair.stackgarden.json'));
    await p.locator('#importDialog').waitFor({state:'hidden'});await p.click('#export');
    a.equal(await download(p,'saveJSON','reopened.json'),G.serialize(graph));
    await p.keyboard.press('Escape');
    console.log('PASS actual SVG, CSV and JSON downloads match the engine; invalid import preserves the active view; exact reopen');
    await p.click('#open');
    const cp=[];
    for(let i=0;i<2;i++){
      const name='run'+i+'.cpuprofile';
      execFileSync(process.execPath,['--cpu-prof','--cpu-prof-name='+name,'--cpu-prof-dir=.',path.join(root,'tools/render-demo.cjs'),...(i?['--extra']:[])],{cwd:out,timeout:25000});
      cp.push({name,text:fs.readFileSync(file(name),'utf8')});
      await p.setInputFiles('#file'+i,file(name));
      await p.waitForFunction(i=>document.querySelector('#name'+i).value==='run'+i+'.cpuprofile',i);
    }
    const real=G.compare(...cp);
    await p.click('#apply');await p.click('#export');
    a.equal(await download(p,'saveJSON','cpu.json'),G.serialize(real));
    a.equal(await download(p,'saveCSV','cpu.csv'),V.csv(real));
    await p.keyboard.press('Escape');
    console.log('PASS two freshly sampled Node processes; browser imports reproduce every sample and full-path CSV');
    await p.click('#open');
    const long='abc中文'.repeat(36);
    const many=Array.from({length:8000},(_,i)=>'scene;task'+i+' 1').join('\n');
    await p.setInputFiles('#file0',{name:'8000.folded',mimeType:'text/plain',buffer:Buffer.from(many)});
    await p.waitForFunction(()=>document.querySelector('#name0').value==='8000.folded');
    await p.fill('#name0',long);
    await p.fill('#text1',Array(128).fill('draw').join(';')+' 1');
    await p.click('#apply');await p.waitForSelector('#importDialog',{state:'hidden'});
    await layout(p,320);await p.fill('#search','task7217');a.equal(await p.locator('.row').count(),1);
    await p.click('.row');await p.click('#zoom');a.equal(await p.innerText('#detail h2'),'task7217');
    await p.click('#slot1');await p.click('#sample');a.equal(await p.innerText('#detail h2'),'blendTile');
    console.log('PASS 8,000 sibling frames plus 128 levels; recover a narrow frame using search at 320px');
  }finally{await p.context().close()}
}
async function phone(browser){
  const p=await open(browser,'zh-CN',390,true);
  try{
    await shot(p,'mobile-zh');
    await p.tap('g[aria-label^="paint ·"]');
    a.match(await p.innerText('#bread'),/paint/);
    await p.tap('#slot1');await layout(p,320);
    await p.tap('#sample');await p.tap('#swap');await p.tap('#language');
    a.equal(await p.innerText('#detail strong'),'−15.00 pp');
    await p.tap('#export');a.equal(await p.locator('#exportDialog').isVisible(),true);
    await p.tap('#exportDialog .close');await p.tap('#guide');await p.tap('#helpDialog .close');
  }finally{await p.context().close()}
  console.log('PASS touch navigation, dialogs, zoom, locale and reverse comparison');
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXE||undefined,headless:true});
  try{await desktop(browser);await phone(browser);a.deepEqual(errors,[]);a.deepEqual(net,[]);console.log('PASS offline: no external requests or browser errors')}
  finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,1800));process.exitCode=1});
