/**
 * "Protected access" end to end under the pinned Electron: the app's real preload and the real Electron half,
 * on a page that declares its regions. Only a real Chromium says what a capture shows, where an injected click
 * lands and which listener runs first.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { smokeArgs, smokeElectron, smokeEnv } from './electron-binary.fixture.js';
import { writeEngine } from './native-browser-smoke.fixture.js';

/** Eight bands of 50 px over the whole width, each of its own colour, in the page's own pixels at 100 %. */
const PAGE = `<!doctype html><html data-computer-guard="1" data-timon-machine="local"><meta charset="utf-8"><style>
html,body{margin:0;background:#fff}.b{height:50px;width:100%;display:block;border:0;padding:0;margin:0;box-sizing:border-box}</style>
<body><div id="wrap">
<button class="b" id="act" data-computer-access="act" style="background:rgb(0,160,0)"></button>
<button class="b" id="see" data-computer-access="see" style="background:rgb(0,0,200)"></button>
<button class="b" id="none" data-computer-access="none" style="background:rgb(200,0,0)"></button>
<div data-computer-access="act"><div data-computer-access="none"><button class="b" id="nested" data-computer-access="act" style="background:rgb(200,0,0)"></button></div></div>
<button class="b" id="undeclared" style="background:rgb(200,0,0)"></button>
<div data-computer-access="act"><input class="b" id="field" style="background:rgb(0,160,0)"></div>
<div data-computer-access="act"><input type="password" class="b" id="secret" value="hunter2" style="background:rgb(200,0,0)"></div>
<div data-computer-access="act"><div id="host" class="b"></div></div>
</div><script>
window.hits=[];
// The page's own first listener, on the window like a shortcut: it must not see what the guard refuses.
for(const type of ['pointerdown','mousedown','click','keydown'])window.addEventListener(type,(e)=>hits.push(type+':'+(e.composedPath()[0].id||e.composedPath()[0].tagName)),true);
const root=host.attachShadow({mode:'open'});root.innerHTML='<button id="shadow" style="width:100%;height:50px;border:0;background:rgb(0,160,0)"></button>';
</script></body></html>`;

test('protected access smoke: capture, click, keyboard and a card that appears in between', {
  skip: process.env.TIMON_ELECTRON_SMOKE !== '1', timeout: 60_000,
}, async () => {
  const home = await mkdtemp(join(tmpdir(), 'timon-surface-smoke-'));
  try {
    await writeEngine(home, { entries: ['computer-use-timon-electron'], preloads: ['preload'] });
    await writeFile(join(home, 'smoke.mjs'), `
import {app,BrowserWindow,WebContentsView,nativeImage} from 'electron';
import {createServer} from 'node:http';import fs from 'node:fs';
import {timonPage} from './computer-use-timon-electron.js';
import {captureTimon,actInTimon} from './computer-use-timon-surface.js';
const fail=(e)=>{fs.writeSync(2,(e&&e.stack||String(e))+'\\n');app.exit(1)};
process.on('uncaughtException',fail);process.on('unhandledRejection',fail);
app.on('window-all-closed',()=>{});app.setPath('userData',process.env.TIMON_HOME+'/shell');
const page=${JSON.stringify(PAGE)};
const server=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(req.url==='/bare'?page.replace(' data-computer-guard="1"',''):req.url==='/loose'?page.replace('<div id="wrap">','<div id="wrap">secret text'):page)});
// Not awaited at the top level: Electron is ready only once this module has been evaluated.
(async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
await app.whenReady();app.dock?.hide();
const out={};
for(const zoom of [1,1.25]){
  const window=new BrowserWindow({show:true,width:900,height:700,useContentSize:true});
  const view=new WebContentsView({webPreferences:{preload:process.env.TIMON_HOME+'/preload.cjs',sandbox:true,contextIsolation:true,nodeIntegration:false}});
  window.contentView.addChildView(view);view.setBounds({x:0,y:0,width:900,height:700});
  const load=async(path)=>{await view.webContents.loadURL(origin+path);view.webContents.setZoomFactor(zoom);await new Promise(r=>setTimeout(r,300))};
  await load('/');
  const js=(code)=>view.webContents.executeJavaScript(code);
  const timon=()=>timonPage({window,view,origin,otherMachine:false});
  const y=(band)=>((band+0.5)*50*zoom)/700;
  const tried=async(run)=>{try{await run();return 'ok'}catch(e){return e.code??String(e)}};
  const seen={};
  const shot=await captureTimon(timon(),900);
  const image=nativeImage.createFromBuffer(shot.data);const size=image.getSize();
  seen.bands=[];
  for(let band=0;band<8;band++){const p=image.crop({x:Math.round(size.width*0.5),y:Math.round(size.height*y(band)),width:1,height:1}).toBitmap();seen.bands.push([p[2],p[1],p[0]].map(v=>v>220?2:v>110?1:0).join(''))}
  await new Promise(r=>setTimeout(r,200));
  seen.uncovered=await js('getComputedStyle(document.getElementById("none")).opacity');
  const click=(band)=>tried(()=>actInTimon(timon(),{kind:'click',x:0.5,y:y(band),button:'left',count:1}));
  seen.clicks=[];
  for(let band=0;band<8;band++){await js('hits.length=0;0');const answer=await click(band);await new Promise(r=>setTimeout(r,150));seen.clicks.push([answer,await js('hits.filter(h=>h.startsWith("click")).join()')])}
  await click(5);await new Promise(r=>setTimeout(r,150));
  seen.type=await tried(()=>actInTimon(timon(),{kind:'type',text:'hello'}));
  seen.key=await tried(()=>actInTimon(timon(),{kind:'key',keys:'a'}));
  await new Promise(r=>setTimeout(r,200));
  seen.value=await js('field.value');
  await js('secret.focus();0');
  seen.secret=await tried(()=>actInTimon(timon(),{kind:'type',text:'x'}));
  // A card lands on the button between the check and the click: armed, then covered, then clicked.
  await js('hits.length=0;0');
  const raced=timon();const guard=raced.guard;
  raced.guard=async(request)=>{const answer=await guard(request);if(request.op==='arm')await js('const c=document.createElement("button");c.id="card";c.dataset.computerAccess="none";c.style.cssText="position:fixed;inset:0;width:100%;height:100%";document.body.append(c);0');return answer};
  seen.raced=[await tried(()=>actInTimon(raced,{kind:'click',x:0.5,y:y(0),button:'left',count:1})),await js('hits.join()')];
  await js('card.remove();0');
  // Let go: the person's own click on a reserved region goes through.
  await js('hits.length=0;0');
  const person={x:450,y:Math.round(700*y(2)),button:'left',clickCount:1};
  view.webContents.sendInputEvent({type:'mouseDown',...person});view.webContents.sendInputEvent({type:'mouseUp',...person});
  await new Promise(r=>setTimeout(r,200));
  seen.person=await js('hits.filter(h=>h.startsWith("click")).join()');
  const over=new WebContentsView();window.contentView.addChildView(over);over.setBounds({x:0,y:0,width:900,height:100});
  seen.over=await click(0);
  window.contentView.removeChildView(over);
  await load('/bare');seen.bare=[await tried(()=>captureTimon(timon(),900)),await click(0)];
  await load('/loose');seen.loose=await tried(()=>captureTimon(timon(),900));
  seen.other=await tried(()=>captureTimon(timonPage({window,view,origin,otherMachine:true}),900));
  out[zoom]=seen;window.destroy();
}
console.log('SURFACE_SMOKE '+JSON.stringify(out));app.exit(0);
})().catch(fail);
`);
    const result = await promisify(execFile)(smokeElectron(), smokeArgs(join(home, 'smoke.mjs')), {
      env: smokeEnv({ ...process.env, ELECTRON_RUN_AS_NODE: '', TIMON_HOME: home }), timeout: 30_000, maxBuffer: 2 * 1024 * 1024,
    }).catch((error) => { throw new Error(`surface smoke failed (${error.code ?? error.signal}): ${error.stdout}\n${error.stderr}`); });
    const line = /SURFACE_SMOKE (.*)/.exec(result.stdout)?.[1];
    assert.ok(line, result.stdout);
    const refused = 'computer_timon_protected';
    const white = '222';
    for (const [zoom, seen] of Object.entries(JSON.parse(line) as Record<string, unknown>)) {
      assert.deepEqual(seen, {
        // Green, blue, then white wherever something is reserved, undeclared or a password.
        bands: ['010', '001', white, white, white, '010', white, '010'],
        uncovered: '1',
        clicks: [['ok', 'click:act'], [refused, ''], [refused, ''], [refused, ''], [refused, ''], ['ok', 'click:field'], [refused, ''], ['ok', 'click:shadow']],
        type: 'ok', key: 'ok', value: 'helloa', secret: refused,
        raced: [refused, ''],
        person: 'click:none',
        over: refused, bare: [refused, refused], loose: refused, other: refused,
      }, `zoom ${zoom}`);
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
