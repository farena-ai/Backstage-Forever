"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const GRACEFUL_CLOSE_MS=30000;

async function checkedPackagedRoot(temp,runRoot){
 const canonicalTemp=await fs.realpath(temp),resolved=await fs.realpath(runRoot);
 assert.equal(resolved,path.resolve(runRoot),'Disposable packaged root was substituted or resolved elsewhere');
 assert.equal(path.dirname(resolved),canonicalTemp,'Disposable packaged root must be directly contained in TEMP');
 assert.ok(/^backstage-packaged-[A-Za-z0-9]+$/.test(path.basename(resolved)),'Unowned disposable packaged basename');
 return resolved;
}

function observeClose(child,{allowExit=false}={}){
 assert.ok(child&&typeof child.once==='function','Packaged shutdown requires its exact launched child process');
 let onClose,onError;
 const closed=Number.isInteger(child.exitCode)||typeof child.signalCode==='string'?Promise.resolve():new Promise((resolve,reject)=>{
  onClose=resolve;onError=reject;child.once('close',onClose);child.once('error',onError);
  if(allowExit)child.once('exit',onClose);
 });
 return {closed,detach(){
  if(onClose){
   child.removeListener('close',onClose);
   if(allowExit)child.removeListener('exit',onClose);
  }
  if(onError)child.removeListener('error',onError);
 }};
}

async function within(operation,timeoutMs,message){
 let timer;
 try{
  await Promise.race([
   operation,
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(`${message} timed out after ${timeoutMs} ms`)),timeoutMs);}),
  ]);
 }finally{
  clearTimeout(timer);
 }
}

async function closePackagedApp(app,{timeoutMs=GRACEFUL_CLOSE_MS}={}){
 if(!app)return;
 // Observe the launched process before requesting protocol shutdown.
 const {closed,detach}=observeClose(app.process());
 try{
  await within(Promise.all([Promise.resolve().then(()=>app.close()),closed]),timeoutMs,'Packaged application process close');
 }finally{
  detach();
 }
}

async function recoverFixtureExit(app,runRoot,timeoutMs){
 const child=app.process();
 if(Number.isInteger(child?.exitCode)||typeof child?.signalCode==='string')return;
 if(typeof app.evaluate!=='function')throw Error('Cannot verify a running fixture for recovery');
 // The exited launcher can leave its stdio open in a descendant. File-lock retries
 // still prevent removing fixture files while Windows has them open.
 const {closed,detach}=observeClose(child,{allowExit:true});
 try{
  const verifiedExit=Promise.resolve().then(()=>app.evaluate(({app:electronApp},expected)=>{
   const normalize=value=>expected.windows?value.replace(/\\/g,'/').toLowerCase():value;
   if(normalize(electronApp.getPath('exe'))!==normalize(expected.exe)||
      normalize(electronApp.getPath('userData'))!==normalize(expected.profile))return false;
   setImmediate(()=>electronApp.exit(1));
   return true;
  },{exe:path.join(runRoot,'app','Backstage Forever.exe'),profile:path.join(runRoot,'profile'),windows:process.platform==='win32'})).then(
   matches=>{if(!matches)throw Error('Running executable or profile is outside the disposable fixture');return closed;},
   // The evaluate response may be lost as Electron exits. Native close is still required.
   ()=>closed,
  );
  await within(Promise.race([verifiedExit,closed]),timeoutMs,'Disposable packaged application recovery');
 }finally{
  detach();
 }
}

async function removeFixture(temp,runRoot,lockTimeoutMs){
 // Windows sharing/executable locks can outlive process close briefly. Keep a
 // single outer retry budget; recursive native retries can multiply by depth.
 const deadline=Date.now()+lockTimeoutMs;
 for(let attempt=0;;attempt++){
  const resolved=await checkedPackagedRoot(temp,runRoot);
  try{await fs.rm(resolved,{recursive:true,force:true,maxRetries:0});return;}
  catch(error){
   const remaining=deadline-Date.now();
   if(!['EBUSY','EPERM'].includes(error.code)||remaining<=0)throw error;
   await delay(Math.min(100*(attempt+1),500,remaining));
  }
 }
}

async function cleanupPackagedRun({app,temp,runRoot,timeoutMs=GRACEFUL_CLOSE_MS,recoveryTimeoutMs=20000,lockTimeoutMs=15000}){
 const resolved=await checkedPackagedRoot(temp,runRoot);
 let shutdownError;
 try{
  await closePackagedApp(app,{timeoutMs});
 }catch(error){
  shutdownError=error;
 }
 try{
  if(shutdownError)await recoverFixtureExit(app,await checkedPackagedRoot(temp,resolved),recoveryTimeoutMs);
  await removeFixture(temp,resolved,lockTimeoutMs);
 }catch(error){
  if(shutdownError)throw new AggregateError([shutdownError,error],`Packaged shutdown failed and fixture cleanup could not safely continue: ${shutdownError.message}`);
  throw error;
 }
 if(shutdownError)throw shutdownError;
}
module.exports={checkedPackagedRoot,closePackagedApp,cleanupPackagedRun};
