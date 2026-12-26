# AI Music Video Studio V2

Mobile-friendly storyboard and FFmpeg rendering app.

## Zero-cost limitation
The app code is open source, but reliable hosted GPU video generation is not guaranteed free. Hugging Face currently documents no included monthly Inference Provider credits for Free users; video inference requires provider credits:
- https://huggingface.co/docs/inference-providers/guides/text-to-video
- https://huggingface.co/docs/inference-providers/pricing

So the strict ₹0 setup provides storyboard generation, clip uploads, and FFmpeg MP4 rendering when deployed on a server that has FFmpeg. Genuine AI video generation is an optional Hugging Face adapter and will not work without eligible provider credits. No paid service is required to use the storyboard/upload/render workflow.

## Run
Install FFmpeg on a Python server, then:
`pip install -r backend/requirements.txt`
`uvicorn backend.main:app --host 0.0.0.0 --port 8000`
Open the server URL. GitHub Pages alone cannot run the Python backend or FFmpeg.

For public hosting, add authentication, upload limits and HTTPS. Never put HF_TOKEN in frontend code or GitHub. A free hosting plan may sleep, limit storage or terminate long renders.

## Workflow
Upload song, describe it, paste lyrics like `[00:05.200] lyric`, draft and approve storyboard, upload a video clip per scene, then render vertical and landscape separately.

## GitHub Pages (storyboard only)
Settings > Pages > Deploy from a branch > main > / (root). Uploads and MP4 export need the Python server.

## GitHub Codespaces (full app)
Code > Codespaces > Create codespace, then run:

    sudo apt-get update && sudo apt-get install -y ffmpeg
    pip install -r backend/requirements.txt
    uvicorn backend.main:app --host 0.0.0.0 --port 8000

Open port 8000. Keep the port private: the app has no login.
