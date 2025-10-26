import "dotenv/config";
import fs from "node:fs";
import { parseNetscapeHTML } from "./lib/bookmarks.js";
import { screenshotAll } from "./lib/screenshot.js";
import { categorize } from "./lib/llm.js";
import { waybackLookup } from "./lib/wayback.js";
import { archivePage } from "./lib/archive.js";
import pLimit from "p-limit";

type Row = {
  url: string;
  title?: string;
  folderPath?: string[];
  addedAt?: string;
  alive?: boolean;
  status?: number;
  finalUrl?: string;
  pageTitle?: string;
  snippet?: string;
  screenshot?: string;
  category?: string;
  reason?: string;
  archivedUrl?: string;
  localArchiveDir?: string;
  localArchiveIndex?: string;
};

const waybackLimit = pLimit(6);
const archiveLimit = pLimit(2);

async function main() {
    const input = process.argv[2] || "data/bookmarks.html";

    if (!fs.existsSync(input)) {
        console.error("Missing data/bookmarks.html. Export bookmarks from Brave.");
        process.exit(1);
    }

    const raw = parseNetscapeHTML(input);
    console.log(`Imported ${raw.length} bookmarks`);

    const sample = raw.slice(0, Math.min(50, raw.length));
    const sampleResults = await screenshotAll(sample.map(b => b.url));

    const sampleMerged = sample.map((b, i) => ({
        url: b.url,
        title: b.title,
        snippet: sampleResults[i].snippet,
        currentPath: b.folderPath
    }));

    const proposal = await categorize(sampleMerged);
    fs.writeFileSync("out/category_proposal.json", JSON.stringify(proposal, null, 2));
    console.log("Generated category proposal");

     const urlToDecision = new Map<string, { category: string; reason: string }>();
    for (const d of proposal.decisions || []) {
        urlToDecision.set(d.url, { category: d.targetCategory, reason: d.reason || "" });
    }

    const allChecks = await screenshotAll(raw.map(b => b.url));

    const rows: Row[] = raw.map((b, i) => {
        const r = allChecks[i];
        const d = urlToDecision.get(b.url);
        return {
            url: b.url,
            title: b.title,
            folderPath: b.folderPath,
            alive: r.ok,
            status: r.status,
            finalUrl: r.finalUrl,
            pageTitle: r.title,
            snippet: r.snippet,
            screenshot: r.screenshotPath,
            category: d?.category,
            reason: d?.reason
        };
    });

    console.log("Running Wayback lookups...");
    await Promise.all(
        rows.map(r =>
            waybackLimit(async () => {
                if (!r.alive) {
                    const wb = await waybackLookup(r.url);
                    if (wb.available) r.archivedUrl = wb.archivedUrl;
                }
            })
        )
    );

    console.log("Archiving pages locally...");
    const archiveAlive = process.env.ARCHIVE_ALIVE === "1";
    await Promise.all(
        rows.map(r => archiveLimit(async () => {
            if (r.alive && archiveAlive) {
                const a = await archivePage(r.finalUrl || r.url);
                if (a.ok) {
                    r.localArchiveDir = a.dir;
                    r.localArchiveIndex = a.indexPath;
                }
            }

            if (!r.alive && r.archivedUrl) {
                const a = await archivePage(r.archivedUrl);
                if (a.ok) {
                    r.localArchiveDir = a.dir;
                    r.localArchiveIndex = a.indexPath;
                }
            }
        })
        )
    );

    const fd = fs.openSync("out/bookmarks.jsonl", "w");

    for (const r of rows) {
        fs.writeSync(fd, JSON.stringify(r) + "\n");
    }

    fs.closeSync(fd);

    console.log("Done. Data written to out/bookmarks.jsonl");
}

main().catch(console.error);