# Lyric Video Maker

Turns a song and timed lyrics into an MP4.

## Setup
Install Python 3.9+ and [ffmpeg](https://ffmpeg.org/download.html), then:

    pip install -r requirements.txt

## Use

    python make_video.py song.mp3 lyrics.txt
    python make_video.py song.mp3 lyrics.txt --vertical --background photo.jpg

Write each lyric line with its start time (see `lyrics.example.txt`).
A time with no text shows just the background.

Use songs, lyrics and images that you own or have permission to use.
