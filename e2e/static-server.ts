// e2e/static-server.ts
// A small server that behaves like GitHub Pages for a project site, and can swap the folder it serves.
// Vite's preview server can do neither that nor send the caching header GitHub Pages sends.
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

export interface StaticServer {
  /** Serves another folder from now on, as a new release does. */
  serve(dir: string): void;
  /** Every request whose path ends with one of these gets a 503, until this is called again. */
  failOn(endings: string[]): void;
  /** The paths that were answered with a 503, in order. */
  readonly failed: string[];
  close(): Promise<void>;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export function startServer(options: { dir: string; port: number; base: string }): Promise<StaticServer> {
  const { port, base } = options;
  const baseWithoutSlash = base.replace(/\/$/, '');
  let dir = resolve(options.dir);
  let endings: string[] = [];
  const failed: string[] = [];

  const server = createServer((req, res) => {
    const send = (status: number, headers: Record<string, string> = {}, body?: Buffer): void => {
      res.writeHead(status, headers);
      res.end(body);
    };
    // Routed on the decoded path alone: the query string (the app's own, or one Workbox adds) plays no part.
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    } catch {
      send(404);
      return;
    }
    if (path === baseWithoutSlash) {
      send(301, { Location: base });
      return;
    }
    if (!path.startsWith(base)) {
      send(404);
      return;
    }
    if (endings.some((ending) => path.endsWith(ending))) {
      failed.push(path);
      send(503);
      return;
    }
    const relative =
      path === base || path.endsWith('/') ? path.slice(base.length) + 'index.html' : path.slice(base.length);
    const file = resolve(join(dir, relative));
    if (file !== dir && !file.startsWith(dir + sep)) {
      send(404);
      return;
    }
    stat(file)
      .then((info) => (info.isFile() ? readFile(file) : undefined))
      .then(
        (body) => {
          if (!body) return send(404);
          send(
            200,
            { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600' },
            body,
          );
        },
        () => send(404),
      );
  });

  return new Promise((resolveStart, reject) => {
    server.once('error', reject);
    // The host name, not an address, so that Node and the browser mean the same loopback address.
    server.listen(port, 'localhost', () => {
      resolveStart({
        serve: (next) => {
          dir = resolve(next);
        },
        failOn: (next) => {
          endings = next;
        },
        failed,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}
