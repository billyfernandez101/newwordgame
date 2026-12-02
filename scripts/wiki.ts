/** Polite MediaWiki API access for the data-build scripts: one request at a time, backing off on 429/503. */
export const API = 'https://en.wikipedia.org/w/api.php';
export const UA = 'uttermost-data-build/0.1 (static trivia game; one-off data fetch)';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function apiGet(params: Record<string, string>): Promise<any> {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429 || res.status === 503) {
      const wait = Number(res.headers.get('retry-after')) * 1000 || 5000 * 2 ** attempt;
      console.log(`  Wikipedia asked us to slow down; waiting ${Math.round(wait / 1000)} s…`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`Wikipedia API returned ${res.status}`);
    return res.json();
  }
  throw new Error('Wikipedia kept rate-limiting; try again later');
}

/** Rendered HTML and revision of one article. */
export async function getPage(title: string): Promise<{ title: string; revid: number; html: string }> {
  const json = await apiGet({ action: 'parse', page: title, redirects: '1', prop: 'text|revid' });
  if (!json.parse) throw new Error(`No such page: ${title}`);
  return { title: json.parse.title, revid: json.parse.revid, html: json.parse.text };
}
