#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const G = require('../src/core.js'), V = require('../src/export.js');
const render = require('./inline.cjs');
const usage = [
  'Usage: stackgarden A.folded B.cpuprofile [--format html|svg|csv|json] [--lang en|zh] [-o new-file]',
  '   or: stackgarden pair.stackgarden.json [options]',
  'Defaults to a portable HTML report on stdout. Inputs are UTF-8. No overwrite.'
].join('\n');
function read(file, cap=G.limits.bytes) {
  const stat=fs.statSync(file);
  if (!stat.isFile() || stat.size>cap) throw Error('Expected regular file up to '+cap+' bytes');
  return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file));
}
function run(args) {
  if (args.includes('--help') || args.includes('-h')) {console.log(usage);return;}
  const files=[];
  let format='html', output='', lang='en', literal=false;
  for (let i=0;i<args.length;i++) {
    const token=args[i];
    if (literal || !token.startsWith('-')) {files.push(token);continue;}
    if (token==='--') {literal=true;continue;}
    if (!args[i+1]) throw Error(usage);
    if (token==='--format') format=args[++i];
    else if (token==='--lang') lang=args[++i];
    else if (token==='-o' || token==='--output') output=args[++i];
    else throw Error(usage);
  }
  if (!['html','svg','csv','json'].includes(format) || !['en','zh'].includes(lang) || ![1,2].includes(files.length)) throw Error(usage);
  const graph=files.length===1 ? G.deserialize(read(files[0], G.limits.bytes*6+1024)) :
    G.compare(...files.map(f=>({name:path.basename(f),text:read(f)})));
  const content=format==='json' ? G.serialize(graph) : format==='svg' ? V.svg(graph,lang) :
    format==='csv' ? V.csv(graph) : render(graph,lang);
  if (output) fs.writeFileSync(output,content,{flag:'wx'});
  else process.stdout.write(content);
}
try {run(process.argv.slice(2));}
catch (err) {console.error('stackgarden:',err.message);process.exitCode=2;}
