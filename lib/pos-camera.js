// Phone camera barcode scanner for the Sell tab. It loads only when staff tap the camera
// button. Where the browser has its own BarcodeDetector (Android Chrome) that is used;
// iPhone Safari has none, so the bundled ZXing reader (vendor/, about 420 KB, cached by the
// browser after the first use) reads the frames instead. Nothing here talks to Supabase.

export const ZXING_FORMATS=['EAN13','EAN8','UPCA','UPCE','Code128','Code39','ITF','QRCode'];
const NATIVE_FORMATS=['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code'];
export const REPEAT_MS=1500;
// Only offered where the browser allows the camera (HTTPS pages with a camera API).
export const cameraAvailable=()=>Boolean(globalThis.navigator?.mediaDevices?.getUserMedia);
const FRAME_GAP_MS=120;

// Scan gate, like a supermarket till:
// - after any item is read, nothing is read for PAUSE_MS, so staff can move to the next item;
// - an item already added stays blocked while it is still in view, and counts again only
//   after it has been out of view for REPEAT_MS (to scan a second bottle of the same drink).
// Codes are compared in one form (UPC-A = EAN-13 with a leading 0), and each added item is
// remembered separately, so a misread in between cannot unlock a repeat.
export const PAUSE_MS=1500;
const sameItem=code=>/^0[0-9]{12}$/.test(code)?code.slice(1):code;
export function createScanGate({pauseMs=PAUSE_MS,repeatMs=REPEAT_MS,now=()=>Date.now()}={}){
 const added=new Map();let until=-Infinity;
 return code=>{
  const t=now(),key=sameItem(String(code));
  for(const [k,at] of added)if(t-at>=repeatMs)added.delete(k);
  if(added.has(key)){added.set(key,t);return false;}
  if(t<until)return false;
  added.set(key,t);until=t+pauseMs;
  return true;
 };
}

export function cameraErrorMessage(error){
 const name=error?.name||'';
 if(name==='NotAllowedError'||name==='SecurityError')return 'Camera access is blocked. Allow the camera for this site (on iPhone: Settings › Safari › Camera), then try again.';
 if(name==='NotFoundError'||name==='OverconstrainedError')return 'No camera was found on this device.';
 if(name==='NotReadableError')return 'The camera is busy in another app. Close it and try again.';
 return error?.message||'The camera could not start.';
}

// Middle band of the frame (where the aim box is), scaled down so each read stays quick.
export function cropBox(width,height,maxWidth=720){
 const w=Math.round(width*0.86),h=Math.round(height*0.5);
 const scale=Math.min(1,maxWidth/w);
 return {sx:Math.round((width-w)/2),sy:Math.round((height-h)/2),sw:w,sh:h,dw:Math.round(w*scale),dh:Math.round(h*scale)};
}

function loadScript(doc,src){
 return new Promise((resolve,reject)=>{
  const s=doc.createElement('script');
  s.src=src;s.async=true;
  s.onload=resolve;
  s.onerror=()=>{s.remove();reject(Error('The barcode reader could not load. Check the internet connection and try again.'));};
  doc.head.append(s);
 });
}

async function nativeReader(){
 const Detector=globalThis.BarcodeDetector;
 if(typeof Detector!=='function')return null;
 try{
  const supported=await Detector.getSupportedFormats();
  const formats=NATIVE_FORMATS.filter(f=>supported.includes(f));
  if(!formats.includes('ean_13'))return null;
  const detector=new Detector({formats});
  return async canvas=>(await detector.detect(canvas))[0]?.rawValue||'';
 }catch{return null;}
}

let zxingPromise=null;
function zxingReader(doc){
 zxingPromise||=(async()=>{
  if(!globalThis.ZXingWASM)await loadScript(doc,new URL('../vendor/zxing-reader-3.1.9.js',import.meta.url).href);
  const zx=globalThis.ZXingWASM;
  const wasm=new URL('../vendor/zxing_reader-3.1.9.wasm',import.meta.url).href;
  await zx.prepareZXingModule({overrides:{locateFile:(path,prefix)=>path.endsWith('.wasm')?wasm:prefix+path},fireImmediately:true});
  const options={formats:ZXING_FORMATS,tryHarder:true,maxNumberOfSymbols:1};
  return async canvas=>{
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   const found=await zx.readBarcodes(ctx.getImageData(0,0,canvas.width,canvas.height),options);
   return found.find(r=>r.isValid&&r.text)?.text||'';
  };
 })().catch(error=>{zxingPromise=null;throw error;});
 return zxingPromise;
}

function beeper(){
 try{
  const Ctx=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Ctx)return ()=>{};
  const audio=new Ctx();
  return ()=>{
   try{
    const osc=audio.createOscillator(),gain=audio.createGain();
    osc.frequency.value=1800;gain.gain.value=0.08;
    osc.connect(gain).connect(audio.destination);
    osc.start();osc.stop(audio.currentTime+0.07);
   }catch{}
  };
 }catch{return ()=>{};}
}

// onCode(text) adds the item and returns {ok,text} to show under the picture.
// once: close after the first code that was accepted (used to attach a barcode to a product).
export function openCameraScanner({onCode,once=false,hint='Point the camera at a barcode.',doc=globalThis.document,nav=globalThis.navigator}){
 const overlay=doc.createElement('div');
 overlay.className='pos-camera';
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Camera scanner');
 overlay.innerHTML='<div class="pos-camera-view"><video class="pos-camera-video" playsinline muted autoplay></video><div class="pos-camera-aim" aria-hidden="true"></div></div>'+
  '<p class="pos-camera-status" role="status" aria-live="polite">Starting the camera…</p>'+
  '<button type="button" class="btn btn-primary pos-camera-done">Done</button>';
 doc.body.append(overlay);
 const video=overlay.querySelector('video'),status=overlay.querySelector('.pos-camera-status');
 const say=(text,kind='')=>{status.textContent=text;status.dataset.kind=kind;};
 const beep=beeper(),fresh=createScanGate();
 const canvas=doc.createElement('canvas');
 let stream=null,closed=false,timer=0,flash=0,ready=0;
 const close=()=>{
  if(closed)return;closed=true;
  clearTimeout(timer);clearTimeout(flash);clearTimeout(ready);
  stream?.getTracks().forEach(t=>t.stop());
  doc.removeEventListener('keydown',onKey,true);
  doc.removeEventListener('visibilitychange',onHide);
  overlay.remove();
 };
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
 const onHide=()=>{if(doc.visibilityState==='hidden')close();};
 overlay.querySelector('.pos-camera-done').addEventListener('click',close);
 doc.addEventListener('keydown',onKey,true);
 doc.addEventListener('visibilitychange',onHide);
 overlay.querySelector('.pos-camera-done').focus({preventScroll:true});

 (async()=>{
  try{
   if(!nav?.mediaDevices?.getUserMedia)throw Error('This browser cannot use the camera. Use the scanner or type the product name.');
   stream=await nav.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
   if(closed){stream.getTracks().forEach(t=>t.stop());return;}
   video.srcObject=stream;
   await video.play().catch(()=>{});
   const read=(await nativeReader())||(say('Loading the barcode reader…'),await zxingReader(doc));
   if(closed)return;
   say(hint);
   const tick=async()=>{
    if(closed)return;
    try{
     if(video.readyState>=2&&video.videoWidth){
      const b=cropBox(video.videoWidth,video.videoHeight);
      canvas.width=b.dw;canvas.height=b.dh;
      canvas.getContext('2d',{willReadFrequently:true}).drawImage(video,b.sx,b.sy,b.sw,b.sh,0,0,b.dw,b.dh);
      const code=(await read(canvas)).trim();
      if(code&&!closed&&fresh(code)){
       const result=onCode(code)||{ok:false,text:code};
       if(result.ok)beep();
       say(result.text,result.ok?'ok':'error');
       overlay.classList.add(result.ok?'pos-camera-hit':'pos-camera-miss');
       clearTimeout(flash);flash=setTimeout(()=>overlay.classList.remove('pos-camera-hit','pos-camera-miss'),350);
       if(once&&result.ok){setTimeout(close,500);return;}
       clearTimeout(ready);ready=setTimeout(()=>{if(!closed)status.textContent+=' · Ready for the next item';},PAUSE_MS);
      }
     }
    }catch(error){if(!closed)say(error?.message||'Could not read that barcode.','error');}
    if(!closed)timer=setTimeout(tick,FRAME_GAP_MS);
   };
   tick();
  }catch(error){if(!closed)say(cameraErrorMessage(error),'error');stream?.getTracks().forEach(t=>t.stop());}
 })();
 return {close,element:overlay};
}
