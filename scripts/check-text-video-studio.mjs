import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync("text-video-studio.html", "utf8");
const blocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
if (blocks.length === 0) throw new Error("No inline text-video studio script was found.");

for (let index = 0; index < blocks.length; index += 1) {
  new Script(blocks[index][1], { filename: "text-video-studio-inline-" + (index + 1) + ".js" });
}

const source = blocks.map((block) => block[1]).join("\n");
const required = [
  ["canvas capture", /canvas\.captureStream\(20\)/],
  ["MediaRecorder", /new MediaRecorder\(stream/],
  ["WebM-only MIME selection", /return\["video\/webm;codecs=vp9","video\/webm;codecs=vp8","video\/webm"\]/],
  ["actual WebM MIME validation", /actualMime[\s\S]*startsWith\("video\/webm"\)/],
  ["non-empty output validation", /if\(!blob\.size\)/],
  ["track cleanup", /function stopTracks\([\s\S]*?getTracks\(\)[\s\S]*?track\.stop\(\)/],
  ["object URL cleanup", /URL\.revokeObjectURL/],
  ["cancel control", /function cancelExport\(/],
  ["reduced-motion awareness", /prefers-reduced-motion/],
];

if (/video\/mp4|\.mp4|MP4-first/i.test(source)) {
  throw new Error("MP4 export must remain disabled until real device playback validation passes.");
}

for (const [label, pattern] of required) {
  if (!pattern.test(source)) throw new Error("Missing text-video export safeguard: " + label);
}

if (/\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/.test(source)) {
  throw new Error("Text-video rendering must remain local; network calls are not allowed.");
}

console.log("Checked " + blocks.length + " inline text-video script(s), syntax, MIME selection, local rendering, and export cleanup safeguards.");
