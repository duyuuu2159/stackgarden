(() => {
  'use strict';
  const G=window.StackGarden, V=window.GardenView;
  const $=id=>document.getElementById(id);
  const el=(tag,cls='',value='')=>{
    const element=document.createElement(tag);
    element.className=cls; element.textContent=value; return element;
  };
  const label=(e,text)=>{e.title=text;e.setAttribute('aria-label',text)};
  const linkedLocale = new URLSearchParams(location.search).get('lang')?.toLowerCase();
  const linkedLanguage = ['zh', 'zh-cn', 'zh-hans'].includes(linkedLocale) ? 'zh'
    : linkedLocale === 'en' ? 'en' : null;
  let lang=linkedLanguage || window.InitialLang || (navigator.language.startsWith('zh') ? 'zh':'en');
  const t=(en,zh)=>lang==='zh'?zh:en;
  const textNodes=Array.from(document.querySelectorAll('[data-zh]'),n=>[n,n.textContent]);
  const number=n=>n.toLocaleString('en-US');
  const style=n=>n>0?'up':n<0?'down':'';
  let model=G.compare(...(window.InitialProfiles||window.StackDemo)), sample=!window.InitialProfiles;
  let focus=model.root, current=G.rank(model)[0], mode='self', order='change', page=0, inverted=false;
  let currentSearch='', perPage=8;
  const path=n=>G.ancestors(n).map(k=>k.name).join(' › ');
  const parentName=n=>n.parent?.parent?path(n.parent):t('Top level','顶层');
  const all=t=>Array.from(document.querySelectorAll(t));

  for(const color of V.colors) {
    const tile=el('span');tile.style.background=color;$('scale').append(tile);
  }
  function translate() {
    document.documentElement.lang=t('en','zh-CN');
    document.title='StackGarden · '+t('Profile comparison','采样记录对比');
    for(const [n,value] of textNodes)n.textContent=t(value,n.dataset.zh);
    $('language').textContent=t('中文','EN');$('language').lang=t('zh-CN','en');
    $('search').placeholder=t('Frame name or path:…','栈帧名或路径：…');
    for(const [id,en,zh] of [
      ['search','Find a frame or full path','查找栈帧或完整路径'],['flip','Reverse the graph direction','上下翻转'],
      ['swap','Swap A and B','交换 A、B'],['next','Next page','下一页'],['previous','Previous page','上一页'],
      ['orderA','Sort by A share','按 A 占比排序'],['orderB','Sort by B share','按 B 占比排序'],
      ['orderDelta','Sort: absolute / rising / falling','排序：绝对变化 / 上升 / 下降']
    ])label($(id),t(en,zh));
    for(const b of all('.close'))label(b,t('Close','关闭'));
    $('scale').title=t('B − A: 0, ±2, ±5, ±10 percentage points','B − A 分界：0、±2、±5、±10 个百分点');
  }

  function sources() {
    model.inputs.forEach(({name},i)=>{
      const slot=$('slot'+i);
      slot.querySelector('strong').textContent=name;
      slot.querySelector('.count').textContent=number(model.totals[i])+t(' samples',' 个采样');
      label(slot,t('Change ','更换 ')+'AB'[i]+' · '+name);
    });
    $('origin').textContent=sample?t('Synthetic example','模拟示例'):t('Local data','本机数据');
  }
  function breadcrumb() {
    const root=$('bread');root.replaceChildren();
    const chain=G.ancestors(focus);
    const items=chain.length<=2?[model.root,...chain]:[model.root,...chain.slice(-2)];
    for(const n of items) {
      const b=el('button','crumb',n.parent?n.name:t('All stacks','全部调用'));
      b.disabled=focus===n;b.title=path(n)||b.textContent;
      b.onclick=()=>zoomTo(n);if(n.parent)root.append(el('span','','›'));root.append(b);
    }
  }
  function chart(reset=false) {
    $('hover').hidden=true;
    const container=$('chart');
    const width=container.clientWidth;
    if(width<60)return;
    const res=V.chart(model,{focus,selected:current,query:currentSearch,interactive:true,
      width,height:width<600?34:41,invert:inverted});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width',width);svg.setAttribute('height',res.height);
    svg.setAttribute('viewBox','0 0 '+width+' '+res.height);
    svg.setAttribute('aria-label',t('Call path comparison','调用路径对比'));
    svg.innerHTML=res.content;
    for(const title of svg.querySelectorAll('title'))title.remove();
    container.replaceChildren(svg);
    if(reset)container.scrollTop=inverted?container.scrollHeight:0;
    const messages=[];
    if(currentSearch)messages.push(res.matches+t(' matches',' 个匹配'));
    if(res.omitted)messages.push(res.omitted+t(' narrow frames hidden',' 个过窄栈帧已隐藏'));
    messages.push(t('Width: mean share · Color: B − A (pp)','宽度：平均占比 · 颜色：B − A（百分点）'));
    $('summary').textContent=messages.join(' · ');
    $('flip').setAttribute('aria-pressed',String(inverted));
  }
  function detail() {
    const root=$('detailBody'),n=current, own=mode==='self';
    root.replaceChildren();
    const title=el('div','caption');
    title.append(el('h2','',n.name),el('p','path',parentName(n)));root.append(title);
    const d=own?n.selfDelta:n.delta, pct=own?n.own:n.shares;
    const comparison=el('div','compare');
    comparison.append(el('span','',own?t('Self share','自身占比'):t('Inclusive share','含子调用占比')),el('strong',style(d),V.pp(d)));
    root.append(comparison);
    for(const i of [0,1]){
      const meter=el('div','meter');
      const line=el('div','line'),fill=el('i');fill.style.width=pct[i]+'%';
      fill.style.background=i===0?'#98acb6':V.scale(d);
      line.append(fill);
      meter.append(el('b','','AB'[i]),line,el('span','',V.pct(pct[i])));
      root.append(meter);
    }
    const nums=own?n.self:n.values;
    root.append(el('p','note',number(nums[0])+' / '+number(model.totals[0])+' → '+number(nums[1])+' / '+number(model.totals[1])+t(' samples. Shares use the full run.',' 个采样。占比按全组计算。')));
    $('zoom').disabled=focus===n;
  }
  function table() {
    const ranking=G.rank(model,{mode,order,focus,query:currentSearch});
    const own=mode==='self', metric=own?'selfDelta':'delta', counts=own?'own':'shares';
    const max=ranking.reduce((value,n)=>Math.max(value,Math.abs(n[metric])),0) || 1;
    const root=$('rows');root.replaceChildren();
    const total=Math.max(1,Math.ceil(ranking.length/perPage));page=Math.max(0,Math.min(page,total-1));
    const from=page*perPage;
    for(const n of ranking.slice(from,from+perPage)) {
      const row=el('button','row');row.title=path(n);row.dataset.ref=n.id;
      const name=el('span','stack');name.append(el('span','label',n.name),el('small','',parentName(n)));
      row.append(name,...n[counts].map(v=>el('span','',V.pct(v))));
      const delta=el('span','delta'),bar=el('span','bar'),indicator=el('i');
      const value=n[metric];indicator.style.width=(50*Math.abs(value)/max)+'%';
      indicator.style.left=(50+Math.min(0,50*value/max))+'%';
      indicator.style.background=value>0?'#fc855b':'#47bda4';
      bar.append(indicator);delta.append(bar,el('b',style(value),V.pp(value)));row.append(delta);
      row.setAttribute('aria-pressed',String(current===n));
      row.onclick=()=>{
        current=n;
        for(const r of all('.row'))r.setAttribute('aria-pressed',String(r===row));
        detail();chart();
        if(innerWidth<=866)$('detail').scrollIntoView({block:'nearest'});
      };
      root.append(row);
    }
    if(!ranking.length)root.append(el('p','empty',t('No matching frames. Try Inclusive or clear the search.','没有匹配的栈帧。试试「含子调用」或清空搜索。')));
    $('pages').textContent=(ranking.length?from+1:0)+'–'+Math.min(ranking.length,from+perPage)+' / '+number(ranking.length);
    $('previous').disabled=!page;$('next').disabled=page>=total-1;
    $('self').setAttribute('aria-pressed',String(own));$('inclusive').setAttribute('aria-pressed',String(!own));
    for(const [id,active] of [['orderA',order==='a'],['orderB',order==='b'],['orderDelta',!['a','b'].includes(order)]]) {
      $(id).classList.toggle('sorted',active);$(id).classList.toggle('asc',active && order==='loss');
    }
    $('orderDelta').textContent=order==='gain'?t('Increase','上升'):order==='loss'?t('Decrease','下降'):t('Change','变化');
  }
  function render(reset=false){sources();breadcrumb();chart(reset);table();detail()}
  function load(modelToUse,isSample=false) {
    model=modelToUse;sample=isSample;focus=model.root;mode='self';order='change';current=G.rank(model)[0];
    currentSearch=$('search').value='';page=0;render(true);
  }
  function zoomTo(n) {
    focus=n;page=0;
    if(n!==model.root){current=n;mode='inclusive'}
    else {current=G.rank(model,{mode,order})[0]}
    render(true);
    if($('forest').getBoundingClientRect().top<0)$('forest').scrollIntoView({block:'start'});
  }
  function frame(event) {
    const g=event.target.closest('.frame');return g && model.nodes[Number(g.dataset.id)];
  }
  $('chart').onclick=e=>{const n=frame(e);if(n)zoomTo(n)};
  $('chart').onkeydown=e=>{
    const n=frame(e);
    if(n && ['Enter',' '].includes(e.key)) {
      e.preventDefault();zoomTo(n);$('bread').querySelector('button').focus();
    }
  };
  $('chart').onpointermove=e=>{
    const tip=$('hover'),n=frame(e);
    if(!n || e.pointerType==='touch'){tip.hidden=true;return}
    tip.textContent=n.name+'\nA '+V.pct(n.shares[0])+' → B '+V.pct(n.shares[1])+'   '+V.pp(n.delta);
    tip.hidden=false;
    tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-10,e.clientX+12))+'px';
    tip.style.top=Math.max(6,Math.min(innerHeight-tip.offsetHeight-10,e.clientY+16))+'px';
  };
  $('chart').onpointerleave=()=>{$('hover').hidden=true};
  document.addEventListener('scroll',()=>{$('hover').hidden=true},true);
  $('zoom').onclick=()=>zoomTo(current);
  $('swap').onclick=()=>load(G.compare(...model.inputs.slice().reverse()),sample);
  $('flip').onclick=()=>{inverted=!inverted;chart(true)};
  $('language').onclick=()=>{lang=t('zh','en');translate();render()};
  $('guide').onclick=()=>$('helpDialog').showModal();
  $('export').onclick=()=>$('exportDialog').showModal();
  $('search').oninput=()=>{currentSearch=$('search').value.trim();page=0;chart();table()};
  $('orderA').onclick=()=>{order='a';page=0;table()};
  $('orderB').onclick=()=>{order='b';page=0;table()};
  $('orderDelta').onclick=()=>{
    order=order==='change'?'gain':order==='gain'?'loss':'change';page=0;table();
  };
  for(const id of ['self','inclusive'])$(id).onclick=()=>{mode=id;page=0;table();detail()};
  $('previous').onclick=()=>{page--;table()};$('next').onclick=()=>{page++;table()};

  let busy=0,generation=0;
  for(const b of all('.close'))b.onclick=()=>b.closest('dialog').close();
  $('importDialog').onclose=()=>{generation++;busy=0;$('fields').replaceChildren()};
  function errorMessage(err) {
    return err instanceof G.InputError ? err.localized(lang) : t('Could not read UTF-8 file.','无法读取 UTF-8 文件。');
  }
  function lock(value) {
    busy+=value;
    $('apply').disabled=busy>0;$('sample').disabled=busy>0;
    for(const e of all('#importDialog input, #importDialog textarea'))e.disabled=busy>0;
  }
  async function readFile(file,i) {
    if(!file || busy)return;
    const id=generation;
    lock(1);$('problem').textContent='';
    try{
      const max=i===-1?G.limits.bytes*6+1024:G.limits.bytes;
      if(file.size>max)throw new G.InputError('bytes');
      const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if(generation!==id || !$('importDialog').open)return;
      if(i===-1){load(G.deserialize(data));$('importDialog').close()}
      else {
        const record=G.prepare({name:file.name,text:data});
        $('name'+i).value=record.name;$('text'+i).value=record.text;
      }
    }catch(err){if(id===generation)$('problem').textContent=errorMessage(err)}
    finally{if(id===generation)lock(-1)}
  }
  function edit(side=0) {
    $('fields').replaceChildren();$('problem').textContent='';
    model.inputs.forEach(({name,text},i)=>{
      const letter='AB'[i],zone=el('section','field'),head=el('div','head');
      const input=el('input');input.type='text';input.value=name;input.maxLength=180;input.id='name'+i;
      label(input,t('Label ','记录名 ')+letter);
      const box=el('textarea');box.value=text;box.id='text'+i;box.spellcheck=false;
      label(box,t('Folded stacks ','折叠栈 ')+letter);
      const loader=el('label','load'),picker=el('input');picker.type='file';picker.id='file'+i;
      picker.onchange=()=>{readFile(picker.files[0],i);picker.value=''};
      loader.append(picker,el('span','',t('Choose file','选择文件')));
      head.append(el('b','letter',letter),input,loader);zone.append(head,box);
      zone.ondragover=e=>{e.preventDefault();zone.classList.add('drop')};
      zone.ondragleave=()=>zone.classList.remove('drop');
      zone.ondrop=e=>{e.preventDefault();zone.classList.remove('drop');readFile(e.dataTransfer.files[0],i)};
      $('fields').append(zone);
    });
    $('load').value='';lock(0);$('importDialog').showModal();$('text'+side).focus();$('text'+side).setSelectionRange(0,0);$('text'+side).scrollTop=0;
  }
  $('open').onclick=$('slot0').onclick=()=>edit(0);
  $('slot1').onclick=()=>edit(1);
  $('load').onchange=e=>{readFile(e.target.files[0],-1);e.target.value=''};
  $('apply').onclick=()=>{
    const records=[];
    let side=0;
    try{
      for(;side<2;side++){
        const input={name:$('name'+side).value,text:$('text'+side).value};
        const p=G.prepare(input);records.push({name:p.name,text:p.text});
      }
      load(G.compare(...records));$('importDialog').close();
    }catch(err){
      $('problem').textContent=(side<2?'AB'[side]+' · ':'')+errorMessage(err);
    }
  };
  $('sample').onclick=()=>{load(G.compare(...window.StackDemo),true);$('importDialog').close()};

  function save(filename,content,type) {
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('saveSVG').onclick=()=>save('comparison.svg',V.svg(model,lang),'image/svg+xml');
  $('saveCSV').onclick=()=>save('paths.csv',V.csv(model),'text/csv;charset=utf-8');
  $('saveJSON').onclick=()=>save('pair.stackgarden.json',G.serialize(model),'application/json');
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]'))return;
    if(e.key==='/' && document.activeElement!==$('search')){
      e.preventDefault();$('search').focus();$('search').select();
    }
    if(e.key==='Escape') {
      if(currentSearch){e.preventDefault();$('search').value='';$('search').oninput()}
      else if(focus.parent)zoomTo(focus.parent);
      else $('search').blur();
    }
  });
  let lastWidth=0;
  new ResizeObserver(()=>{
    const w=$('chart').clientWidth;
    if(lastWidth!==w){lastWidth=w;chart()}
  }).observe($('chart'));
  translate();render(true);
})();
