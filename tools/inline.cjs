#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
function render(seed, lang='') {
  const scripts=[];
  const html=read('index.html')
    .replace(/<script defer src="(src\/\w+\.js)"><\/script>/g,(_,file)=>{
      let source=read(file);
      if (file==='src/demo.js' && seed) {
        const literal=JSON.stringify(seed.inputs).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
        source+=';\nwindow.InitialProfiles='+literal+';\nwindow.InitialLang='+JSON.stringify(lang==='zh'?'zh':'en')+';';
      }
      scripts.push('<script>\n'+source.replace(/<\/script/gi,'<\\/script')+'\n</script>');
      return '';
    })
    .replace('<link rel="stylesheet" href="src/studio.css">',()=>'<style>\n'+read('src/studio.css')+'\n</style>')
    .replace('</body>',()=>scripts.join('\n')+'\n<!--\n'+read('LICENSE').replaceAll('--','—')+'\n-->\n</body>');
  if (scripts.length!==4 || html.includes('href="src/studio.css"')) throw Error('Check the inline asset list.');
  return html;
}
if (require.main===module) {
  const filename=process.argv[2]||'dist/stackgarden.html';
  if(path.extname(filename).toLowerCase()!=='.html') throw Error('Provide a new .html file');
  fs.mkdirSync(path.dirname(path.resolve(filename)),{recursive:true});
  fs.writeFileSync(filename,render(),{flag:'wx'});
  console.log('Created',filename);
}
module.exports=render;
