import OpenAI from "openai";
import { outputStructure } from "./promptStructure";

const baseURL = process.env.BASE_URL || undefined;
export const llm = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL
});

export async function categorize(items: Array<{url: string; title?: string; snippet?: string; currentPath?: string[]}>) {
    const sys = `You reorganize browser bookmarks.
        Return strict JSON:
        ${outputStructure}
        Use currentPath as a prior and only move if a better category clearly fits.`;

    const res = await llm.chat.completions.create({
        model: process.env.MODEL || "gpt-4o-mini",
        messages: [
        { role: "system", content: sys },
        { role: "user", content: JSON.stringify(items, null, 2) }
        ],
        temperature: 0.2
    });

    const text = res.choices[0]?.message?.content || "{}";
    return JSON.parse(text);
}