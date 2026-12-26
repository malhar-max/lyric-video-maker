import os,re,json,uuid,shutil,subprocess
from pathlib import Path
from fastapi import FastAPI,UploadFile,File,Form,HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

BASE=Path(__file__).resolve().parent.parent
FRONT=BASE
WORK=Path(os.getenv("WORK_DIR","/tmp/music-video-studio")); WORK.mkdir(parents=True,exist_ok=True)
app=FastAPI(title="AI Music Video Studio V2")

class Story(BaseModel):
    title:str="Untitled song"
    description:str
    lyrics:str
class Prompt(BaseModel):
    prompt:str

def parse(raw):
    out=[]
    for line in raw.splitlines():
        m=re.match(r"^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.+)$",line.strip())
        if m:
            mm,ss,ms,txt=m.groups()
            out.append({"time":int(mm)*60+int(ss)+int((ms or "0").ljust(3,"0"))/1000,"text":txt.strip()})
    return sorted(out,key=lambda x:x["time"])

@app.get("/")
def home(): return FileResponse(FRONT/"index.html")
@app.get("/app.js")
def app_js(): return FileResponse(FRONT/"app.js")
@app.get("/ai.js")
def ai_js(): return FileResponse(FRONT/"ai.js")
@app.get("/styles.css")
def styles(): return FileResponse(FRONT/"styles.css")

@app.get("/api/health")
def health(): return {"ok":True,"ffmpeg":bool(shutil.which("ffmpeg")),"ai_video_configured":bool(os.getenv("HF_TOKEN"))}

@app.post("/api/storyboard")
def storyboard(req:Story):
    if not req.description.strip(): raise HTTPException(400,"Describe the song first.")
    lyrics=parse(req.lyrics)
    if not lyrics: raise HTTPException(400,"No timestamped lyrics found. Use [00:05.200] lyric format.")
    scenes=[]
    for i,line in enumerate(lyrics):
        end=lyrics[i+1]["time"] if i+1<len(lyrics) else line["time"]+5
        scenes.append({"id":f"scene-{i+1}","number":i+1,"start":line["time"],"duration":max(2,min(12,end-line["time"])),"lyric":line["text"],"visual":f"Scene {i+1}: cinematic interpretation of “{line['text']}” in the story: {req.description}","prompt":f"Original cinematic music video shot. Song story: {req.description}. Visualize: {line['text']}. Expressive characters, natural movement, atmospheric lighting, intentional camera movement, coherent film composition. No text or logos."})
    return {"title":req.title,"description":req.description,"scenes":scenes}

@app.post("/api/ai/scene")
def ai_scene(req:Prompt):
    token=os.getenv("HF_TOKEN")
    if not token: raise HTTPException(503,"AI video generation is not active: the strict ₹0 setup has no guaranteed hosted GPU quota. Upload scene clips to continue.")
    try:
        from huggingface_hub import InferenceClient
        client=InferenceClient(provider="auto",api_key=token,timeout=600)
        video=client.text_to_video(req.prompt,model=os.getenv("HF_MODEL","Wan-AI/Wan2.2-TI2V-5B"))
        name=f"ai-{uuid.uuid4().hex}.mp4"; (WORK/name).write_bytes(video)
        return {"clip_url":f"/api/download/{name}"}
    except Exception as e: raise HTTPException(502,f"Video provider failed: {str(e)[:300]}")

@app.get("/api/download/{name}")
def download(name:str):
    p=(WORK/Path(name).name).resolve()
    if not p.exists() or p.parent!=WORK.resolve(): raise HTTPException(404,"Not found")
    return FileResponse(p,media_type="video/mp4",filename=p.name)

@app.post("/api/scenes/{sid}/clip")
async def clip(sid:str,file:UploadFile=File(...)):
    if not re.fullmatch(r"scene-\d+",sid): raise HTTPException(400,"Invalid scene ID")
    if not (file.filename or "").lower().endswith((".mp4",".mov",".webm",".mkv")): raise HTTPException(400,"Upload a video file.")
    with (WORK/f"{sid}.mp4").open("wb") as f: shutil.copyfileobj(file.file,f)
    return {"ok":True}

def run(cmd):
    p=subprocess.run(cmd,capture_output=True,text=True,timeout=1800)
    if p.returncode: raise HTTPException(500,"FFmpeg error: "+p.stderr[-900:])

@app.post("/api/render/{fmt}")
async def render(fmt:str,audio:UploadFile=File(...),storyboard:str=Form(...)):
    if fmt not in ("vertical","landscape"): raise HTTPException(400,"Use vertical or landscape.")
    if not shutil.which("ffmpeg"): raise HTTPException(503,"FFmpeg is not installed on this server.")
    try: data=json.loads(storyboard); scenes=data["scenes"]
    except Exception: raise HTTPException(400,"Invalid storyboard.")
    job=WORK/uuid.uuid4().hex; job.mkdir()
    aud=job/("audio"+(Path(audio.filename or "song.mp3").suffix or ".mp3"))
    with aud.open("wb") as f: shutil.copyfileobj(audio.file,f)
    w,h=(1080,1920) if fmt=="vertical" else (1920,1080)
    parts=[]
    for i,s in enumerate(scenes):
        src=WORK/f"{s['id']}.mp4"
        if not src.exists(): raise HTTPException(400,f"Upload a clip for {s['id']} first.")
        cap=job/f"lyric{i:03}.txt"; cap.write_text(str(s.get("lyric","")),encoding="utf-8")
        vf=f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps=30,format=yuv420p,drawtext=textfile='{cap.as_posix()}':expansion=none:fontcolor=white:fontsize={w//24}:borderw=3:bordercolor=black:x=(w-text_w)/2:y=h*0.78"
        part=job/f"part{i:03}.mp4"; dur=max(2,min(30,float(s.get("duration",5))))
        run(["ffmpeg","-y","-stream_loop","-1","-i",str(src),"-t",str(dur),"-vf",vf,"-an","-c:v","libx264","-preset","veryfast","-pix_fmt","yuv420p",str(part)])
        parts.append(part)
    listing=job/"list.txt"; listing.write_text("".join(f"file '{p.as_posix()}'\\n" for p in parts))
    silent=job/"silent.mp4"; run(["ffmpeg","-y","-f","concat","-safe","0","-i",str(listing),"-c","copy",str(silent)])
    final=job/f"music-video-{fmt}.mp4"
    run(["ffmpeg","-y","-i",str(silent),"-i",str(aud),"-map","0:v:0","-map","1:a:0","-shortest","-c:v","copy","-c:a","aac","-b:a","192k","-movflags","+faststart",str(final)])
    return FileResponse(final,media_type="video/mp4",filename=final.name)
