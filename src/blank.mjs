// Blank-ending check. HyperFrames `check` passed a clip whose last 2 s were empty background, so we look ourselves:
// a tail frame that is one flat colour (almost no variation) is blank.
import { spawnSync } from "node:child_process";

const W = 96, H = 64;

export function tailFrames(mp4, seconds = 0.5) {
  const r = spawnSync("ffmpeg", ["-loglevel", "error", "-sseof", `-${seconds}`, "-i", mp4, "-vf", `scale=${W}:${H},format=gray`,
    "-f", "rawvideo", "-"], { maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg failed on ${mp4}: ${String(r.stderr).slice(-300)}`);
  const size = W * H, frames = [];
  for (let o = 0; o + size <= r.stdout.length; o += size) frames.push(r.stdout.subarray(o, o + size));
  return frames;
}

export function spread(frame) {
  let sum = 0, sq = 0;
  for (const v of frame) { sum += v; sq += v * v; }
  const mean = sum / frame.length;
  return Math.sqrt(Math.max(0, sq / frame.length - mean * mean));
}

// threshold: standard deviation of brightness on a 0-255 scale. A flat background measures ~0-1 after encoding.
export function blankEnding(mp4, { seconds = 0.5, threshold = 3 } = {}) {
  const frames = tailFrames(mp4, seconds);
  if (!frames.length) return { blank: true, frames: 0, minSpread: 0, reason: "no frames decoded" };
  const spreads = frames.map(spread);
  const minSpread = Math.min(...spreads);
  return { blank: minSpread < threshold, frames: frames.length, minSpread: Number(minSpread.toFixed(2)) };
}
