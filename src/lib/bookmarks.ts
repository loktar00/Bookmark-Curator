import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import { Element } from "domhandler";

export type Bookmark = {
  url: string;
  title: string;
  addedAt?: string;
  folderPath?: string[];
};

export function parseNetscapeHTML(filePath: string): Bookmark[] {
    const html = fs.readFileSync(path.resolve(filePath), "utf8");
    const $ = cheerio.load(html);
    const stack: string[] = [];
    const results: Bookmark[] = [];

    function walk(el: Element) {
        const node = $(el);

        if (node.is("dl")) {
            node.children().each((_, child) => walk(child));
            return;
        }

        if (node.is("dt")) {
            const a = node.find("a").first();
            if (a.length) {
                const url = String(a.attr("href") || "");
                const title = a.text().trim();
                const addDate = a.attr("add_date");
                if (url) {
                    results.push({
                        url,
                        title,
                        addedAt: addDate ? new Date(Number(addDate) * 1000).toISOString() : undefined,
                        folderPath: [...stack]
                    });
                }
            }

            // Get the current category or folder name
            const h3 = node.find("h3").first();

            if (h3.length) {
                const folder = h3.text().trim();
                stack.push(folder);
                const siblingDL = node.next("dl");

                if (siblingDL.length) {
                    const siblingEl = siblingDL.get(0);
                    if (siblingEl) {
                        walk(siblingEl);
                    }
                }
                stack.pop();
            }
            return;
        }

        if (node.children().length) {
            node.children().each((_, child) => walk(child));
        }
    }

    const firstDL = $("dl").first().get(0);

    if (firstDL) {
        walk(firstDL);
    }

    return results;
}
