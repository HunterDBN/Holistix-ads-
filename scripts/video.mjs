#!/usr/bin/env node
// Supplier videos: clip from Google Drive + brand outro → 9:16 video → Buffer.
// No npm dependencies (Node 20+); needs ffmpeg and ffprobe on the PATH.
//
//   node scripts/video.mjs schedule [--dry-run]       Send posts/videos/queue/ files due within WINDOW_HOURS
//   node scripts/video.mjs render <clip> <outro> <out.mp4>   Build one video from local files
//   node scripts/video.mjs check                      Test the render, the Buffer upload and the Drive folder
//
// Environment:
//   BUFFER_ACCESS_TOKEN     Buffer API key with assets:write (GitHub Actions secret)
//   SUPPLIER_DRIVE_FOLDER   Link to the Drive folder (GitHub Actions secret), shared as "anyone with
//                           the link can view". It holds the outro (a video with "outro" in its name)
//                           and a "Supplier clips" subfolder.
//
// This repo is public: videos stay in the runner's temp folder, and Drive ids or links
// are never printed or committed. Queue files name a clip by clipKey(id) instead.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, openAsBlob, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { enumValue, getChannels, gql, pickChannel, resolveOrganization, toGraphQL } from "./buffer.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const QUEUE_DIR = join(ROOT, "posts", "videos", "queue");
const DONE_DIR = join(ROOT, "posts", "videos", "scheduled");
const FAILED_DIR = join(ROOT, "posts", "videos", "failed");
const WINDOW_HOURS = Number(process.env.WINDOW_HOURS || 24);
const CLIPS_FOLDER = "supplier clips";
const UPLOAD_URL = "https://uploads.buffer.com/uploads";

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const MAX_BYTES = 95e6; // Buffer takes at most 100 MB in one request.
const AUDIO_KBPS = 160;
const MAX_VIDEO_KBPS = 8000;
const MIN_VIDEO_KBPS = 1000; // Below this a 1080x1920 video looks bad, so refuse instead.
const REEL_MAX_SECONDS = 90; // Longer videos go to Facebook as a normal video post.

// ---------- Google Drive (link-shared folder, no API key) ----------

export const clipKey = (driveId) => createHash("sha256").update(driveId).digest("hex").slice(0, 12);

const decodeHtml = (s) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

export function parseFolderListing(html) {
  return html.split(/<div class="flip-entry"/).slice(1).flatMap((entry) => {
    const id = entry.match(/id="entry-([\w-]+)"/)?.[1];
    const title = entry.match(/<div class="flip-entry-title">([^<]*)<\/div>/)?.[1];
    if (!id || title === undefined) return [];
    return [{ id, name: decodeHtml(title).trim(), isFolder: /href="[^"]*\/folders\//.test(entry) }];
  });
}

async function listFolder(id) {
  const res = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`);
  if (!res.ok) throw new Error(`Google Drive refused the folder (HTTP ${res.status}). Is it shared as "anyone with the link can view"?`);
  return parseFolderListing(await res.text());
}

const isVideo = (f) => !f.isFolder && /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name);

async function openDrive() {
  const link = process.env.SUPPLIER_DRIVE_FOLDER?.trim();
  if (!link) throw new Error("the SUPPLIER_DRIVE_FOLDER secret is not set");
  const id = link.match(/\/folders\/([\w-]+)/)?.[1] ?? link.match(/^[\w-]+$/)?.[0];
  if (!id) throw new Error("the SUPPLIER_DRIVE_FOLDER secret is not a Google Drive folder link");
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${id}`);
  const files = await listFolder(id);
  const outros = files.filter((f) => isVideo(f) && /outro/i.test(f.name));
  if (outros.length !== 1) throw new Error(`the Drive folder must hold exactly one video with "outro" in its name (found ${outros.length})`);
  const folder = files.find((f) => f.isFolder && f.name.toLowerCase() === CLIPS_FOLDER);
  if (!folder) throw new Error('the Drive folder has no "Supplier clips" subfolder');
  return { outro: outros[0], clips: (await listFolder(folder.id)).filter(isVideo) };
}

async function downloadFile(file, path) {
  const res = await fetch(`https://drive.usercontent.google.com/download?id=${file.id}&export=download&confirm=t`);
  // Drive answers with a web page instead of the file when sharing or its daily quota blocks the download.
  if (!res.ok || /text\/html/.test(res.headers.get("content-type") ?? "")) {
    throw new Error(`Google Drive did not hand over "${file.name}" (HTTP ${res.status}). Check that it is shared with anyone who has the link.`);
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(path));
}

// ---------- ffmpeg ----------

function probe(path) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", path], { encoding: "utf8" });
  const { streams, format } = JSON.parse(out);
  const video = streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  if (!video) throw new Error(`${basename(path)} has no video in it`);
  const rotation = Math.abs(Number(video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0));
  const [sarW, sarH] = (video.sample_aspect_ratio ?? "1:1").split(":").map(Number);
  const aspect = (video.width * (sarW && sarH ? sarW / sarH : 1)) / video.height;
  return {
    aspect: rotation % 180 === 90 ? 1 / aspect : aspect,
    duration: Number(video.duration ?? format.duration),
    hasAudio: streams.some((s) => s.codec_type === "audio"),
    isHdr: ["arib-std-b67", "smpte2084"].includes(video.color_transfer),
  };
}

// Fill the 9:16 frame. A clip close to 9:16 loses a sliver at the edges; any other shape is
// shown whole over a blurred copy of itself, so nothing the supplier filmed is cut off.
function frameFilter(input, info, label) {
  const size = `${WIDTH}:${HEIGHT}`;
  const hdr = info.isHdr ? "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p," : "";
  const start = `[${input}:v:0]${hdr}fps=${FPS},`;
  const end = `setsar=1,format=yuv420p,setpts=PTS-STARTPTS[${label}]`;
  const ratio = info.aspect / (WIDTH / HEIGHT);
  if (ratio > 0.93 && ratio < 1.07) return `${start}scale=${size}:force_original_aspect_ratio=increase,crop=${size},${end}`;
  return `${start}scale=iw*sar:ih,setsar=1,split[${label}a][${label}b];` +
    `[${label}a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=12,scale=${size},eq=brightness=-0.08[${label}bg];` +
    `[${label}b]scale=${size}:force_original_aspect_ratio=decrease[${label}fg];` +
    `[${label}bg][${label}fg]overlay=(W-w)/2:(H-h)/2,${end}`;
}

// Audio is padded or cut to the length of the picture so the outro starts in sync.
function audioFilter(input, info, label) {
  const source = info.hasAudio ? `[${input}:a:0]` : "anullsrc=r=48000:cl=stereo,";
  return `${source}aresample=48000:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${info.duration.toFixed(3)},asetpts=PTS-STARTPTS[${label}]`;
}

export function render(clipPath, outroPath, outPath) {
  const clip = probe(clipPath);
  const outro = probe(outroPath);
  const seconds = clip.duration + outro.duration;
  const videoKbps = Math.min(MAX_VIDEO_KBPS, Math.floor((MAX_BYTES * 8) / 1000 / seconds) - AUDIO_KBPS - 50);
  if (!(videoKbps >= MIN_VIDEO_KBPS)) throw new Error(`the clip is too long (${Math.round(clip.duration)} s) to fit under 100 MB`);
  const graph = [
    frameFilter(0, clip, "v0"), audioFilter(0, clip, "a0"),
    frameFilter(1, outro, "v1"), audioFilter(1, outro, "a1"),
    "[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]",
  ].join(";");
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-i", clipPath, "-i", outroPath, "-filter_complex", graph, "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-maxrate", `${videoKbps}k`, "-bufsize", `${videoKbps * 2}k`,
    "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-c:a", "aac", "-b:a", `${AUDIO_KBPS}k`, "-map_metadata", "-1", "-movflags", "+faststart", outPath,
  ], { stdio: ["ignore", "inherit", "inherit"] });
  const { size } = statSync(outPath);
  if (size > 100e6) throw new Error(`the finished video is ${(size / 1e6).toFixed(0)} MB, over Buffer's 100 MB limit`);
  return { seconds, size };
}

// ---------- Buffer ----------

async function uploadVideo(path, name, organizationId) {
  const b64 = (v) => Buffer.from(v).toString("base64");
  const body = await openAsBlob(path);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(UPLOAD_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.BUFFER_ACCESS_TOKEN}`,
        "Tus-Resumable": "1.0.0",
        "Content-Type": "application/offset+octet-stream",
        "Upload-Length": String(body.size),
        "Upload-Metadata": `filename ${b64(name)},organizationId ${b64(organizationId)}`,
      },
      body,
    });
    if (res.status === 429 && attempt < 4) {
      await new Promise((done) => setTimeout(done, 1000 * Math.min(Number(res.headers.get("retry-after")) || 20, 60)));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`Buffer refused the video upload (HTTP ${res.status}): ${text.slice(0, 300)}`);
    const { id } = JSON.parse(text);
    if (!id) throw new Error(`Buffer returned no asset id: ${text.slice(0, 300)}`);
    return id;
  }
}

function postInput({ text, dueAt, channel, assetId, seconds, draft }) {
  return {
    text,
    channelId: channel.id,
    schedulingType: enumValue("automatic"),
    mode: enumValue(dueAt ? "customScheduled" : "addToQueue"),
    // A time that has already passed (a late run) is moved to 10 minutes from now.
    ...(dueAt && { dueAt: new Date(Math.max(new Date(dueAt).getTime(), Date.now() + 10 * 60e3)).toISOString() }),
    ...(draft && { saveToDraft: true }),
    assets: [{ video: { id: assetId } }],
    ...(["facebook", "instagram"].includes(channel.service) && {
      metadata: { [channel.service]: { type: enumValue(seconds <= REEL_MAX_SECONDS ? "reel" : "post") } },
    }),
  };
}

async function createPost(input) {
  const { createPost: result } = await gql(
    `mutation { createPost(input: ${toGraphQL(input)}) {
         ... on PostActionSuccess { post { id dueAt } }
         ... on MutationError { message }
       } }`,
  );
  if (result.message) throw Object.assign(new Error(`Buffer refused the post: ${result.message}`), { refused: true });
  return result.post;
}

// ---------- Commands ----------

const readPost = (path) => JSON.parse(readFileSync(path, "utf8"));
const savePost = (path, post) => writeFileSync(path, JSON.stringify(post, null, 2) + "\n");
const jsonFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : []);

function moveTo(dir, path) {
  mkdirSync(dir, { recursive: true });
  renameSync(path, join(dir, basename(path)));
}

async function cmdSchedule(dryRun) {
  const horizon = Date.now() + WINDOW_HOURS * 3600e3;
  const all = jsonFiles(QUEUE_DIR);
  const files = all.filter((f) => {
    const { dueAt } = readPost(join(QUEUE_DIR, f));
    return !dueAt || new Date(dueAt).getTime() <= horizon;
  });
  console.log(`${all.length} video(s) in the queue, ${files.length} due within ${WINDOW_HOURS}h.`);
  if (!files.length) return;

  const used = new Map(jsonFiles(DONE_DIR).map((f) => [readPost(join(DONE_DIR, f)).clipKey, f]));
  const drive = await openDrive();
  const organizationId = await resolveOrganization();
  const channels = await getChannels(organizationId);
  const work = mkdtempSync(join(tmpdir(), "supplier-video-"));
  const outroPath = join(work, `outro${extname(drive.outro.name)}`);
  let failures = 0;

  for (const file of files) {
    const path = join(QUEUE_DIR, file);
    const post = readPost(path);
    // Problems that a retry cannot fix, or might post twice, go to posts/videos/failed/.
    const park = (message) => {
      failures++;
      console.error(`✗ ${file}: ${message}`);
      if (dryRun) return;
      post.error = message;
      savePost(path, post);
      moveTo(FAILED_DIR, path);
    };

    if (post.sending) { park(`an earlier run stopped while sending to ${post.sending}; check Buffer before queueing it again`); continue; }
    if (!post.text || !post.clipKey || !post.channels?.length) { park('needs "text", "clipKey" and "channels"'); continue; }
    if (used.has(post.clipKey)) { park(`this clip was already posted (${used.get(post.clipKey)})`); continue; }

    let targets, assetId, seconds;
    const clipPath = join(work, `clip-${post.clipKey}`);
    const outPath = join(work, `${file.replace(/\.json$/, "")}.mp4`);
    try {
      const clip = drive.clips.find((c) => clipKey(c.id) === post.clipKey);
      if (!clip) throw new Error(`clip "${post.clip ?? post.clipKey}" is not in the Supplier clips folder`);
      targets = post.channels.map((name) => pickChannel(channels, name));
      if (!existsSync(outroPath)) await downloadFile(drive.outro, outroPath);
      await downloadFile(clip, clipPath);
      const result = render(clipPath, outroPath, outPath);
      seconds = result.seconds;
      console.log(`✓ ${file}: built ${seconds.toFixed(1)} s, ${(result.size / 1e6).toFixed(1)} MB`);
      if (dryRun) { console.log(`• [dry run] ${file} → ${targets.map((c) => c.service).join(", ")} at ${post.dueAt ?? "the next queue slot"}`); continue; }
      assetId = await uploadVideo(outPath, basename(outPath), organizationId);
    } catch (err) {
      // Nothing has reached Buffer's queue yet, so a later run can safely try again.
      failures++;
      console.error(`✗ ${file}: ${err.message}\n  (left in the queue to retry later)`);
      continue;
    } finally {
      for (const p of [clipPath, outPath]) rmSync(p, { force: true });
    }

    try {
      for (const channel of targets) {
        if (post.buffer?.some((b) => b.channelId === channel.id)) continue; // sent by an earlier run
        const input = postInput({ text: post.text, dueAt: post.dueAt, channel, assetId, seconds });
        // Saved first, so if this run dies mid-request the next one stops instead of posting twice.
        post.sending = channel.service;
        savePost(path, post);
        const sent = await createPost(input);
        delete post.sending;
        (post.buffer ??= []).push({ channel: channel.service, channelId: channel.id, postId: sent.id, dueAt: sent.dueAt });
        savePost(path, post);
        console.log(`✓ ${file} → ${channel.service} (Buffer post ${sent.id}, due ${sent.dueAt})`);
      }
      post.scheduledAt = new Date().toISOString();
      savePost(path, post);
      moveTo(DONE_DIR, path);
      used.set(post.clipKey, file);
    } catch (err) {
      if (err.refused) delete post.sending;
      if (err.refused && /limit reached/i.test(err.message)) {
        failures++;
        savePost(path, post);
        console.error(`✗ ${file}: ${err.message}\n  (left in the queue to retry later)`);
      } else park(err.message);
    }
  }
  rmSync(work, { recursive: true, force: true });
  if (failures) process.exitCode = 1;
}

// Builds a video from generated clips, uploads it, and saves it as a Buffer draft on each
// channel to confirm Buffer accepts it. Drafts never publish, and are deleted right away.
async function cmdCheck() {
  const work = mkdtempSync(join(tmpdir(), "supplier-video-check-"));
  const make = (name, size, seconds, audio) => {
    const path = join(work, name);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${size}:r=25:d=${seconds}`,
      ...(audio ? ["-f", "lavfi", "-i", `sine=440:d=${seconds}`, "-c:a", "aac"] : []), "-pix_fmt", "yuv420p", path]);
    return path;
  };
  const outPath = join(work, "check.mp4");
  const { seconds, size } = render(make("clip.mp4", "1280x720", 4, true), make("outro.mp4", "1080x1920", 3, false), outPath);
  const built = probe(outPath);
  if (Math.abs(built.aspect - WIDTH / HEIGHT) > 0.001 || Math.abs(built.duration - 7) > 0.2) throw new Error(`wrong shape or length: ${JSON.stringify(built)}`);
  console.log(`✓ built a ${seconds.toFixed(1)} s, 9:16 test video (${(size / 1e6).toFixed(1)} MB)`);

  const organizationId = await resolveOrganization();
  const channels = await getChannels(organizationId);
  const assetId = await uploadVideo(outPath, "check.mp4", organizationId);
  console.log("✓ Buffer accepted the video upload");
  for (const channel of channels) {
    const draft = await createPost(postInput({ text: "Test draft, safe to delete", channel, assetId, seconds, draft: true }));
    await gql(`mutation { deletePost(input: { id: ${JSON.stringify(draft.id)} }) { __typename ... on MutationError { message } } }`);
    console.log(`✓ ${channel.service}: draft accepted and deleted`);
  }

  // Names stay out of the log because it is public.
  if (process.env.SUPPLIER_DRIVE_FOLDER) {
    const drive = await openDrive();
    const outroPath = join(work, `drive-outro${extname(drive.outro.name)}`);
    await downloadFile(drive.outro, outroPath);
    const real = render(join(work, "clip.mp4"), outroPath, outPath);
    console.log(`✓ Google Drive: outro found and added (${(real.seconds - 4).toFixed(1)} s), ${drive.clips.length} supplier clip(s) in the folder`);
  } else console.log("• SUPPLIER_DRIVE_FOLDER is not set, so Google Drive was not checked");
  rmSync(work, { recursive: true, force: true });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...args] = process.argv.slice(2);
  try {
    if (cmd === "schedule") await cmdSchedule(args.includes("--dry-run"));
    else if (cmd === "check") await cmdCheck();
    else if (cmd === "render" && args.length === 3) {
      const { seconds, size } = render(...args);
      console.log(`✓ ${args[2]}: ${seconds.toFixed(1)} s, ${(size / 1e6).toFixed(1)} MB`);
    } else {
      console.log("Usage: node scripts/video.mjs <schedule [--dry-run] | render <clip> <outro> <out.mp4> | check>");
      process.exitCode = cmd ? 1 : 0;
    }
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exitCode = 1;
  }
}
