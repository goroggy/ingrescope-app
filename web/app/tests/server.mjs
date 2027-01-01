// Serves the built page like GitHub Pages: text and WebAssembly gzipped, other files as they are, byte ranges supported.
// The speed limit sits in the server, because a limit set in the browser does not reach the database worker.
import { readFile, readdir, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

// TEST_SITE: another built folder to test, so that the one in use stays as it is.
const DIST = process.env.TEST_SITE ?? fileURLToPath(new URL("../dist/", import.meta.url));
const BINARY = "application/octet-stream";
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".wasm": "application/wasm", ".parquet": BINARY, ".md": "text/markdown", ".txt": "text/plain", ".xml": "application/xml",
  ".jpg": "image/jpeg", ".png": "image/png",
};
const IS_COMPRESSED = new Set([BINARY, "image/jpeg", "image/png"]);

async function readSite() {
  const files = new Map();
  for (const entry of await readdir(DIST, { recursive: true })) {
    const file = path.join(DIST, entry);
    if (!(await stat(file)).isFile())
      continue;
    const type = MIME[path.extname(file)];
    if (!type)
      throw new Error(`No content type for ${entry}`);
    const content = await readFile(file);
    const isGzipped = !IS_COMPRESSED.has(type);
    files.set(`/${entry.replaceAll(path.sep, "/")}`, {
      size: content.length,
      body: isGzipped ? gzipSync(content) : content,
      headers: { "Content-Type": type, ...(isGzipped ? { "Content-Encoding": "gzip" } : { "Accept-Ranges": "bytes" }) },
    });
  }
  return files;
}

export async function startServer() {
  const line = { megabits: null, sent: 0, freeAt: 0 };
  const files = await readSite();

  async function send(response, body) {
    const chunkSize = 64 * 1024;
    for (let offset = 0; offset < body.length; offset += chunkSize) {
      const chunk = body.subarray(offset, offset + chunkSize);
      if (line.megabits) {
        line.freeAt = Math.max(line.freeAt, performance.now()) + (chunk.length * 8) / (line.megabits * 1e3);
        await setTimeout(Math.max(0, line.freeAt - performance.now()));
      }
      response.write(chunk);
      line.sent += chunk.length;
    }
    response.end();
  }

  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://local");
    const found = files.get(decodeURIComponent(pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    if (!found)
      return response.writeHead(404).end();
    const range = found.headers["Accept-Ranges"] && /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(Number(range[2]) + 1, found.body.length) : found.body.length;
    const body = found.body.subarray(start, end);
    response.writeHead(range ? 206 : 200, {
      ...found.headers, "Content-Length": body.length,
      ...(range && { "Content-Range": `bytes ${start}-${end - 1}/${found.body.length}` }),
    });
    if (request.method === "HEAD")
      return response.end();
    send(response, body);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, files, line, url: `http://127.0.0.1:${server.address().port}/` };
}
