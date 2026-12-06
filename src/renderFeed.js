/**
 * Escape XML special characters.
 * @param {unknown} value
 * @returns {string}
 */
function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Render a minimal RSS 2.0 feed for the current edition and recent archive entries.
 * @param {any} edition
 * @param {Array<any>} [archiveIndex]
 * @returns {string}
 */
export function renderFeed(edition, archiveIndex = []) {
  const username = edition.username || "KhannaSparsh0001";
  const siteUrl = `https://github.com/${encodeURIComponent(username)}/daily`;
  const pubDate = new Date(edition.generatedAt || Date.now()).toUTCString();

  const items = [
    {
      title: edition.leadStory?.headline || "Engineering Dispatch",
      link: edition.leadStory?.repoUrl || siteUrl,
      guid: `${username}-daily-${(edition.generatedAt || "").slice(0, 10)}`,
      pubDate,
      description: [
        edition.leadStory?.subhead || "",
        ...(edition.leadStory?.paragraphs || []),
      ]
        .filter(Boolean)
        .join(" "),
    },
    ...archiveIndex
      .filter((entry) => entry.date !== (edition.generatedAt || "").slice(0, 10))
      .slice(0, 10)
      .map((entry) => ({
        title: entry.headline || `Issue ${entry.date}`,
        link: siteUrl,
        guid: `${username}-daily-${entry.date}`,
        pubDate: new Date(`${entry.date}T00:00:00.000Z`).toUTCString(),
        description: `${entry.commits} commits (${entry.mode})`,
      })),
  ];

  const itemsXml = items
    .map(
      (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="false">${escapeXml(item.guid)}</guid>
      <pubDate>${escapeXml(item.pubDate)}</pubDate>
      <description>${escapeXml(item.description)}</description>
    </item>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>The Daily Commit — @${escapeXml(username)}</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>Deterministic GitHub engineering newspaper for @${escapeXml(username)}</description>
    <lastBuildDate>${escapeXml(pubDate)}</lastBuildDate>
${itemsXml}
  </channel>
</rss>
`;
}
