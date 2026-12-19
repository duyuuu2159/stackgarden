'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const G=require('..'),V=require('../src/export.js');
const tool=path.resolve(__dirname,'../tools/report.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'garden 中 '));
test.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
const run=(...args)=>spawnSync(process.execPath,[tool,...args],{cwd:temp,encoding:'utf8',timeout:10000});
const files=['a baseline.folded','对比.folded'];
const raw=['main;hello 3\nmain;done 7\n','main;hello 16\nmain;done 4\n'];
files.forEach((file,i)=>fs.writeFileSync(path.join(temp,file),raw[i]));
const demo=G.compare(...files.map((name,i)=>({name,text:raw[i]})));
test('help is zero and describes the project workflow',()=>{
  const r=run('--help');a.equal(r.status,0);a.match(r.stdout,/stackgarden\.json/);a.equal(r.stderr,'');
});
test('new HTML report is fully inline and contains both inputs',()=>{
  const r=run(...files,'--lang','zh');a.equal(r.status,0,r.stderr);a.match(r.stdout,/window.InitialProfiles=/);
  a.match(r.stdout,/对比\.folded/);a.match(r.stdout,/window.InitialLang="zh"/);
  a.doesNotMatch(r.stdout,/file:\/\/\/|src="src\//);
});
test('CLI CSV and SVG are exactly the same as the core exports',()=>{
  for(const [name,text] of [['csv',V.csv(demo)],['svg',V.svg(demo)]]){
    const r=run('--format',name,...files);a.equal(r.status,0,r.stderr);a.equal(r.stdout,text);
  }
});
test('saved project reopens and is portable across directories',()=>{
  const out='project.json';const r=run(...files,'--format','json','-o',out);a.equal(r.status,0,r.stderr);
  a.equal(fs.readFileSync(path.join(temp,out),'utf8'),G.serialize(demo));
  const again=run(out,'--format','svg','--lang','zh');a.equal(again.status,0,again.stderr);a.equal(again.stdout,V.svg(demo,'zh'));
});
test('refusal to overwrite is atomic even when an input is chosen',()=>{
  const r=run(...files,'-o',files[0]);a.equal(r.status,2);a.equal(r.stdout,'');
  a.equal(fs.readFileSync(path.join(temp,files[0]),'utf8'),raw[0]);
});
test('unknown options and bad arity stop with status 2',()=>{
  for(const args of [[],['--oops'],[...files,'--format','bad'],[...files,'--lang','xx'],[...files,'-o']]){
    const r=run(...args);a.equal(r.status,2);a.match(r.stderr,/Usage:/);
  }
});
test('malformed UTF-8 does not create a partial report',()=>{
  fs.writeFileSync(path.join(temp,'bad.folded'),Buffer.from([0xc0,0xc2,0xff]));
  const r=run(files[1],'bad.folded','-o','bad.html');a.equal(r.status,2);
  a.ok(!fs.existsSync(path.join(temp,'bad.html')));
});
test('actual sampled Node workloads are converted and normalized without source directories',()=>{
  for(const file of ['first.cpuprofile','second.cpuprofile']){
    const r=spawnSync(process.execPath,['--cpu-prof','--cpu-prof-dir=.', '--cpu-prof-name='+file,path.resolve(__dirname,'../tools/render-demo.cjs'),...(file.startsWith('s')?['--extra']:[])],{cwd:temp,encoding:'utf8',timeout:25000});
    a.equal(r.status,0,r.stderr);
  }
  const result=run('first.cpuprofile','second.cpuprofile','--format','json');
  a.equal(result.status,0,result.stderr);a.doesNotMatch(result.stdout,/file:\/\/\/|timeDeltas/);
  const g=G.deserialize(result.stdout);
  for(const [i,file] of ['first.cpuprofile','second.cpuprofile'].entries()){
    const sampled=JSON.parse(fs.readFileSync(path.join(temp,file),'utf8'));
    a.equal(sampled.samples.length,g.totals[i]);a.ok(g.totals[i]>0);
  }
});
