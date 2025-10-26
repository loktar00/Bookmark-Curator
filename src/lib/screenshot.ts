import { chromium, Browser } from "playwright";
import pLimit from "p-limit";
import fs from "node:fs";
import path from "node:path";

export type CheckResult = {
    url: string;
    ok: boolean;
    status?: number;
    finalUrl?: string;
    title?: string;
    snippet?: string;
    screenshotPath?: string;
    error?: string;
};

const limit = pLimit(4);

export async function screenshotAll(urls: string[], outDir = "out/screenshots"): Promise<CheckResult[]> {
    if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
    }

    const browser = await chromium.launch({ headless: false });

    try {
        const tasks = urls.map(u => limit(() => visit(browser, u, outDir)));
        return await Promise.all(tasks);
    } finally {
        await browser.close();
    }
}

async function visit(browser: Browser, url: string, outDir: string): Promise<CheckResult> {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    const page = await ctx.newPage();

    try {
        const resp = await page.goto(url, { timeout: 20000, waitUntil: "domcontentloaded" });

        const ok = !!resp && resp.ok();
        const status = resp?.status();
        const finalUrl = page.url();

        const title = (await page.title())?.trim();

        const snippet = await page.evaluate(() => {
            const meta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
            return meta?.content?.slice(0, 300) || document.body?.innerText?.slice(0, 300) || "";
        });

        const safe = finalUrl.replace(/[^a-z0-9]+/gi, "_").slice(0, 80);
        const shotPath = path.join(outDir, `${safe}.png`);
        await page.screenshot({ path: shotPath });
        return { url, ok, status, finalUrl, title, snippet, screenshotPath: shotPath };
    } catch (e: any) {
        return { url, ok: false, error: e.message };
    } finally {
        await ctx.close();
    }
}
