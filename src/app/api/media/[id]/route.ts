import fs from "node:fs";
import { Readable } from "node:stream";
import { authed, open, param, HttpError } from "@/lib/api";
import { get } from "@/lib/db";
import { deleteMedia, mediaFile, type DemoMedia } from "@/lib/media";

/** Public: demo media is shown to vendors on their sample page. Supports Range for video seeking. */
export const GET = open((req, params) => {
  const m = get<DemoMedia>("SELECT * FROM demo_media WHERE id = ?", param(params, "id"));
  const file = m ? mediaFile(m) : null;
  if (!m || !file) throw new HttpError(404, "Not found");
  const size = fs.statSync(file).size;
  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  const headers: Record<string, string> = { "Content-Type": m.mime, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=3600" };
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, { headers: { ...headers, "Content-Length": String(size) } });
});

export const DELETE = authed(({ params }) => {
  deleteMedia(param(params, "id"));
  return { ok: true };
});
