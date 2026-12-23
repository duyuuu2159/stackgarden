'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const G=require('..'), V=require('../src/export.js');
const render=require('../tools/inline.cjs');
const graph=(text='main;draw 5\nmain 3')=>G.compare({name:'before<&>',text},{name:'after',text:'main 3\nmain;write 1'});
test('color changes distinguish direction, boundaries and neutral',()=>{
  const changes=[-10,-5,-2,-.1,0,.1,2,5,10];
  a.deepEqual(changes.map(V.scale),V.colors);a.equal(V.scale(-100),V.colors[0]);a.equal(V.scale(100),V.colors.at(-1));
});
test('formatting keeps direction for tiny changes and normalizes zero',()=>{
  a.equal(V.pp(0),'0.00 pp');a.equal(V.pp(-12.34),'−12.34 pp');a.equal(V.pp(.0002),'+<0.01 pp');
  a.equal(V.pct(.0001),'<0.01%');a.equal(V.pct(100),'100.00%');
});
test('SVG is standalone and encodes all text fields',()=>{
  const s=V.svg(graph('main;A&B</text> 21'));
  a.match(s,/xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  a.match(s,/before&lt;&amp;&gt;/);a.match(s,/A&amp;B&lt;\/text&gt;/);
  a.doesNotMatch(s,/class="frame"|data-id|<script|NaN|undefined/);
});
test('narrow paths are counted, not rendered as buttons that overlap their neighbors',()=>{
  const c=V.chart(graph('main 10000\nmain;tiny 1'),{width:400,interactive:true,query:'tiny'});
  a.equal(c.omitted,1);a.equal(c.matches,1);a.doesNotMatch(c.content,/tiny/);a.match(c.content,/role="button"/);
});
test('a query highlights matches without changing the graph geometry',()=>{
  const g=graph(),c=V.chart(g), h=V.chart(g,{query:'DRAW'});
  a.equal(h.matches,1);a.equal(h.height,c.height);a.match(h.content,/opacity="\.31"/);
  const coords=s=>s.match(/translate\([^)]+\)/g);a.deepEqual(coords(c.content),coords(h.content));
});
test('path query highlights only a matching full call path',()=>{
  const g=G.compare({name:'a',text:'renderer;paint;raster;blendTile 2\nrenderer;decode;blendTile 1\nworker;paint;raster;blendTile 1'},
    {name:'b',text:'renderer;paint;raster;blendTile 1\nrenderer;decode;blendTile 2\nworker;paint;raster;blendTile 1'});
  const c=V.chart(g,{query:'path:renderer;paint;raster;blendTile'});
  a.equal(c.matches,1);
  a.equal((c.content.match(/stroke="#163339"/g)||[]).length,1);
  a.equal((c.content.match(/opacity="\.31"/g)||[]).length,9);
});
test('flipping changes vertical placement; invalid layout sizes fail',()=>{
  const g=graph();a.notEqual(V.chart(g).content,V.chart(g,{invert:true}).content);
  for(const width of [0,59,NaN,Infinity,20000])a.throws(()=>V.chart(g,{width}),RangeError);
});
test('short labels do not split surrogate pairs',()=>{
  a.ok(V.short('🌊'.repeat(30),104).endsWith('…'));a.doesNotMatch(V.short('🌊'.repeat(30),104),/[\ud800-\udfff]/u);
});
test('CSV preserves quotes and commas, uses CRLF, and disarms formula-like labels',()=>{
  const s=V.csv(graph('=sum;@"a,b" 7\n＋x 2'));
  a.ok(s.startsWith('\ufeffpath,frame,depth'));a.ok(s.endsWith('\r\n'));
  a.ok(s.includes('"\u0027=sum;@""a,b""","\u0027@""a,b"""'));a.ok(s.includes('"\u0027＋x"'));
});
test('CSV contains one row per path and includes exclusive as well as inclusive data',()=>{
  const g=graph(),s=V.csv(g).trimEnd().split('\r\n');a.equal(s.length,g.nodes.length);
  a.match(s[1],/^"main","main",1,8,4,3,3,100\.000000000,100\.000000000,0\.000000000,/);
});
test('portable HTML embeds the data literally without ending script elements',()=>{
  const g=graph('main;</script><p>record</p> 1');
  const page=render(g,'zh');a.equal(page.match(/<\/script>/gi).length,4);
  a.ok(page.includes('MIT License'));a.ok(page.includes('\\u003c/script\\u003e'));
  a.ok(!page.includes('<p>record</p>'));a.ok(!page.includes('src="src/'));
});
test('export is stable across repeated renders and language changes only headings',()=>{
  const g=graph();a.equal(V.svg(g),V.svg(g));a.match(V.svg(g,'zh'),/采样占比对比/);
  a.ok(V.svg(g,'zh').includes(V.chart(g).content));
});
