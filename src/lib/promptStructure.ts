export const outputStructure = `
{
    "categories": [{"name": string, "rules": string}],
    "decisions": [
        {"url": string, "action": "keep"|"move", "targetCategory": string, "reason": string}
    ]
}
`;