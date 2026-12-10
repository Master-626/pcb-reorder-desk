#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from './src/engine.mjs';
import { csvEvidence } from './src/export.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
const help=`PCB Reorder Desk 1.0.0 · review only
  node cli.mjs serve [--port 8781]
  node cli.mjs audit <case.json> [--format json|csv] [--out evidence.json] [--fail-on-findings]
  node cli.mjs demo <new-case.json>
A case contains both source tables for each revision. To load them from disk,
replace a revision's bom/cpl strings with bomFile/cplFile paths relative to
case.json. JSON is the default; CSV exports the full spreadsheet ledger.
No corrected production file is produced. Exit 2: invalid inputs;
exit 3 with --fail-on-findings: differences or unresolved references.`;
async function textfile(f,limit=12*1024*1024){
  if((await stat(f)).size>limit)throw Error('File too large: '+path.basename(f));
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await readFile(f));
}
async function run(){
 const args=process.argv.slice(2),cmd=args.shift()||'serve';
 if(['--help','-h','help'].includes(cmd)){console.log(help);return}
 if(cmd==='--version'){console.log('1.0.0');return}
 if(cmd==='demo'&&args.length===1){await writeFile(args[0],await readFile(path.join(root,'examples/case.json')),{flag:'wx'});return}
 if(cmd==='audit'){
    const f=args.shift();if(!f)throw Error(help);
    let out,fail=false,format='json',formatSet=false;
    while(args.length){
      const k=args.shift();
      if(k==='--out'&&!out){
        const value=args.shift();
        if(!value||['--out','--format','--fail-on-findings'].includes(value))throw Error('Missing output path for --out');
        out=value;
      }else if(k==='--format'&&!formatSet){
        const value=args.shift();
        if(!['json','csv'].includes(value))throw Error('--format must be json or csv');
        format=value;formatSet=true;
      }else if(k==='--fail-on-findings')fail=true;
      else throw Error('Unknown or incomplete argument '+k);
    }
    const c=JSON.parse((await textfile(f)).replace(/^\uFEFF/,''));for(const side of ['baseline','candidate']){
      const rev=c[side];if(!rev||typeof rev!=='object')throw Error('Missing '+side+' revision.');
      for(const field of ['bom','cpl'])if(Object.hasOwn(rev,field+'File')){
        if(Object.hasOwn(rev,field))throw Error('Choose embedded text or file for '+side+' '+field);
        if(typeof rev[field+'File']!=='string')throw Error('Invalid source path.');
        rev[field]=await textfile(path.resolve(path.dirname(path.resolve(f)),rev[field+'File']));delete rev[field+'File'];
      }
    }
    const a=analyze(c),b=format==='csv'?csvEvidence(a):JSON.stringify(a,null,2)+'\n';if(out)await writeFile(out,b,{flag:'wx'});else process.stdout.write(b);
    if(fail&&(!a.alignment.ok||a.rows.some(r=>r.status!=='same')))process.exitCode=3;return
 }
 if(cmd!=='serve')throw Error(help);
 let port=8781;if(args.length){if(args.length!==2||args[0]!=='--port'||!/^\d+$/.test(args[1]))throw Error(help);port=Number(args[1]);if(port>65535)throw Error('Invalid port');}
 const files=new Set(['index.html','examples/case.json','src/engine.mjs','src/export.mjs','src/app.mjs','src/style.css']);
 const server=createServer(async(req,res)=>{
    const port=server.address().port;if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)) {res.writeHead(403).end();return}
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return}
    let name=req.url.split('?')[0].slice(1)||'index.html';if(name==='favicon.ico'){res.writeHead(204).end();return}
    if(!files.has(name)){res.writeHead(404).end();return}
    try{const data=await readFile(path.join(root,name));res.writeHead(200,{'Content-Type':mime[path.extname(name)],'Content-Length':data.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"});res.end(req.method==='HEAD'?undefined:data)}catch{res.writeHead(404).end()}
 });
 server.on('error',e=>{console.error('Could not start the local desk: '+e.message);process.exitCode=2});
 server.listen(port,'127.0.0.1',()=>console.log(`PCB Reorder Desk: http://127.0.0.1:${server.address().port}/`));
}
run().catch(e=>{console.error('pcb-reorder: '+e.message);process.exitCode=2});
