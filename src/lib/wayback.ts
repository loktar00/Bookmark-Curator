import fetch from "node-fetch";

export async function waybackLookup(url: string) {
    const resp = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(15000) });

    if (!resp.ok) {
        return { available: false };
    }

    const json: any = await resp.json();
    const c = json?.archived_snapshots?.closest;

    if (c?.available && c?.url) {
        return { available: true, archivedUrl: c.url, timestamp: c.timestamp };
    }

    return { available: false };
}