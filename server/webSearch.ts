import * as cheerio from "cheerio";

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  image?: string;
  publishedTime?: string;
}

export interface ScrapedPage {
  url: string;
  title: string;
  content: string;
  wordCount: number;
  ogImage?: string;
  publishedTime?: string;
}

export interface WebSearchResponse {
  query: string;
  results: SearchResult[];
  scrapedContent?: ScrapedPage[];
  summary?: string;
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Simple cache to avoid repeated searches
const searchCache = new Map<string, { results: SearchResult[]; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Rate limiting
let lastSearchTime = 0;
const MIN_SEARCH_INTERVAL = 2000; // 2 seconds between searches

const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
];

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

async function searchDuckDuckGoHTML(query: string, maxResults: number): Promise<SearchResult[]> {
  try {
    const encodedQuery = encodeURIComponent(query);
    const url = `https://html.duckduckgo.com/html/?q=${encodedQuery}`;
    
    const response = await fetch(url, {
      headers: {
        "User-Agent": getRandomUserAgent(),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Cache-Control": "no-cache",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    
    // Check for rate limit response
    if (html.includes("detected unusual traffic") || html.includes("captcha")) {
      console.log("DuckDuckGo rate limit detected");
      return [];
    }
    
    const $ = cheerio.load(html);
    const results: SearchResult[] = [];

    $(".result").each((i, elem) => {
      if (results.length >= maxResults) return false;
      
      const titleElem = $(elem).find(".result__a");
      const snippetElem = $(elem).find(".result__snippet");
      
      const title = titleElem.text().trim();
      let resultUrl = titleElem.attr("href") || "";
      const snippet = snippetElem.text().trim();
      
      // Extract actual URL from DuckDuckGo redirect
      if (resultUrl.includes("uddg=")) {
        const match = resultUrl.match(/uddg=([^&]+)/);
        if (match) {
          resultUrl = decodeURIComponent(match[1]);
        }
      }
      
      if (title && resultUrl && !resultUrl.includes("duckduckgo.com")) {
        results.push({ title, url: resultUrl, snippet });
      }
    });

    return results;
  } catch (error) {
    console.error("DuckDuckGo HTML search failed:", error);
    return [];
  }
}

async function searchBrave(query: string, maxResults: number): Promise<SearchResult[]> {
  try {
    const encodedQuery = encodeURIComponent(query);
    const url = `https://search.brave.com/search?q=${encodedQuery}&source=web`;
    
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const results: SearchResult[] = [];

    $(".snippet").each((i, elem) => {
      if (results.length >= maxResults) return false;
      
      const titleElem = $(elem).find(".title");
      const snippetElem = $(elem).find(".snippet-description");
      const urlElem = $(elem).find("a.result-header");
      
      const title = titleElem.text().trim();
      const resultUrl = urlElem.attr("href") || "";
      const snippet = snippetElem.text().trim();
      
      if (title && resultUrl) {
        results.push({ title, url: resultUrl, snippet });
      }
    });

    return results;
  } catch (error) {
    console.error("Brave search failed:", error);
    return [];
  }
}

export async function webSearch(query: string, maxResults = 5, retries = 2): Promise<SearchResult[]> {
  const cacheKey = query.toLowerCase().trim();
  
  // Check cache first
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log(`Web search (cached): "${query}" - ${cached.results.length} results`);
    return cached.results;
  }
  
  // Rate limiting - wait if needed
  const now = Date.now();
  const timeSinceLastSearch = now - lastSearchTime;
  if (timeSinceLastSearch < MIN_SEARCH_INTERVAL) {
    await delay(MIN_SEARCH_INTERVAL - timeSinceLastSearch);
  }
  lastSearchTime = Date.now();
  
  console.log(`Web search: "${query}"`);
  
  // Try DuckDuckGo HTML first
  let results = await searchDuckDuckGoHTML(query, maxResults);
  if (results.length > 0) {
    console.log(`DuckDuckGo HTML search successful: ${results.length} results`);
    searchCache.set(cacheKey, { results, timestamp: Date.now() });
    return results;
  }
  
  await delay(1500);
  
  // Try Brave as fallback
  results = await searchBrave(query, maxResults);
  if (results.length > 0) {
    console.log(`Brave search successful: ${results.length} results`);
    searchCache.set(cacheKey, { results, timestamp: Date.now() });
    return results;
  }

  console.error("All search engines failed");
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

    const ogImage = $('meta[property="og:image"]').attr('content') || 
                    $('meta[name="twitter:image"]').attr('content') || 
                    $('meta[property="og:image:url"]').attr('content') || '';

    const publishedTime = $('meta[property="article:published_time"]').attr('content') ||
                          $('time[datetime]').first().attr('datetime') || '';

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
      ogImage: ogImage || undefined,
      publishedTime: publishedTime || undefined,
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

  for (const page of scrapedContent) {
    const result = results.find(r => r.url === page.url);
    if (result) {
      if (page.ogImage) result.image = page.ogImage;
      if (page.publishedTime) result.publishedTime = page.publishedTime;
    }
  }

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
