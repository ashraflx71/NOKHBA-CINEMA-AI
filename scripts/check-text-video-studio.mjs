import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync("text-video-studio.html", "utf8");
const blocks = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)];
if (blocks.length === 0) throw new Error("No inline text-video studio script was found.");

for (let index = 0; index < blocks.length; index += 1) {
  new Script(blocks[index][1], { filename: "text-video-studio-inline-" + (index + 1) + ".js" });
}

const source = blocks.map((block) => block[1]).join("\\n");
const required = [
  ["canvas capture", /canvas\\.captureStream\\(20\\)/],
  ["MediaRecorder", /new MediaRecorder\\(stream/],
  ["MP4-first MIME selection", /video\\/mp4;codecs=avc1[\\s\\S]*video\\/mp4[\\s\\S]*video\\/webm;codecs=vp9[\\s\\S]*video\\/webm;codecs=vp8[\\s\\S]*video\\/webm/],
  ["actual MIME-based extension", /actualMime[\\s\\S]*includes\\(["']mp4["']\\)[\\s\\S]*"webm"/],
  ["non-empty output validation", /if\\(!blob\\.size\\)/],
  ["track cleanup", /function stopTracks\\([\\s\\S]*?getTracks\\(\\)[\\s\\S]*?track\\.stop\\(\\)/],
  ["object URL cleanup", /URL\\.revokeObjectURL/],
  ["cancel control", /function cancelExport\\(/],
  ["reduced-motion awareness", /prefers-reduced-motion/],
];

for (const [label, pattern] of required) {
  if (!pattern.test(source)) throw new Error("Missing text-video export safeguard: " + label);
}

if (/\\b(?:fetch|XMLHttpRequest|WebSocket)\\s*\\(/.test(source)) {
  throw new Error("Text-video rendering must remain local; network calls are not allowed.");
}

console.log("Checked " + blocks.length + " inline text-video script(s), syntax, MIME selection, local rendering, and export cleanup safeguards.");
