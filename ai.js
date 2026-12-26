/* AI scene images + animated lyric video, all in the browser */
(() => {
const box=document.createElement("div");
box.innerHTML=`<label>Art style<select id="style">
<option value="hand-drawn crayon digital illustration, grainy brush strokes, bold flat colors">Crayon hand-drawn</option>
<option value="detailed pixel art, deep blue night palette, glowing light">Pixel art</option>
<option value="cinematic anime illustration, soft dramatic light">Anime</option></select></label>
<label>Pollinations API key (if generation fails without it)<input id="pkey" type="password" placeholder="pk_..."></label>
<label>Video shape<select id="shape"><option value="1280x720">16:9</option><option value="720x1280">9:16</option><option value="1280x960">4:3</option></select></label>
<button id="gen">Generate AI footage</button> <button id="make">Make lyric video</button><div id="shots"></div><canvas id="cv" hidden style="width:100%;max-height:70vh;object-fit:contain"></canvas>`;
$("clips").after(box);
let shots={}, owner=null, busy=false;
const ready=()=>{ if(!board||!approved){status("Approve the storyboard first.","error");return false;} if(owner!==board){owner=board;shots={};$("shots").innerHTML="";} return !busy; };
const load=src=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin="anonymous";i.onload=()=>ok(i);i.onerror=no;i.src=src;});
function card(s){
  let d=$(`shot-${s.id}`);
  if(!d){d=document.createElement("article");d.id=`shot-${s.id}`;d.className="scene";
    d.innerHTML=`<strong>SCENE ${s.number}</strong><p>“${esc(s.lyric)}”</p><img alt="" style="max-width:100%"><button>Regenerate</button><label>Or use your own image<input type="file" accept="image/*"></label>`;
    d.querySelector("button").onclick=async()=>{if(!ready())return;busy=true;await draw(s);busy=false;};
    d.querySelector("input").onchange=async e=>{const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f);shots[s.id]=await load(u);d.querySelector("img").src=u;};
    $("shots").append(d);}
  return d;
}
async function draw(s){
  const d=card(s),[w,h]=$("shape").value.split("x"),key=$("pkey").value.trim();
  const p=encodeURIComponent(`${$("style").value}. Song story: ${board.description}. Scene showing: ${s.lyric}. No text, no logos, no watermark.`);
  const q=`width=${w}&height=${h}&model=flux&seed=${Math.floor(Math.random()*1e6)}`;
  const url=key?`https://gen.pollinations.ai/image/${p}?${q}&key=${encodeURIComponent(key)}`:`https://image.pollinations.ai/prompt/${p}?${q}`;
  status(`Generating scene ${s.number}…`);
  try{shots[s.id]=await load(url);d.querySelector("img").src=url;status(`Scene ${s.number} ready.`,"success");}
  catch{status(`Scene ${s.number} failed. Wait and retry, add a key, or upload an image.`,"error");}
}
$("gen").onclick=async()=>{if(!ready())return;busy=true;for(const s of board.scenes){card(s);if(!shots[s.id]){await draw(s);await new Promise(r=>setTimeout(r,5000));}}busy=false;
  const n=board.scenes.filter(s=>!shots[s.id]).length;status(n?`${n} scene(s) still need an image.`:"All scenes ready.",n?"error":"success");};
function frame(c,W,H,t){
  const list=board.scenes;let i=0;while(i+1<list.length&&t>=list[i+1].start)i++;
  const s=list[i],end=list[i+1]?.start??s.start+s.duration,k=Math.max(0,Math.min(1,(t-s.start)/(end-s.start))),img=shots[s.id];
  const z=Math.max(W/img.width,H/img.height)*(1.05+.12*(i%2?1-k:k));
  c.drawImage(img,(W-img.width*z)/2+Math.sin(t*2)*3,(H-img.height*z)/2,img.width*z,img.height*z);
  if(t<s.start)return;
  const words=s.lyric.toUpperCase().split(/\s+/),show=words.slice(0,Math.ceil(words.length*Math.min(1,k*1.6+.01)));
  const size=Math.round(W/16);c.font=`900 ${size}px cursive`;c.textAlign="center";c.lineJoin="round";c.lineWidth=size/6;c.strokeStyle="#111";c.fillStyle="#ffe93b";
  const rows=[""];for(const w of show){const last=rows[rows.length-1],next=last?`${last} ${w}`:w;if(last&&c.measureText(next).width>W*.9)rows.push(w);else rows[rows.length-1]=next;}
  rows.forEach((r,n)=>{const y=H*.85-(rows.length-1-n)*size*1.1;c.strokeText(r,W/2,y,W*.95);c.fillText(r,W/2,y,W*.95);});
}
$("make").onclick=async()=>{
  if(!ready())return;
  const file=$("audio").files[0];
  if(!file||board.scenes.some(s=>!shots[s.id])){status("Add the song and an image for every scene first.","error");return;}
  if(!window.MediaRecorder){status("This browser cannot record video. Try Chrome.","error");return;}
  busy=true;$("make").disabled=true;
  const cv=$("cv"),[W,H]=$("shape").value.split("x").map(Number);cv.width=W;cv.height=H;cv.hidden=false;
  const ac=new AudioContext(),au=new Audio(URL.createObjectURL(file)),out=ac.createMediaStreamDestination();
  ac.createMediaElementSource(au).connect(out);await ac.resume();
  const stream=new MediaStream([...cv.captureStream(30).getVideoTracks(),...out.stream.getAudioTracks()]);
  const type=["video/mp4","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
  const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6e6}),parts=[],c=cv.getContext("2d");
  rec.ondataavailable=e=>parts.push(e.data);
  rec.onstop=()=>{const a=document.createElement("a"),ext=type.split("/")[1];a.href=URL.createObjectURL(new Blob(parts,{type}));a.download=`lyric-video.${ext}`;a.textContent=`Download ${ext.toUpperCase()} video`;$("downloads").append(a);ac.close();busy=false;$("make").disabled=false;status("Video ready. Download it in section 04.","success");};
  const tick=()=>{if(au.ended){rec.stop();return;}frame(c,W,H,au.currentTime);requestAnimationFrame(tick);};
  frame(c,W,H,0);rec.start(1000);await au.play();status("Recording in real time. Keep this tab open and the screen on.");tick();
};
})();
