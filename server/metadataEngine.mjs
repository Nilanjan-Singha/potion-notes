/**
 * Potion Shared Metadata & Favicon Engine (Zero external dependencies)
 * Used by:
 *   1. Vite dev middleware (/api/metadata) & standalone server (server/metadataServer.mjs)
 *   2. Electron main process IPC (potion:fetch-metadata)
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decodeEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .trim();
}

function detectPlatform(urlObj) {
  const host = urlObj.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'x.com' || host === 'twitter.com' || host.endsWith('.twitter.com')) return 'x';
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') return 'youtube';
  if (host === 'github.com') return 'github';
  if (host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it') return 'reddit';
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram';
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) return 'linkedin';
  if (host === 'figma.com') return 'figma';
  return 'web';
}

function getFallbackFavicon(urlObj) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(urlObj.hostname)}&sz=64`;
}

function resolveUrl(base, maybeRelative) {
  if (!maybeRelative) return '';
  try {
    return new URL(maybeRelative, base).toString();
  } catch {
    return maybeRelative;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
        ...(options.headers || {}),
      },
      ...options,
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractMetaTags(html, baseUrl) {
  const meta = {};
  const metaRe = /<meta\s+[^>]*>/gi;
  let m;
  while ((m = metaRe.exec(html)) !== null) {
    const tag = m[0];
    const nameMatch = tag.match(/(?:property|name)=["']([^"']+)["']/i);
    const contentMatch = tag.match(/content=["']([^"']*)["']/i);
    if (nameMatch && contentMatch) {
      const key = nameMatch[1].toLowerCase();
      if (!meta[key]) meta[key] = decodeEntities(contentMatch[1]);
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? decodeEntities(titleMatch[1].replace(/\s+/g, ' ')) : '';

  const iconMatch = html.match(
    /<link[^>]+rel=["'][^"']*(?:apple-touch-icon|shortcut icon|icon)[^"']*["'][^>]*href=["']([^"']+)["']/i
  );
  const favicon = iconMatch ? resolveUrl(baseUrl, iconMatch[1]) : '';

  return {
    title: meta['og:title'] || meta['twitter:title'] || pageTitle,
    description: meta['og:description'] || meta['twitter:description'] || meta['description'] || '',
    image: resolveUrl(baseUrl, meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src'] || ''),
    siteName: meta['og:site_name'] || '',
    author: meta['author'] || meta['twitter:creator'] || '',
    favicon,
  };
}

async function fetchYouTubeMeta(urlObj) {
  const fullUrl = urlObj.toString();
  let videoId = urlObj.searchParams.get('v') || '';
  if (!videoId && urlObj.hostname.includes('youtu.be')) {
    videoId = urlObj.pathname.split('/').filter(Boolean)[0] || '';
  }
  if (!videoId && urlObj.pathname.includes('/shorts/')) {
    videoId = urlObj.pathname.split('/shorts/')[1]?.split('/')[0] || '';
  }

  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(fullUrl)}&format=json`
    );
    if (res.ok) {
      const data = await res.json();
      return {
        url: fullUrl,
        platform: 'youtube',
        title: data.title || 'YouTube Video',
        description: data.author_name ? `by ${data.author_name}` : '',
        author: data.author_name || '',
        image:
          data.thumbnail_url ||
          (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : ''),
        favicon: 'https://www.youtube.com/s/desktop/12d6b690/img/favicon_32x32.png',
        siteName: 'YouTube',
      };
    }
  } catch {
    // fall through
  }
  return null;
}

async function fetchGitHubMeta(urlObj) {
  const parts = urlObj.pathname.split('/').filter(Boolean);
  if (parts.length === 2) {
    const [owner, repo] = parts;
    try {
      const res = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const data = await res.json();
        return {
          url: urlObj.toString(),
          platform: 'github',
          title: `${owner} / ${repo}`,
          description: data.description || '',
          author: owner,
          image: '',
          favicon: 'https://github.githubassets.com/favicons/favicon.svg',
          siteName: 'GitHub',
          extra: {
            language: data.language || '',
            stars: typeof data.stargazers_count === 'number' ? data.stargazers_count : undefined,
          },
        };
      }
    } catch {
      // fall through
    }
  }
  return null;
}

async function fetchXMeta(urlObj) {
  const fullUrl = urlObj.toString();
  const statusMatch = urlObj.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
  if (statusMatch) {
    const [, handle, id] = statusMatch;
    try {
      const res = await fetchWithTimeout(`https://api.fxtwitter.com/${handle}/status/${id}`);
      if (res.ok) {
        const json = await res.json();
        const tw = json.tweet;
        if (tw) {
          const mediaImg =
            tw.media?.photos?.[0]?.url ||
            tw.media?.videos?.[0]?.thumbnail_url ||
            '';
          return {
            url: fullUrl,
            platform: 'x',
            title: tw.author?.name ? `${tw.author.name} (@${tw.author.screen_name})` : `@${handle}`,
            description: tw.text || '',
            author: `@${tw.author?.screen_name || handle}`,
            image: mediaImg,
            favicon: 'https://abs.twimg.com/favicons/twitter.3.ico',
            siteName: 'X',
          };
        }
      }
    } catch {
      // fallback to publish.twitter.com oEmbed
    }
  }

  try {
    const res = await fetchWithTimeout(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(fullUrl)}&omit_script=true`
    );
    if (res.ok) {
      const data = await res.json();
      const plainText = decodeEntities(
        String(data.html || '')
          .replace(/<blockquote[^>]*>/i, '')
          .replace(/<\/blockquote>/i, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
      );
      return {
        url: fullUrl,
        platform: 'x',
        title: data.author_name || 'X Post',
        description: plainText.slice(0, 280),
        author: data.author_name || '',
        image: '',
        favicon: 'https://abs.twimg.com/favicons/twitter.3.ico',
        siteName: 'X',
      };
    }
  } catch {
    // fall through
  }
  return null;
}

async function fetchRedditMeta(urlObj) {
  const fullUrl = urlObj.toString();
  try {
    const jsonUrl = `${urlObj.origin}${urlObj.pathname.replace(/\/$/, '')}.json?raw_json=1`;
    const res = await fetchWithTimeout(jsonUrl, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const post = Array.isArray(data) ? data[0]?.data?.children?.[0]?.data : null;
      if (post) {
        const previewImg =
          post.preview?.images?.[0]?.source?.url ||
          (post.thumbnail && /^https?:/.test(post.thumbnail) ? post.thumbnail : '');
        return {
          url: fullUrl,
          platform: 'reddit',
          title: post.title || 'Reddit Post',
          description: (post.selftext || '').slice(0, 220),
          author: post.subreddit_name_prefixed || `u/${post.author || ''}`,
          image: previewImg,
          favicon: 'https://www.redditstatic.com/desktop2x/img/favicon/favicon-32x32.png',
          siteName: post.subreddit_name_prefixed || 'Reddit',
        };
      }
    }
  } catch {
    // fall through
  }
  return null;
}

async function fetchSpotifyMeta(urlObj) {
  const fullUrl = urlObj.toString();
  try {
    const res = await fetchWithTimeout(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(fullUrl)}`
    );
    if (res.ok) {
      const data = await res.json();
      let author = '';
      if (data.iframe_url) {
        try {
          const embedRes = await fetchWithTimeout(data.iframe_url, {}, 3500);
          if (embedRes.ok) {
            const html = await embedRes.text();
            const artistMatch = html.match(/"artists":\s*\[(.*?)\]/);
            if (artistMatch) {
              const names = [...artistMatch[1].matchAll(/"name"\s*:\s*"([^"]+)"/g)]
                .map((m) => decodeEntities(m[1]))
                .filter(Boolean);
              if (names.length > 0) author = names.slice(0, 3).join(', ');
            }
          }
        } catch {
          // ignore embed artist lookup failure
        }
      }
      return {
        url: fullUrl,
        platform: 'web',
        title: data.title || 'Spotify',
        description: author ? `${author} · Spotify` : 'Spotify',
        author,
        image: data.thumbnail_url || '',
        favicon: 'https://open.spotifycdn.com/cdn/images/favicon32.b64ecc03.png',
        siteName: 'Spotify',
      };
    }
  } catch {
    // fall through
  }
  return null;
}

export async function fetchLinkMetadata(rawUrl) {
  let urlObj;
  try {
    urlObj = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL');
  }
  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported');
  }

  const platform = detectPlatform(urlObj);
  const hostLower = urlObj.hostname.replace(/^www\./, '').toLowerCase();

  // Platform-specific rich extractors first
  if (hostLower === 'open.spotify.com' || hostLower === 'play.spotify.com' || hostLower === 'spotify.link') {
    const sp = await fetchSpotifyMeta(urlObj);
    if (sp) return sp;
  }
  if (platform === 'youtube') {
    const yt = await fetchYouTubeMeta(urlObj);
    if (yt) return yt;
  } else if (platform === 'github') {
    const gh = await fetchGitHubMeta(urlObj);
    if (gh) return gh;
  } else if (platform === 'x') {
    const xPost = await fetchXMeta(urlObj);
    if (xPost) return xPost;
  } else if (platform === 'reddit') {
    const rd = await fetchRedditMeta(urlObj);
    if (rd) return rd;
  }

  // Generic OpenGraph + Twitter Card + Favicon scraper (covers Instagram, LinkedIn, articles, blogs)
  try {
    const res = await fetchWithTimeout(urlObj.toString());
    const contentType = res.headers.get('content-type') || '';

    // Direct image URL pasted!
    if (contentType.startsWith('image/')) {
      return {
        url: urlObj.toString(),
        platform: 'image',
        title: urlObj.pathname.split('/').pop() || 'Image',
        description: '',
        author: '',
        image: urlObj.toString(),
        favicon: getFallbackFavicon(urlObj),
        siteName: urlObj.hostname.replace(/^www\./, ''),
      };
    }

    const html = (await res.text()).slice(0, 120000);
    const extracted = extractMetaTags(html, urlObj.toString());
    const hostLabel = urlObj.hostname.replace(/^www\./, '');

    return {
      url: urlObj.toString(),
      platform,
      title: extracted.title || hostLabel,
      description: extracted.description || '',
      author: extracted.author || '',
      image: extracted.image || '',
      favicon: extracted.favicon || getFallbackFavicon(urlObj),
      siteName: extracted.siteName || hostLabel,
    };
  } catch {
    const hostLabel = urlObj.hostname.replace(/^www\./, '');
    return {
      url: urlObj.toString(),
      platform,
      title: hostLabel,
      description: urlObj.pathname !== '/' ? urlObj.pathname : '',
      author: '',
      image: '',
      favicon: getFallbackFavicon(urlObj),
      siteName: hostLabel,
    };
  }
}

/**
 * Extracts a clean, distraction-free reading version of a web article
 * including headings (h1-h4), paragraphs, images + captions, code blocks,
 * blockquotes, and lists in exact document order.
 */
export async function fetchArticleContent(rawUrl) {
  let urlObj;
  try {
    urlObj = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL');
  }
  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported');
  }

  const res = await fetchWithTimeout(urlObj.toString(), {}, 12000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = (await res.text()).slice(0, 2500000);
  const meta = extractMetaTags(html, urlObj.toString());

  // Prefer <article>, then <main>, then <body>
  const articleMatch =
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
    html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

  let bodyHtml = articleMatch ? articleMatch[1] : html;

  // Strip non-content elements, duplicate light Shiki code blocks, and built-in TOC lists
  bodyHtml = bodyHtml
    .replace(/<(script|style|noscript|svg|nav|footer|aside|form|iframe)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<ul[^>]*id=["']toc-list["'][^>]*>[\s\S]*?<\/ul>/gi, ' ')
    .replace(/<pre[^>]*class=["'][^"']*github-light[^"']*["'][^>]*>[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const blocks = [];
  let lastCodeText = '';
  let lastImgSrc = '';

  // Match top-level structural elements in exact document order
  // Use \b / (?:\s[^>]*)?> so <p> never swallows <picture>
  const tokenRe =
    /<pre(?:\s[^>]*)?>[\s\S]*?<\/pre>|<figure(?:\s[^>]*)?>[\s\S]*?<\/figure>|<blockquote(?:\s[^>]*)?>[\s\S]*?<\/blockquote>|<(ul|ol)(?:\s[^>]*)?>[\s\S]*?<\/\1>|<(h[1-4])(?:\s[^>]*)?>[\s\S]*?<\/\2>|<p(?:\s[^>]*)?>[\s\S]*?<\/p>|<img(?:"[^"]*"|'[^']*'|[^'">])*>/gi;

  const extractCleanCaption = (imgTag, figHtml = '') => {
    const capEl = figHtml.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
    if (capEl) {
      return decodeEntities(capEl[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
    }
    const dataCap = imgTag.match(/data-caption="([^"]*)"/i);
    if (dataCap && dataCap[1]) {
      return decodeEntities(
        decodeEntities(dataCap[1])
          .replace(/<svg[\s\S]*?<\/svg>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
      ).trim();
    }
    const altMatch = imgTag.match(/alt="([^"]*)"/i);
    if (altMatch && altMatch[1] && altMatch[1] !== 'None' && altMatch[1] !== 'Post cover image') {
      return decodeEntities(altMatch[1]).trim();
    }
    return '';
  };

  let m;
  while ((m = tokenRe.exec(bodyHtml)) !== null && blocks.length < 1500) {
    const raw = m[0];
    const lower = raw.slice(0, 16).toLowerCase();

    // 1. Code block (<pre>)
    if (lower.startsWith('<pre')) {
      const langMatch = raw.match(/language-([a-z0-9_+-]+)/i);
      const codeInner = raw
        .replace(/<\/span>\s*<span[^>]*class=["'][^"']*line[^"']*["'][^>]*>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '');
      const codeText = decodeEntities(codeInner).replace(/^\n+|\n+$/g, '');
      if (!codeText || codeText === lastCodeText) continue;
      lastCodeText = codeText;
      blocks.push({
        id: `b-${blocks.length}`,
        tag: 'code',
        text: codeText,
        language: langMatch ? langMatch[1] : '',
      });
      continue;
    }

    // 2. Figure (<figure> with image + optional caption)
    if (lower.startsWith('<figure')) {
      const imgMatch = raw.match(/<img(?:"[^"]*"|'[^']*'|[^'">])*>/i);
      if (!imgMatch) continue;
      const imgTag = imgMatch[0];
      if (/rounded-full|avatar/i.test(imgTag)) continue;
      const srcMatch =
        imgTag.match(/src=["']([^"']+)["']/i) ||
        imgTag.match(/data-src=["']([^"']+)["']/i) ||
        imgTag.match(/data-zoom-src=["']([^"']+)["']/i);
      if (!srcMatch) continue;
      const absSrc = resolveUrl(urlObj.toString(), decodeEntities(srcMatch[1]));
      if (!absSrc || absSrc === lastImgSrc) continue;
      lastImgSrc = absSrc;
      const caption = extractCleanCaption(imgTag, raw);
      blocks.push({
        id: `b-${blocks.length}`,
        tag: 'image',
        text: caption,
        src: absSrc,
        caption,
      });
      continue;
    }

    // 3. Standalone <img>
    if (lower.startsWith('<img')) {
      if (/rounded-full|avatar|w-8|w-10|w-12|h-8|h-10|h-12/i.test(raw)) continue;
      const srcMatch =
        raw.match(/src=["']([^"']+)["']/i) ||
        raw.match(/data-src=["']([^"']+)["']/i) ||
        raw.match(/data-zoom-src=["']([^"']+)["']/i);
      if (!srcMatch) continue;
      const absSrc = resolveUrl(urlObj.toString(), decodeEntities(srcMatch[1]));
      if (!absSrc || absSrc === lastImgSrc || /favicon|icon/i.test(absSrc)) continue;
      lastImgSrc = absSrc;
      const caption = extractCleanCaption(raw);
      blocks.push({
        id: `b-${blocks.length}`,
        tag: 'image',
        text: caption,
        src: absSrc,
        caption,
      });
      continue;
    }

    // 4. Blockquote
    if (lower.startsWith('<blockquote')) {
      const text = decodeEntities(raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
      if (text.length < 4) continue;
      blocks.push({ id: `b-${blocks.length}`, tag: 'quote', text });
      continue;
    }

    // 5. Lists (<ul> / <ol>)
    if (lower.startsWith('<ul') || lower.startsWith('<ol')) {
      const ordered = lower.startsWith('<ol');
      const items = [];
      const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let li;
      while ((li = liRe.exec(raw)) !== null) {
        const text = decodeEntities(li[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
        if (text) items.push(text);
      }
      if (items.length === 0) continue;
      blocks.push({
        id: `b-${blocks.length}`,
        tag: 'list',
        text: items.join(' • '),
        items,
        ordered,
      });
      continue;
    }

    // 6. Headings (h1-h4)
    if (/^<h[1-4]\b/i.test(raw)) {
      const lvl = raw[2];
      const text = decodeEntities(raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
      if (!text || /^contents$/i.test(text)) continue;
      // Skip duplicate title H1 at very start
      if (lvl === '1' && blocks.length <= 1 && meta.title && text.toLowerCase() === meta.title.toLowerCase()) {
        continue;
      }
      blocks.push({
        id: `b-${blocks.length}`,
        tag: `h${lvl}`,
        text,
      });
      continue;
    }

    // 7. Paragraphs (<p>)
    if (lower.startsWith('<p')) {
      const text = decodeEntities(raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
      if (text.length < 4) continue;
      blocks.push({ id: `b-${blocks.length}`, tag: 'p', text });
    }
  }

  const hostLabel = urlObj.hostname.replace(/^www\./, '');
  const h1Fallback = blocks.find((b) => b.tag === 'h1')?.text;
  return {
    url: urlObj.toString(),
    title: meta.title || h1Fallback || hostLabel,
    author: meta.author || '',
    siteName: meta.siteName || hostLabel,
    favicon: meta.favicon || getFallbackFavicon(urlObj),
    blocks:
      blocks.length > 0
        ? blocks
        : [
            {
              id: 'b-0',
              tag: 'p',
              text: meta.description || 'Could not extract readable text from this page.',
            },
          ],
  };
}
