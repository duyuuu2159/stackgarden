/* Rendering and exports shared by the portable page and CLI. */
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else globalThis.GardenView = factory(globalThis.StackGarden);
})(function (G) {
  'use strict';
  const colors = Object.freeze(['#47c5ac','#89dec8','#b7eadb','#d9f3e9','#dce5ea','#ffe6b5','#ffcb82','#ffa16a','#ff805c']);
  function scale(pp) {
    const v = Math.abs(pp);
    return colors[4 + Math.sign(pp)*(v>=10 ? 4 : v>=5 ? 3 : v>=2 ? 2 : v>0 ? 1 : 0)];
  }
  const escape = s => String(s).replace(/[<>&"']/g, c =>
    ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'})[c]);
  function short(s,available,size=13) {
    let total=0, result='';
    for (const c of s) {
      const w = c.charCodeAt(0) > 255 ? size*1.05 : size*0.64;
      if (total + w > available) return result.length > 1 ? Array.from(result).slice(0,-1).join('')+'…' : '';
      result+=c;total+=w;
    }
    return result;
  }
  const pct = n => n > 0 && n < 0.005 ? '<0.01%' : n.toFixed(2)+'%';
  const pp = n => (n>0?'+':n<0?'−':'') + (n!==0 && Math.abs(n)<0.005 ? '<0.01' : Math.abs(n).toFixed(2)) + ' pp';
  function chart(graph, {width=1440, focus=graph.root, height=39, selected, query='', invert=false, interactive=false}={}) {
    if (!Number.isFinite(width) || width<60 || width>10000 || !Number.isFinite(height) || height<20 || height>100) throw RangeError('Invalid size');
    const rows=G.layout(graph,focus);
    const levels=rows.reduce((n,r)=>Math.max(n,r.top+1),0);
    const textSize=width<550 ? 11.5 : 13;
    const search=query.trim().toLowerCase(), matchesQuery=G.queryMatcher(query);
    const output=[];
    let omitted=0, matches=0;
    for (const {node,left,top,width:ratio} of rows) {
      const matched = search && matchesQuery(node);
      if (matched) ++matches;
      const w = ratio * width;
      if (w < 1.5) { ++omitted; continue; }
      const x=(left*width+1).toFixed(2), y=(invert ? levels-top-1 : top)*height+1;
      const change=pp(node.delta), showChange=w>194;
      const label=short(node.name,w-(showChange?116:18),textSize);
      const title=node.name+' · A '+pct(node.shares[0])+' → B '+pct(node.shares[1])+' · '+change;
      const active=node===selected || matched;
      const frameWidth=Math.max(.6,w-2).toFixed(2);
      const attr=interactive ? ' data-id="'+node.id+'" class="frame" role="button" tabindex="'+(w>39?'0':'-1')+'" aria-label="'+escape(title)+'"' : '';
      output.push('<g transform="translate('+x+' '+y+')"'+attr+(search && !matched?' opacity=".31"':'')+'><title>'+escape(title)+'</title>');
      output.push('<rect width="'+frameWidth+'" height="'+(height-2)+'" rx="'+(w>10?4:1)+'" fill="'+scale(node.delta)+'"'+(active?' stroke="#163339" stroke-width="1.8"':'')+'/>');
      if (label) output.push('<text x="8" y="'+((height-2)/2+4)+'" font-size="'+textSize+'" font-weight="600">'+escape(label)+'</text>');
      if (showChange) output.push('<text x="'+(w-11).toFixed(1)+'" y="'+((height-2)/2+4)+'" text-anchor="end" font-size="12">'+escape(change)+'</text>');
      output.push('</g>');
    }
    return {height:levels*height,width,omitted,matches,content:'<g font-family="Consolas, Menlo, monospace" fill="#162d32">'+output.join('')+'</g>'};
  }

  function svg(graph, lang='en') {
    const zh=lang==='zh', w=1512, c=chart(graph), height=c.height+224;
    const clip=s=>escape(short(s,465,17));
    const title=zh?'采样占比对比':'Sample share comparison';
    const labels=graph.inputs.map((input,i)=>'AB'[i]+'   '+clip(input.name)+'   ('+graph.totals[i]+')');
    const footer=zh?'宽度 = 两次采样占比的均值。颜色 = B − A，单位为百分点。数值不是运行时长。':'Width = mean share of samples. Color = B − A in percentage points, not elapsed time.';
    const foot = zh ? '个细小栈帧未绘制' : 'narrow frames omitted';
    const legend=colors.map((color,i)=>'<rect x="'+(647+i*25)+'" width="24" height="13" rx="2" fill="'+color+'"/>').join('');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+height+'" viewBox="0 0 '+w+' '+height+'" font-family="Segoe UI, sans-serif" fill="#162d32">\n' +
      '<title>StackGarden · '+title+'</title><rect width="100%" height="100%" fill="#fff"/>' +
      '<text x="36" y="47" font-size="26" font-weight="700">StackGarden  /  '+title+'</text>' +
      '<g font-family="Consolas, monospace" font-size="17"><text x="36" y="88">'+labels[0]+'</text><text x="775" y="88">'+labels[1]+'</text></g>' +
      '<g transform="translate(36 114)">'+c.content+'</g>' +
      '<g transform="translate(0 '+(c.height+142)+')">'+legend+
      '<text x="625" y="12" text-anchor="end">−10 pp</text><text x="894" y="12">+10 pp</text></g>' +
      '<text x="36" y="'+(height-29)+'" font-size="16">'+footer+'</text>' +
      (c.omitted ? '<text x="1476" text-anchor="end" y="'+(height-29)+'">'+c.omitted+' '+foot+'</text>' : '')+
      '</svg>\n';
  }
  // Textual cells only. Formula-like prefixes are quoted as literal spreadsheet text.
  function cell(s) {
    const text = /^[\s\ufeff]*[=+\-@＝＋－＠]/u.test(s) ? "'"+s : s;
    return '"'+text.replace(/"/g,'""')+'"';
  }
  function csv(graph) {
    const out = ['path,frame,depth,inclusive_A,inclusive_B,self_A,self_B,share_A_pct,share_B_pct,change_pp,self_A_pct,self_B_pct,self_change_pp'];
    for (const n of graph.nodes.slice(1)) {
      const values = [...n.shares,n.delta,...n.own,n.selfDelta].map(x=>x.toFixed(9));
      out.push([cell(G.pathOf(n)),cell(n.name),n.depth,...n.values,...n.self,...values].join(','));
    }
    return '\ufeff'+out.join('\r\n')+'\r\n';
  }
  return Object.freeze({scale,colors,escape,short,pct,pp,chart,svg,csv});
});
