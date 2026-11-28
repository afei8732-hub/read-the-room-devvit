#!/usr/bin/env bash
# Assemble the submission video: gameplay capture + English narration + burned-in
# subtitles + a closing card showing the app live on Reddit.
# The rules cap the demo at under one minute.
set -euo pipefail

ROOT="/root/hackathons/redditgameofday2026"
WORK="$ROOT/dist/videowork"
VIDEO="$(ls -t "$ROOT"/dist/video/*.webm | head -1)"
VOICE="${VOICE:-en-US-AriaNeural}"
SCRIPT="$WORK/script.txt"
CARD="$ROOT/dist/reddit-card.png"

mkdir -p "$WORK"
rm -f "$WORK"/final.mp4 "$WORK"/narr.mp3 "$WORK"/narr.srt "$WORK"/narr.ass "$WORK"/endcard.mp4

# --- Narration -------------------------------------------------------
edge-tts --voice "$VOICE" --file "$SCRIPT" --write-media "$WORK/narr.mp3" >/dev/null

# --- Subtitles -------------------------------------------------------
# One cue per narration line, timed against the narration length.
python3 - "$SCRIPT" "$WORK/narr.mp3" "$WORK/narr.srt" <<'PY'
import subprocess, sys

script_path, audio_path, srt_path = sys.argv[1:4]
lines = [l.strip() for l in open(script_path, encoding="utf-8") if l.strip()]

duration = float(
    subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", audio_path]
    ).strip()
)

# Leave a beat of silence at the head and tail.
start_at = 1.0
span = duration - start_at - 0.8
weights = [max(len(l), 1) for l in lines]
total = sum(weights)


def stamp(seconds):
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


cursor = start_at
cues = []
for line, weight in zip(lines, weights):
    length = span * weight / total
    cues.append((cursor, cursor + length, line))
    cursor += length

with open(srt_path, "w", encoding="utf-8") as handle:
    for index, (start, end, text) in enumerate(cues, start=1):
        handle.write(f"{index}\n{stamp(start)} --> {stamp(end)}\n{text}\n\n")

print(f"{len(cues)} cues over {duration:.1f}s")
PY

# --- Style the subtitles to match the app's amber accent ---------------
python3 - "$WORK/narr.srt" "$WORK/narr.ass" <<'PY'
import sys

src, dst = sys.argv[1:3]
blocks = [b for b in open(src, encoding="utf-8").read().strip().split("\n\n") if b.strip()]


def ass_time(stamp):
    h, m, rest = stamp.split(":")
    s, ms = rest.split(",")
    return f"{int(h):d}:{int(m):02d}:{int(s):02d}.{int(ms)//10:02d}"


out = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1280",
    "PlayResY: 720",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Default,Arial,34,&H00F5E6C8,&H00F5E6C8,&H00000000,&H8A00000,0,0,0,0,100,100,0,0,1,2.5,1,2,48,48,40,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
]

for block in blocks:
    lines = block.split("\n")
    times, text = lines[1], " ".join(lines[2:])
    start, end = [t.strip() for t in times.split("-->")]
    out.append(
        f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Default,,0,0,0,,"
        + text.replace("\n", "\\N")
    )

open(dst, "w", encoding="utf-8").write("\n".join(out) + "\n")
PY

# --- Closing card: the app running for real on Reddit ------------------
if [ -f "$CARD" ]; then
  ffmpeg -y -v error -loop 1 -i "$CARD" -t 4 \
    -vf "scale=1280:-2:flags=lanczos,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=#0b0f14,fade=t=in:st=0:d=0.4,fade=t=out:st=3.6:d=0.4" \
    -r 25 -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p "$WORK/endcard.mp4"
fi

# --- Compose ---------------------------------------------------------
# Trim the gameplay to the narration length, then append the closing card.
GAMEPLAY_T=$(python3 -c "
import subprocess
duration = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1','$WORK/narr.mp3']).strip())
print(round(duration + 1.2, 2))
")
ffmpeg -y -v error -i "$VIDEO" -i "$WORK/narr.mp3" \
  -filter_complex "[0:v]scale=1280:720:flags=lanczos,setsar=1,ass=$WORK/narr.ass[v]" \
  -map "[v]" -map 1:a -t "$GAMEPLAY_T" \
  -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -ar 48000 \
  "$WORK/gameplay.mp4"

if [ -f "$WORK/endcard.mp4" ]; then
  printf "file '%s'\nfile '%s'\n" "$WORK/gameplay.mp4" "$WORK/endcard.mp4" > "$WORK/parts.txt"
  ffmpeg -y -v error -f concat -safe 0 -i "$WORK/parts.txt" -c copy "$WORK/final.mp4"
else
  cp "$WORK/gameplay.mp4" "$WORK/final.mp4"
fi

ffprobe -v error -show_entries format=duration -of default=nw=1 "$WORK/final.mp4"
echo "$WORK/final.mp4"
