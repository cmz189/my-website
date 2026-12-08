# -*- coding: utf-8 -*-
"""H3 console server: proxy autodl.art + local save + TTS(Edge) with per-segment duration."""
import json, urllib.request, urllib.parse, urllib.error, asyncio, tempfile, os, re, time, threading, subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer
API="https://autodl.art/api/v1/comfyui/comfyui_workflow"
RESULT="https://autodl.art/api/v1/comfyui/comfyui_workflow/result"
ROOT=os.path.dirname(os.path.abspath(__file__))
OUTPUT=r"D:\DeepSeek\replicate\output"
BIN=r"C:\Users\91183\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0.1-full_build\bin"
FFMPEG=os.path.join(BIN,"ffmpeg.exe"); FFPROBE=os.path.join(BIN,"ffprobe.exe")
for _k in ("HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","http_proxy","https_proxy","all_proxy"):
    os.environ.pop(_k,None)

def proxy(url,method="POST",token=None,body=None):
    h={"Content-Type":"application/json"}
    if token: h["Authorization"]=token
    data=json.dumps(body).encode() if body is not None else None
    return urllib.request.urlopen(urllib.request.Request(url,data=data,headers=h,method=method),timeout=300).read()

def safe(n): return re.sub(r"[^0-9A-Za-z._-]","_",n) or "video.mp4"

def synth(text,voice,rate,out):
    import edge_tts
    last=None
    for a in range(8):
        try:
            asyncio.run(edge_tts.Communicate(text,voice,rate=rate).save(out)); return
        except Exception as e:
            last=e; time.sleep(1.5*(a+1))
    raise last

def dur(fp):
    r=subprocess.run([FFPROBE,"-v","quiet","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",fp],capture_output=True,text=True)
    try: return float(r.stdout.strip())
    except Exception: return 0.0

def fit(fp,target):
    d=dur(fp)
    if d<=0 or target<=0: return fp
    f=d/target
    if abs(f-1)<0.03: return fp
    f=max(0.5,min(2.0,f))
    out=fp+".fit.mp3"
    subprocess.run([FFMPEG,"-y","-i",fp,"-filter:a","atempo=%.4f"%f,"-b:a","96k",out],capture_output=True)
    return out if os.path.exists(out) and os.path.getsize(out)>0 else fp


TASKS_FILE = os.path.join(ROOT, "tasks.json")

def load_tasks():
    try:
        with open(TASKS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []

def save_tasks(items):
    items = items[-300:]
    try:
        with open(TASKS_FILE, "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, indent=1)
    except Exception:
        pass

class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def _json(self,o,c=200):
        d=json.dumps(o,ensure_ascii=False).encode()
        self.send_response(c); self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(d))); self.end_headers(); self.wfile.write(d)
    def _serve(self,path,ct):
        with open(path,"rb") as f: d=f.read()
        self.send_response(200); self.send_header("Content-Type",ct); self.send_header("Content-Length",str(len(d)))
        self.end_headers(); self.wfile.write(d)
    def do_GET(self):
        p=urllib.parse.urlparse(self.path).path
        if p=="/": self._serve(os.path.join(ROOT,"index.html"),"text/html; charset=utf-8"); return
        if p.startswith("/api/local/"):
            fp=os.path.join(OUTPUT,safe(p.split("/",3)[3]))
            if os.path.exists(fp):
                ext=os.path.splitext(fp)[1].lower()
                ct="audio/mpeg" if ext==".mp3" else ("audio/wav" if ext==".wav" else "video/mp4")
                self._serve(fp,ct); return
            self._json({"code":"ERR","msg":"not found"},404); return
        q=urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        if p=="/api/tasks":
            self._json({"code":"Success","tasks":list(reversed(load_tasks()))[:60]})
            return
        if p=="/api/result":
            try: self._json(json.loads(proxy(f"{RESULT}/{(q.get('task') or [''])[0]}",method="GET",token=(q.get('token') or [''])[0]).decode()))
            except Exception as e: self._json({"code":"ERR","msg":str(e)[:300]},500)
            return
        if p=="/api/download":
            try:
                d=urllib.request.urlopen(urllib.request.Request((q.get("url") or [""])[0],headers={"User-Agent":"Mozilla/5.0"}),timeout=300).read()
                self.send_response(200); self.send_header("Content-Type","video/mp4"); self.send_header("Content-Length",str(len(d)))
                self.end_headers(); self.wfile.write(d)
            except Exception as e: self._json({"code":"ERR","msg":str(e)[:200]},500)
            return
        self._json({"code":"404"},404)
    def do_POST(self):
        p=urllib.parse.urlparse(self.path).path
        n=int(self.headers.get("Content-Length",0))
        body=json.loads(self.rfile.read(n).decode("utf-8"))
        if p=="/api/cache":
            name=safe(body.get("name") or ("video_%d.mp4"%time.time()))
            if not name.lower().endswith((".mp4",".mp3",".wav")): name+=".mp4"
            try:
                d=urllib.request.urlopen(urllib.request.Request(body.get("url",""),headers={"User-Agent":"Mozilla/5.0"}),timeout=300).read()
                os.makedirs(OUTPUT,exist_ok=True); open(os.path.join(OUTPUT,name),"wb").write(d)
                self._json({"code":"Success","file":name})
            except Exception as e: self._json({"code":"ERR","msg":str(e)[:200]},500)
            return
        if p=="/api/tts":
            text=body.get("text",""); voice=body.get("voice","zh-CN-XiaoyiNeural")
            rate=body.get("rate","+10%"); gap=float(body.get("gap") or 0)
            try:
                segs=[]
                for line in re.split(r"[\r\n]+",text):
                    line=line.strip()
                    if not line: continue
                    target=None; pause=None
                    m=re.match(r"^\[([^\]]*)\]\s*(.+)$",line)
                    if m:
                        inside=m.group(1); line=m.group(2).strip()
                        parts=[x.strip() for x in inside.split(",")]
                        def num(x):
                            x=x.replace("s","").strip()
                            try: return float(x.lstrip("+"))
                            except Exception: return None
                        if len(parts)>=2:
                            target=num(parts[0]); pause=num(parts[1])
                        elif parts and parts[0].startswith("+"):
                            pause=num(parts[0])
                        else:
                            target=num(parts[0]) if parts else None
                    segs.append((target,pause,line))
                if not segs: raise RuntimeError("empty text")
                td=tempfile.mkdtemp(); out=os.path.join(td,"out.mp3")
                if len(segs)==1 and segs[0][0] is None and segs[0][1] is None and gap<=0:
                    synth(segs[0][2],voice,rate,out)
                else:
                    parts=[]; sil=os.path.join(td,"sil.mp3")
                    if gap>0:
                        subprocess.run([FFMPEG,"-y","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t",str(gap),"-q:a","9",sil],capture_output=True)
                    silc={}
                    def silence(sec):
                        k=round(sec,2)
                        if k not in silc:
                            sp=os.path.join(td,"sil_%s.mp3"%str(k).replace(".","_")); 
                            subprocess.run([FFMPEG,"-y","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t",str(k),"-q:a","9",sp],capture_output=True)
                            silc[k]=sp
                        return silc[k]
                    for i,(target,pause,s) in enumerate(segs):
                        fp=os.path.join(td,"s%d.mp3"%i); synth(s,voice,rate,fp)
                        if target: fp=fit(fp,target)
                        parts.append(fp)
                        if i<len(segs)-1:
                            pa=pause if pause is not None else gap
                            if pa and pa>0: parts.append(silence(pa))
                    lst=os.path.join(td,"list.txt")
                    open(lst,"w",encoding="utf-8").write("\n".join("file '%s'"%x.replace("'","'\\''") for x in parts))
                    subprocess.run([FFMPEG,"-y","-f","concat","-safe","0","-i",lst,"-c","copy",out],capture_output=True)
                    if not os.path.exists(out) or os.path.getsize(out)==0: raise RuntimeError("concat failed")
                os.makedirs(OUTPUT,exist_ok=True)
                fn="voice_%s.mp3"%time.strftime("%Y%m%d_%H%M%S")
                import shutil; shutil.copyfile(out,os.path.join(OUTPUT,fn))
                with open(out,"rb") as f: d=f.read()
                self.send_response(200); self.send_header("Content-Type","audio/mpeg")
                self.send_header("Content-Length",str(len(d))); self.send_header("X-Local-File",fn)
                self.end_headers(); self.wfile.write(d)
            except Exception as e: self._json({"code":"ERR","msg":str(e)[:300]},500)
            return
        if p=="/api/reformat":
            fn=safe(body.get("file") or ""); ratio=str(body.get("ratio") or "9:16")
            src=os.path.join(OUTPUT,fn)
            if not os.path.exists(src):
                self._json({"code":"ERR","msg":"file not found"},404); return
            dim={"9:16":(1080,1920),"16:9":(1920,1080),"1:1":(1080,1080)}.get(ratio,(1080,1920))
            W,H=dim
            dst=os.path.splitext(fn)[0]+"_"+ratio.replace(":","x")+".mp4"
            vf=(f"[0:v]split=2[a][b];"
                f"[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=24:6[bg];"
                f"[b]scale={W}:{H}:force_original_aspect_ratio=decrease[fg];"
                f"[bg][fg]overlay=(W-w)/2:(H-h)/2")
            cmd=[FFMPEG,"-y","-i",src,"-filter_complex",vf,"-map","0:a?","-c:v","libx264","-preset","veryfast","-crf","20","-c:a","copy",os.path.join(OUTPUT,dst)]
            try:
                r=subprocess.run(cmd,capture_output=True,timeout=600)
                if r.returncode!=0 or not os.path.exists(os.path.join(OUTPUT,dst)):
                    self._json({"code":"ERR","msg":(r.stderr or b"")[-200:].decode("utf-8","ignore")},500); return
                self._json({"code":"Success","file":dst})
            except Exception as e:
                self._json({"code":"ERR","msg":str(e)[:200]},500)
            return
        if p=="/api/recover":
            task=str(body.get("task") or "").strip()
            if not task:
                self._json({"code":"ERR","msg":"task required"},400); return
            try:
                d=json.loads(proxy(f"{RESULT}/{task}",method="GET",token=body.get("token")).decode())
            except Exception as e:
                self._json({"code":"ERR","msg":str(e)[:200]},500); return
            dd=d.get("data") or {}
            st=dd.get("status")
            if st!="SUCCESS":
                self._json({"code":"Success","status":st,"raw":dd}); return
            url=(dd.get("results") or [{}])[0].get("url")
            if not url:
                self._json({"code":"Success","status":st,"raw":dd}); return
            try:
                blob=urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=300).read()
                os.makedirs(OUTPUT,exist_ok=True)
                fn="recover_%s.mp4"%time.strftime("%Y%m%d_%H%M%S")
                with open(os.path.join(OUTPUT,fn),"wb") as f: f.write(blob)
                self._json({"code":"Success","status":st,"file":fn,"meta":dd})
            except Exception as e:
                self._json({"code":"ERR","msg":str(e)[:200]},500)
            return
        if p=="/api/task_delete":
            task=str(body.get("task") or "")
            items=[x for x in load_tasks() if x.get("task_id")!=task]
            save_tasks(items)
            fn=str(body.get("file") or "")
            if fn and body.get("withFile"):
                fp=os.path.join(OUTPUT,safe(fn))
                try:
                    if os.path.exists(fp): os.remove(fp)
                except Exception: pass
            self._json({"code":"Success"}); return
        if p=="/api/tasks_clear":
            items=load_tasks()
            if body.get("withFiles"):
                for x in items:
                    f=x.get("saved")
                    if f:
                        fp=os.path.join(OUTPUT,safe(f))
                        try:
                            if os.path.exists(fp): os.remove(fp)
                        except Exception: pass
            save_tasks([])
            self._json({"code":"Success"}); return
        if p=="/api/file_delete":
            fn=safe(str(body.get("file") or ""))
            fp=os.path.join(OUTPUT,fn)
            try:
                if fn and os.path.exists(fp): os.remove(fp)
                self._json({"code":"Success"}); return
            except Exception as e:
                self._json({"code":"ERR","msg":str(e)[:120]},500); return
        if p!="/api/generate":
            self._json({"code":"404"},404); return
        try:
            _resp=json.loads(proxy(f"{API}/{body.get('workflow')}",token=body.get("token"),body=body.get("payload",{})).decode())
            try:
                if _resp.get("code")=="Success":
                    _p=body.get("payload",{}) or {}
                    _items=load_tasks()
                    _items.append({"task_id":_resp["data"]["task_id"],"wf":body.get("workflow"),
                                   "ts":time.time(),"duration":_p.get("duration"),
                                   "resolution":_p.get("resolution",""),
                                   "prompt":(_p.get("prompt") or _p.get("prompt_text") or "")[:120],"token":body.get("token")})
                    save_tasks(_items)
            except Exception:
                pass
            self._json(_resp)
        except urllib.error.HTTPError as e: self._json({"code":"HTTP","msg":str(e.code)},400)
        except Exception as e: self._json({"code":"ERR","msg":str(e)[:300]},500)


def auto_worker():
    """后台自动跟踪任务：SUCCESS 立刻下载落盘，浏览器关掉也不丢"""
    while True:
        try:
            items = load_tasks()
            changed = False
            for it in items:
                if it.get("saved") or it.get("failed"):
                    continue
                if time.time() - float(it.get("ts") or 0) > 6 * 3600:
                    it["failed"] = "expired"
                    changed = True
                    continue
                try:
                    d = json.loads(proxy(f"{RESULT}/{it['task_id']}", method="GET", token=it.get("token")).decode())
                except Exception:
                    continue
                dd = d.get("data") or {}
                st = dd.get("status")
                it["status"] = st
                changed = True
                if st == "SUCCESS":
                    url = (dd.get("results") or [{}])[0].get("url")
                    if not url:
                        it["failed"] = "no url"
                        continue
                    try:
                        blob = urllib.request.urlopen(
                            urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=300).read()
                        os.makedirs(OUTPUT, exist_ok=True)
                        ext = ".mp4"
                        fn = "auto_%s_%s%s" % (time.strftime("%Y%m%d_%H%M%S"), it["task_id"][:8], ext)
                        with open(os.path.join(OUTPUT, fn), "wb") as f:
                            f.write(blob)
                        it["saved"] = fn
                    except Exception as e:
                        it["failed"] = "download: " + str(e)[:80]
                elif st == "FAILED":
                    it["failed"] = "task failed"
            if changed:
                save_tasks(items)
        except Exception:
            pass
        time.sleep(12)

if __name__=="__main__":
    threading.Thread(target=auto_worker, daemon=True).start()
    HTTPServer(("127.0.0.1",8766),H).serve_forever()





