/**
 * What the shell knows when Electron asks about a close: only a real Chromium
 * orders the page's `beforeunload` listeners, the preload's synchronous message
 * and `will-prevent-unload`. The app's guard, the shipping preload and the
 * shell's listener are loaded as they are.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ts from 'typescript';
import { smokeArgs, smokeElectron, smokeEnv } from './electron-binary.fixture.js';

const transpile = async (path: string, module: ts.ModuleKind): Promise<string> => ts.transpileModule(
  await readFile(new URL(path, import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module } },
).outputText;

test('a close held by a call alone reaches the shell as a call, one with unsaved changes does not, in Chromium', {
  skip: process.env.TIMON_ELECTRON_SMOKE !== '1', timeout: 60_000,
}, async () => {
  const home = await mkdtemp(join(tmpdir(), 'timon-unload-smoke-'));
  try {
    const guard = await transpile('../../app/src/lib/voice/unload-guard.ts', ts.ModuleKind.ESNext);
    await writeFile(join(home, 'package.json'), '{"type":"module"}');
    await writeFile(join(home, 'preload.cjs'), await transpile('./preload.cts', ts.ModuleKind.CommonJS));
    await writeFile(join(home, 'unload-prompt.js'), await transpile('./unload-prompt.ts', ts.ModuleKind.ESNext));
    // The words are tested on their own: here only the choice between the two questions matters.
    await writeFile(join(home, 'shell-i18n.js'), 'export const shellText=()=>(key)=>key;');
    await writeFile(join(home, 'smoke.js'), `
import {app,BrowserWindow,WebContentsView} from 'electron';import fs from 'node:fs';
import {watchUnloadCall,unloadPrompt} from './unload-prompt.js';
const fail=(e)=>{fs.writeSync(2,(e&&e.stack||String(e))+'\\n');app.exit(1)};
process.on('uncaughtException',fail);process.on('unhandledRejection',fail);
app.on('window-all-closed',()=>{});app.setPath('userData',process.env.TIMON_HOME+'/shell');
const wait=(ms)=>new Promise(res=>setTimeout(res,ms));
(async()=>{
await app.whenReady();app.dock?.hide();
// A page in a view of the window, as the shell builds its own.
const w=new BrowserWindow({show:false,width:800,height:600});
const view=new WebContentsView({webPreferences:{preload:process.env.TIMON_HOME+'/preload.cjs',sandbox:true,contextIsolation:true}});
w.contentView.addChildView(view);view.setBounds({x:0,y:0,width:800,height:600});
const contents=view.webContents;
const heldByCall=watchUnloadCall(contents);
const seen=[];
// Never let go: the same page is asked again at the next step.
contents.on('will-prevent-unload',()=>{seen.push(unloadPrompt('en','Timon',heldByCall()).message)});
await contents.loadURL('data:text/html,<p>call</p>');
const run=(code)=>contents.executeJavaScript(code);
await run(${JSON.stringify(guard.replace('export function', 'window.hold = function'))}+';0');
// A real click: Chromium ignores beforeunload on a page nobody touched.
contents.debugger.attach('1.3');
for(const type of ['mousePressed','mouseReleased'])await contents.debugger.sendCommand('Input.dispatchMouseEvent',{type,x:40,y:40,button:'left',clickCount:1});
const close=async()=>{const n=seen.length;contents.close({waitForBeforeUnload:true});for(let i=0;i<50&&seen.length===n;i++)await wait(100);if(seen.length===n)throw new Error('the close was not held after '+JSON.stringify(seen))};
const guardOn='addEventListener("beforeunload",window.unsaved);0',guardOff='removeEventListener("beforeunload",window.unsaved);0';
await run('window.unsaved=(e)=>e.preventDefault();window.end=window.hold(window);0');await close();
// Unsaved changes during the call, their guard added after it, then before it.
await run(guardOn);await close();
await run(guardOff);await close();
await run('window.end();'+guardOn);await run('window.end=window.hold(window);0');await close();
// And the changes alone, the call over.
await run('window.end();0');await close();
console.log('UNLOAD_SMOKE '+JSON.stringify(seen));app.exit(0);
})().catch(fail);
`);
    const result = await promisify(execFile)(smokeElectron(), smokeArgs(join(home, 'smoke.js')), {
      env: smokeEnv({ ...process.env, ELECTRON_RUN_AS_NODE: '', TIMON_HOME: home }), timeout: 55_000, maxBuffer: 2 * 1024 * 1024,
    }).catch((error) => { throw new Error(`unload smoke failed (${error.code ?? error.signal}): ${error.stdout}\n${error.stderr}`); });
    const line = /UNLOAD_SMOKE (.*)/.exec(result.stdout)?.[1];
    assert.ok(line, result.stdout);
    const call = 'unload.callMessage';
    const changes = 'unload.message';
    assert.deepEqual(JSON.parse(line), [call, changes, call, changes, changes]);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
