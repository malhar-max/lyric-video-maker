/* V2.1 — browser-first storyboard preview; backend is optional for drafting. */
let board=null, approved=false;
const $=id=>document.getElementById(id);
const status=(msg,kind="")=>{const el=$("status");el.textContent=msg;el.dataset.kind=kind;};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function parseLyrics(raw){
  const lines=[];
  for(const rawLine of raw.split(/\r?\n/)){
    const m=rawLine.trim().match(/^\[(\d{1,2}):([0-5]\d)(?:\.(\d{1,3}))?\]\s*(.+)$/);
    if(!m) continue;
    const [,mm,ss,ms="0",text]=m;
    lines.push({time:Number(mm)*60+Number(ss)+Number(ms.padEnd(3,"0"))/1000,text:text.trim()});
  }
  return lines.sort((a,b)=>a.time-b.time);
}
function buildDraft(title,description,lyrics){
  return {title,description,scenes:lyrics.map((line,i)=>{
    const next=lyrics[i+1]?.time ?? line.time+5;
    const duration=Math.max(2,Math.min(12,next-line.time));
    const mood=/(love|heart|miss|alone|goodbye|tears)/i.test(line.text)?"intimate, emotional and character-led":
      /(night|dark|shadow|fear|lost)/i.test(line.text)?"moody, atmospheric and mysterious":
      /(sun|light|rise|hope|dream|free)/i.test(line.text)?"hopeful, expansive and luminous":
      "cinematic, story-driven and expressive";
    return {id:`scene-${i+1}`,number:i+1,start:line.time,duration,lyric:line.text,
      visual:`${mood} visual interpretation of “${line.text}”. Keep the same lead character, wardrobe and visual palette across adjacent scenes.`,
      prompt:`Create an original cinematic music-video shot. Song meaning: ${description}. Lyric: ${line.text}. Direction: ${mood}. Show a clear subject, expressive natural movement, layered environment, intentional camera movement, motivated lighting and a coherent film look. Maintain character and world continuity. No captions, text, logos or watermarks.`};
  })};
}
function renderBoard(){
  $("storyboard").innerHTML=board.scenes.map(s=>`
    <article class="scene">
      <div class="scene-top"><strong>SCENE ${s.number}</strong><span>${s.start.toFixed(2)}s · ${s.duration.toFixed(1)}s</span></div>
      <p class="lyric">“${esc(s.lyric)}”</p><p>${esc(s.visual)}</p>
      <details><summary>View cinematic generation prompt</summary><p class="prompt">${esc(s.prompt)}</p></details>
    </article>`).join("");
  $("approve").disabled=false;
  $("approve").textContent="Approve storyboard";
}
$("draft").addEventListener("click",()=>{
  const title=$("title").value.trim()||"Untitled song";
  const description=$("description").value.trim();
  const lyrics=parseLyrics($("lyrics").value);
  if(!description){status("Add a short description of the song before generating scenes.","error");$("description").focus();return;}
  if(!lyrics.length){status("No valid timestamped lyrics found. Example: [00:05.200] Your lyric line","error");$("lyrics").focus();return;}
  board=buildDraft(title,description,lyrics);approved=false;
  renderBoard();
  $("clips").innerHTML='<div class="muted">Approve the storyboard to continue. Scene footage upload requires the cloud backend.</div>';
  $("approve").disabled=false;
  $("vertical").disabled=true;$("landscape").disabled=true;
  status(`Storyboard created: ${board.scenes.length} scenes. Review them, then approve.`,"success");
  $("storyboard").scrollIntoView({behavior:"smooth",block:"start"});
});
$("approve").addEventListener("click",()=>{
  if(!board)return;
  approved=true;
  $("approve").textContent="Storyboard approved ✓";
  $("clips").innerHTML=board.scenes.map(s=>`
    <article class="scene"><div class="scene-top"><strong>${s.id}</strong><span>${s.duration.toFixed(1)} sec</span></div>
    <p>${esc(s.visual)}</p><label>Upload scene video<input type="file" accept="video/mp4,video/quicktime,video/webm,video/x-matroska" data-id="${s.id}"></label>
    <small id="up-${s.id}">No clip uploaded</small></article>`).join("");
  document.querySelectorAll("[data-id]").forEach(el=>el.addEventListener("change",async()=>{
    if(!el.files?.[0])return;
    const fd=new FormData();fd.append("file",el.files[0]);
    try{
      const r=await fetch(`/api/scenes/${encodeURIComponent(el.dataset.id)}/clip`,{method:"POST",body:fd});
      if(!r.ok)throw new Error([404,405].includes(r.status)?"Cloud backend is not connected. Deploy the Python backend to enable uploads.":`Upload failed (${r.status}).`);
      $(`up-${el.dataset.id}`).textContent="Clip uploaded ✓";checkReady();
    }catch(e){status(e.message,"error");}
  }));
  status("Storyboard approved. Upload a clip for every scene to enable MP4 export.","success");
});
function checkReady(){
  const all=board?.scenes.every(s=>$(`up-${s.id}`)?.textContent.includes("uploaded"));
  const enabled=Boolean(approved&&all&&$("audio").files.length);
  $("vertical").disabled=!enabled;$("landscape").disabled=!enabled;
}
$("audio").addEventListener("change",checkReady);
async function render(fmt){
  if(!board||!approved)return;
  try{
    status(`Rendering ${fmt} MP4… keep this page open.`);
    const fd=new FormData();fd.append("audio",$("audio").files[0]);fd.append("storyboard",JSON.stringify(board));
    const r=await fetch(`/api/render/${fmt}`,{method:"POST",body:fd});
    if(!r.ok){let msg=[404,405].includes(r.status)?"Cloud backend is not connected. Run the Python server to export.":`Render failed (${r.status}).`;try{msg=(await r.json()).detail||msg}catch{}throw Error(msg);}
    const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=`music-video-${fmt}.mp4`;a.textContent=`Download ${fmt} MP4`;
    $("downloads").append(a);status(`${fmt} MP4 is ready.`,"success");
  }catch(e){status(e.message,"error");}
}
$("vertical").addEventListener("click",()=>render("vertical"));
$("landscape").addEventListener("click",()=>render("landscape"));
