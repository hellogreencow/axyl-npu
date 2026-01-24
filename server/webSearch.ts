import * as cheerio from "cheerio";

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface ScrapedPage {
  url: string;
  title: string;
  content: string;
  wordCount: number;
}

export interface WebSearchResponse {
  query: string;
  results: SearchResult[];
  scrapedContent?: ScrapedPage[];
  summary?: string;
}

interface SearXNGResult {
  title: string;
  url: string;
  content?: string;
  engine?: string;
  parsed_url?: string[];
  img_src?: string;
}

interface SearXNGResponse {
  query: string;
  results: SearXNGResult[];
  number_of_results?: number;
}

const SEARXNG_INSTANCES = [
  "https://search.sapti.me",
  "https://searx.be",
  "https://search.bus-hit.me",
  "https://searx.tiekoetter.com",
  "https://search.ononoki.org",
];

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function tryInstance(instance: string, query: string, maxResults: number): Promise<SearchResult[] | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const params = new URLSearchParams({
      q: query,
      format: "json",
      categories: "general",
    });

    const response = await fetch(`${instance}/search?${params}`, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ChatAgent/1.0)",
        "Accept": "application/json",
      },
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json() as SearXNGResponse;

    if (!data.results || data.results.length === 0) {
      return null;
    }

    return data.results.slice(0, maxResults).map((result) => ({
      title: result.title || "",
      url: result.url || "",
      snippet: result.content || "",
    }));
  } catch (error) {
    console.error(`SearXNG instance ${instance} failed:`, error instanceof Error ? error.message : String(error));
    return null;
  }
}

export async function webSearch(query: string, maxResults = 5, retries = 2): Promise<SearchResult[]> {
  const customInstance = process.env.SEARXNG_URL;
  
  if (customInstance) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await delay(1000 * attempt);
      const results = await tryInstance(customInstance, query, maxResults);
      if (results && results.length > 0) return results;
    }
  }

  for (const instance of SEARXNG_INSTANCES) {
    const results = await tryInstance(instance, query, maxResults);
    if (results && results.length > 0) {
      console.log(`SearXNG search successful via ${instance}`);
      return results;
    }
    await delay(500);
  }

  console.error("All SearXNG instances failed");
  return [];
}

export async function scrapePage(url: string): Promise<ScrapedPage | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ChatAgent/1.0; +https://chat.app)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return null;
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    $("script, style, nav, header, footer, aside, iframe, noscript").remove();
    $("[class*='nav'], [class*='menu'], [class*='sidebar'], [class*='footer'], [class*='header'], [class*='ad'], [class*='cookie']").remove();
    $("[id*='nav'], [id*='menu'], [id*='sidebar'], [id*='footer'], [id*='header'], [id*='ad'], [id*='cookie']").remove();

    const title = $("title").text().trim() || $("h1").first().text().trim() || "Untitled";

    const mainContent = $("main, article, [role='main'], .content, .post, .article, #content, #main").first();
    let textContent = "";

    if (mainContent.length) {
      textContent = mainContent.text();
    } else {
      textContent = $("body").text();
    }

    textContent = textContent
      .replace(/\s+/g, " ")
      .replace(/\n\s*\n/g, "\n")
      .trim()
      .slice(0, 15000);

    const wordCount = textContent.split(/\s+/).length;

    return {
      url,
      title,
      content: textContent,
      wordCount,
    };
  } catch (error) {
    console.error(`Failed to scrape ${url}:`, error);
    return null;
  }
}

export async function searchAndScrape(
  query: string,
  maxResults = 5,
  maxScrape = 3
): Promise<WebSearchResponse> {
  const results = await webSearch(query, maxResults);

  const scrapePromises = results.slice(0, maxScrape).map((result) => scrapePage(result.url));
  const scrapedPages = await Promise.all(scrapePromises);
  const scrapedContent = scrapedPages.filter((page): page is ScrapedPage => page !== null);

  return {
    query,
    results,
    scrapedContent,
  };
}

export function buildSearchContext(response: WebSearchResponse): string {
  let context = `## Web Search Results for: "${response.query}"\n\n`;

  if (response.results.length === 0) {
    return context + "No results found.\n";
  }

  context += "### Search Results:\n";
  response.results.forEach((result, i) => {
    context += `${i + 1}. **${result.title}**\n   ${result.url}\n   ${result.snippet}\n\n`;
  });

  if (response.scrapedContent && response.scrapedContent.length > 0) {
    context += "\n### Extracted Content:\n\n";
    response.scrapedContent.forEach((page) => {
      context += `---\n**Source: ${page.title}** (${page.url})\n`;
      context += `${page.content.slice(0, 4000)}\n\n`;
    });
  }

  return context;
}
