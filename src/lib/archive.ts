import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function safeName(s: string) {
    return s.replace(/[^a-z0-9]+/gi, "_").slice(0, 100);
}

export function archivePage(url: string, baseDir = "out/archive"): Promise<{ok: boolean; dir?: string; indexPath?: string; error?: string;}> {
  return new Promise(resolve => {
    const dir = path.join(baseDir, safeName(url));
    fs.mkdirSync(dir, { recursive: true });

    const args = [
      "--page-requisites",
      "--convert-links",
      "--no-parent",
      "--adjust-extension",
      "--timestamping",
      "--execute", "robots=off",
      "--directory-prefix", dir,
      url
    ];

    execFile("wget", args, { timeout: 120000 }, (err) => {
        if (err) {
            return resolve({ ok: false, error: err.message });
        }

        const files = walk(dir).filter(f => f.endsWith(".html"));
        const indexPath = pickLargestFile(files);
        resolve({ ok: true, dir, indexPath });
    });
  });
}

function walk(dir: string, acc: string[] = []): string[] {
    for (const e of fs.readdirSync(dir)) {
        const p = path.join(dir, e);
        const st = fs.statSync(p);

        if (st.isDirectory()) {
            walk(p, acc);
        } else {
          acc.push(p);
        }
    }

    return acc;
}

function pickLargestFile(files: string[]): string | undefined {
    let best;

    for (const f of files) {
        const size = fs.statSync(f).size;
        if (!best || size > best.size) {
            best = { path: f, size };
        }
    }

    return best?.path;
}