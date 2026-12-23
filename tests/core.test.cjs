'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const G=require('..');
const fs=require('node:fs'),path=require('node:path');
const record=text=>({name:'A',text}), cmp=(x,y=x)=>G.compare(record(x),record(y));
const err=(code,line)=>e=>e instanceof G.InputError && e.code===code && (!line || e.line===line);
const frame=(id,name,children=[],url='')=>({id,callFrame:{functionName:name,url,lineNumber:0,columnNumber:2},children});
const fixture=()=>({nodes:[frame(9,'launch',[20,25]),frame(20,'paint'),frame(25,'read')],samples:[9,20,25,20,20],timeDeltas:[2,3,5,8,13]});
const close=(x,y)=>a.ok(Math.abs(x-y)<1e-8,x+' vs '+y);
const item=(g,p)=>g.nodes.find(n=>G.pathOf(n)===p);

test('both demo datasets give the documented leading self delta',()=>{
  const g=G.compare(...['baseline.folded','revised.folded'].map(name=>({name,text:fs.readFileSync(path.join(__dirname,'../examples',name),'utf8')})));
  a.deepEqual(g.totals,[8000,12000]);a.equal(g.nodes.length,37);
  const top=G.rank(g)[0];a.equal(top.name,'blendTile');a.deepEqual(top.self,[640,2760]);
  close(top.selfDelta,15);close(G.rank(g,{mode:'inclusive'})[0].delta,19);
});
test('folded BOM, CRLF, blank lines, tabs, embedded spaces and Unicode',()=>{
  a.deepEqual(G.folded('\ufeff  dispatch job ; 野花 🌼\t3\r\n\r\ny 7\r').rows[0],{frames:['dispatch job','野花 🌼'],count:3});
});
test('folded keys need not be JavaScript identifiers',()=>{
  const g=cmp('__proto__;constructor 7\ntoString 1\n{call} 8');
  a.equal(item(g,'__proto__;constructor').self[0],7);a.equal(g.totals[0],16);
});
test('trailing or missing frames include the line number',()=>{
  for(const s of ['main;',';tail','x; ;y','main;;xx'])a.throws(()=>G.folded('ok 1\n'+s+' 1'),err('frame',2));
});
test('negative, missing, fractional, zero and exponent counts are not silently rounded',()=>{
  for(const s of ['x','x 0','x -1','x 1.5','x 2e3','x 09','x 2 #comment'])a.throws(()=>G.folded(s),err('count'));
});
test('non-text, empty and oversized inputs fail explicitly',()=>{
  a.throws(()=>G.folded(1),err('value'));a.throws(()=>G.folded(' \n'),err('empty'));
  a.throws(()=>G.folded('猫'.repeat(2800000)),err('bytes'));
  a.throws(()=>G.folded('x'.repeat(4097)+' 1'),err('long',1));
});
test('total limit is checked on sums',()=>{
  a.equal(G.folded('a 1000000000').total,G.limits.samples);
  a.throws(()=>G.folded('a 999999999\nb 2'),err('total',2));
});
test('unpaired surrogates, control characters and bidi overrides are refused',()=>{
  for(const b of ['\udfff','\u202e','\u0000','\u007f','\u2067','\u000b'])a.throws(()=>G.folded('a'+b+'b 4'),err('frame'));
});
test('frame length and stack depth boundaries',()=>{
  const full=Array(128).fill('work').join(';')+' 20';
  a.equal(G.folded(full).rows[0].frames.length,128);
  a.throws(()=>G.folded('root;'+full),err('depth'));
  a.throws(()=>G.folded('x'.repeat(321)+' 1'),err('frame'));
});
test('duplicate rows add self counts while ancestors track inclusive counts',()=>{
  const g=cmp('root 5\nroot;leaf 3\nroot;leaf 1','root 4\nroot;leaf 6');
  a.deepEqual(item(g,'root').values,[9,10]);a.deepEqual(item(g,'root').self,[5,4]);
  a.deepEqual(item(g,'root;leaf').self,[4,6]);close(item(g,'root').delta,0);
});
test('recursion and identically named frames under different parents remain separate',()=>{
  const g=cmp('a;a;a 7\nb;a 2\na 1');
  a.deepEqual(G.rank(g,{query:'a',mode:'inclusive'}).map(n=>n.values[0]),[8,7,7,2]);
  a.equal(item(g,'a;a;a').depth,3);
});
test('sampling density alone does not create a change',()=>{
  const g=cmp('x 7\ny 13','x 70\ny 130');
  for(const n of g.nodes){a.equal(n.delta,0);a.equal(n.selfDelta,0)}
});
test('one-sided frames retain visible weight on a common scale',()=>{
  const g=cmp('old 100','new 1');
  const rows=G.layout(g);a.deepEqual(rows.map(r=>r.width),[.5,.5]);
  a.deepEqual(rows.map(r=>r.node.delta),[100,-100]);
});
test('zoom expands one branch but does not renormalize percentage changes',()=>{
  const g=cmp('a;b 1\nc 4','a;b 2\nc 2'), focus=item(g,'a');
  const layout=G.layout(g,focus);a.equal(layout[0].width,1);close(layout[1].node.delta,30);
  a.deepEqual(G.rank(g,{focus}).map(n=>n.name),['b']);
  a.throws(()=>G.layout(g,cmp('a 1').root),err('focus'));
});
test('search, gain, loss, share and absolute sorting agree on the same rows',()=>{
  const g=cmp('draw 5\nCopy 4\nidle 1','draw 1\nCopy 2\nidle 7');
  for(const [order,name] of [['gain','idle'],['loss','draw'],['a','draw'],['b','idle'],['change','idle']])
    a.equal(G.rank(g,{order})[0].name,name);
  a.equal(G.rank(g,{query:' COPY '})[0].name,'Copy');
});
test('path: search disambiguates repeated frame labels by full call path',()=>{
  const g=cmp('renderer;paint;raster;blendTile 2\nrenderer;decode;blendTile 1\nworker;paint;raster;blendTile 1');
  a.equal(G.rank(g,{query:'blendTile'}).length,3);
  a.deepEqual(G.rank(g,{query:'PATH:RENDERER;PAINT;RASTER;BLENDTILE'}).map(G.pathOf),
    ['renderer;paint;raster;blendTile']);
  a.deepEqual(G.rank(g,{query:'path:renderer;paint',mode:'inclusive'}).map(G.pathOf).sort(),
    ['renderer;paint','renderer;paint;raster','renderer;paint;raster;blendTile'].sort());
});
test('CPU sample occurrences, not hitCount or timeDeltas, define weights',()=>{
  const x=fixture();x.nodes[1].hitCount=90;x.timeDeltas[0]=50000;
  const g=cmp(JSON.stringify(x));
  a.deepEqual(g.totals,[5,5]);a.equal(item(g,'launch;paint').self[0],3);a.equal(item(g,'launch').self[0],1);
});
test('CPU input order and node ID gaps do not matter',()=>{
  const x=fixture();x.nodes.reverse();
  const g=cmp(JSON.stringify(fixture()),JSON.stringify(x));
  a.ok(g.nodes.every(n=>n.delta===0));
});
test('CPU labels drop URL query, hash and parent directories; delimiters are encoded',()=>{
  const x=fixture();x.nodes[1]=frame(20,'a;b%',[],'file:///parent/private/app.js?x=true#part');
  const s=G.fromCPU(x);
  a.match(s,/a%3Bb%25 · app\.js:1:3/);a.doesNotMatch(s,/parent|private|part|true/);
});
test('CPU anonymous function fallback and absent children',()=>{
  const x=fixture();x.nodes[1].callFrame.functionName='';delete x.nodes[1].children;
  a.match(G.fromCPU(x),/\(anonymous\) 3/);
});
test('duplicate IDs, disconnected trees and cycles are rejected',()=>{
  for(const change of [x=>x.nodes.push(frame(25,'extra')),x=>x.nodes.push(frame(2,'other')),
    x=>x.nodes[1].children.push(25),x=>x.nodes[2].children.push(9),
    x=>x.nodes.push(frame(1,'z',[2]),frame(2,'j',[1])),x=>x.nodes[0].children.push(455)]) {
    const x=fixture();change(x);a.throws(()=>G.fromCPU(x),err('tree'));
  }
});
test('a missing samples array, empty samples, and unknown IDs do not silently pass',()=>{
  const x=fixture();x.samples=[123];a.throws(()=>G.fromCPU(x),err('badId'));
  x.samples=[];a.throws(()=>G.fromCPU(x),err('empty'));delete x.samples;a.throws(()=>G.fromCPU(x),err('profile'));
});
test('project round trip stores only canonical folded text and labels',()=>{
  const g=cmp(JSON.stringify(fixture()),'launch 3');
  const text=G.serialize(g);a.doesNotMatch(text,/timeDeltas|callFrame/);a.equal(G.serialize(G.deserialize(text)),text);
});
test('wrong project version, broken JSON and missing labels are rejected',()=>{
  a.throws(()=>G.deserialize('{"format":"stackgarden","version":2}'),err('project'));
  a.throws(()=>G.deserialize('{'),err('json'));a.throws(()=>G.prepare({name:' ',text:'x 3'}),err('name'));
  a.throws(()=>G.prepare({name:'a\nb',text:'x 3'}),err('name'));
});
test('distinct node budget enforced on the union rather than either input alone',()=>{
  const s=Array.from({length:12001},(_,i)=>'f'+i+' 1').join('\n');
  a.throws(()=>cmp(s,s.replaceAll('f','g')),err('size'));
});
test('generated forests conserve counts, fit parents and reverse symmetrically',()=>{
  let seed=79;
  function next(m){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed>>>8)%m}
  function run(){return Array.from({length:50},()=>Array.from({length:1+next(6)},()=>String(next(4))).join(';')+' '+(next(32)+1)).join('\n')}
  for(let i=0;i<55;i++){
    const x=run(),y=run(),g=cmp(x,y),rev=cmp(y,x);
    const lookup=new Map(rev.nodes.map(n=>[G.pathOf(n),n]));
    const slots=new Map(G.layout(g).map(r=>[r.node,r]));slots.set(g.root,{left:0,width:1});
    for(const n of g.nodes){
      const r=lookup.get(G.pathOf(n));a.ok(r);close(n.delta,-r.delta);close(n.mass,r.mass);
      for(const j of [0,1])a.equal(n.values[j],n.children.reduce((z,c)=>z+c.values[j],n.self[j]));
      const box=slots.get(n);let prev=box.left;
      for(const child of n.children){const q=slots.get(child);close(q.left,prev);prev=q.left+q.width}
      a.ok(prev<=box.left+box.width+1e-8);
    }
    close(g.nodes.reduce((r,n)=>r+n.selfDelta,0),0);
  }
});
