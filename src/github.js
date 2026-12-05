const GITHUB_API_BASE = "https://api.github.com";
const DEFAULT_USERNAME = "KhannaSparsh0001";
const DEFAULT_DAYS = 7;
const DEFAULT_MAX_DETAILED_COMMITS = 20;

/**
 * Build standard GitHub REST API headers.
 * @param {string} [token]
 * @returns {Record<string, string>}
 */
function buildHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "daily-newspaper-generator",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  return headers;
}

/**
 * Fetch JSON from GitHub REST API with clear rate-limit and empty-repo handling.
 * @param {string} url
 * @param {Record<string, string>} headers
 * @param {{ allowEmptyRepo?: boolean }} [options]
 * @returns {Promise<any>}
 */
async function fetchGitHubJson(url, headers, options = {}) {
  const response = await fetch(url, { headers });

  if (options.allowEmptyRepo && response.status === 409) {
    return [];
  }

  if (!response.ok) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    const resetEpoch = response.headers.get("x-ratelimit-reset");
    if ((response.status === 403 || response.status === 429) && remaining === "0") {
      const resetTime = resetEpoch
        ? new Date(Number(resetEpoch) * 1000).toISOString()
        : "soon";
      throw new Error(
        `GitHub API rate limit exceeded (resets at ${resetTime}). Set GITHUB_TOKEN in .env to increase the limit.`
      );
    }

    const body = await response.text().catch(() => "");
    throw new Error(
      `GitHub API error ${response.status} for ${url}: ${body.slice(0, 200)}`
    );
  }

  return response.json();
}

/**
 * Normalize a commit detail payload into the fields needed by the analyzer.
 * @param {string} repoFullName
 * @param {string} repoUrl
 * @param {any} detail
 */
function normalizeCommitDetail(repoFullName, repoUrl, detail) {
  const message = detail.commit?.message || "";
  const [headline, ...bodyLines] = message.split(/\r?\n/);

  return {
    sha: detail.sha,
    shortSha: detail.sha.slice(0, 7),
    repo: repoFullName,
    repoUrl,
    url: detail.html_url,
    authorDate: detail.commit?.author?.date || detail.commit?.committer?.date || null,
    message,
    headline: headline.trim(),
    body: bodyLines.join("\n").trim(),
    stats: {
      additions: detail.stats?.additions ?? 0,
      deletions: detail.stats?.deletions ?? 0,
      total: detail.stats?.total ?? 0,
    },
    files: (detail.files || []).map((file) => ({
      filename: file.filename,
      status: file.status,
      additions: file.additions ?? 0,
      deletions: file.deletions ?? 0,
    })),
  };
}

/**
 * Fetch recently active repositories, commits within the lookback window,
 * and detailed diff stats for the top commits.
 * @param {{
 *   username?: string,
 *   days?: number,
 *   maxDetailedCommits?: number,
 *   token?: string
 * }} [options]
 */
export async function collectGitHubData(options = {}) {
  const username = options.username || DEFAULT_USERNAME;
  const days = Number.isFinite(options.days) && options.days > 0 ? options.days : DEFAULT_DAYS;
  const maxDetailedCommits = options.maxDetailedCommits ?? DEFAULT_MAX_DETAILED_COMMITS;
  const token = options.token ?? process.env.GITHUB_TOKEN;
  const headers = buildHeaders(token);

  const now = new Date();
  const sinceDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const sinceIso = sinceDate.toISOString();

  const [profileResult, repos] = await Promise.all([
    fetchGitHubJson(`${GITHUB_API_BASE}/users/${encodeURIComponent(username)}`, headers).catch(
      () => null
    ),
    fetchGitHubJson(
      `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/repos?sort=pushed&per_page=10`,
      headers
    ),
  ]);

  const activeRepos = repos.filter((repo) => {
    if (!repo.pushed_at || repo.archived || repo.disabled) {
      return false;
    }
    return new Date(repo.pushed_at) >= sinceDate;
  });

  const candidateCommits = [];
  const verifiedRepos = [];

  for (const repo of activeRepos) {
    const owner = repo.owner?.login || username;
    const commitsUrl =
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo.name)}/commits` +
      `?author=${encodeURIComponent(username)}&since=${encodeURIComponent(sinceIso)}&per_page=20`;

    const repoCommits = await fetchGitHubJson(commitsUrl, headers, {
      allowEmptyRepo: true,
    });

    // Skip forks unless the user actually authored commits in the lookback window.
    if (repo.fork && repoCommits.length === 0) {
      continue;
    }

    verifiedRepos.push({
      name: repo.name,
      fullName: repo.full_name,
      url: repo.html_url,
      description: repo.description || "",
      language: repo.language || null,
      fork: Boolean(repo.fork),
      stars: repo.stargazers_count ?? 0,
      pushedAt: repo.pushed_at,
    });

    for (const item of repoCommits) {
      candidateCommits.push({
        sha: item.sha,
        owner,
        repoName: repo.name,
        repoFullName: repo.full_name,
        repoUrl: repo.html_url,
        date: item.commit?.author?.date || item.commit?.committer?.date || "",
      });
    }
  }

  candidateCommits.sort((a, b) => new Date(b.date) - new Date(a.date));
  const topCandidates = candidateCommits.slice(0, maxDetailedCommits);

  const detailedCommits = await Promise.all(
    topCandidates.map(async (entry) => {
      const detailUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(entry.owner)}/${encodeURIComponent(entry.repoName)}/commits/${entry.sha}`;
      const detail = await fetchGitHubJson(detailUrl, headers);
      return normalizeCommitDetail(entry.repoFullName, entry.repoUrl, detail);
    })
  );

  // Include non-fork recent repos for the Repo Exchange even if they had no push in the window.
  const exchangeRepos = repos
    .filter((repo) => !repo.fork && !repo.archived)
    .slice(0, 6)
    .map((repo) => ({
      name: repo.name,
      fullName: repo.full_name,
      url: repo.html_url,
      description: repo.description || "",
      language: repo.language || null,
      stars: repo.stargazers_count ?? 0,
      pushedAt: repo.pushed_at,
    }));

  return {
    username,
    days,
    since: sinceIso,
    fetchedAt: now.toISOString(),
    publicRepos: profileResult?.public_repos ?? repos.length,
    activeRepos: verifiedRepos,
    exchangeRepos,
    totalCommitsInWindow: candidateCommits.length,
    commits: detailedCommits,
  };
}
