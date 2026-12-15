/**
 * Potion Unified Media Search Engine (Zero external dependencies)
 * Supports:
 *   - Movies & TV: TMDB API v3 (user API key or Bearer token)
 *   - Anime: AniList GraphQL (no API key required!)
 *   - Books: Google Books (if API key provided) or OpenLibrary (no key required!)
 *   - Games: RAWG API (if API key provided) or Steam Store search fallback (no key required!)
 */

async function fetchJson(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PotionNotes/1.0',
        Accept: 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function stripTags(str = '') {
  return String(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchAniList(query) {
  const gql = `
    query ($search: String) {
      Page(page: 1, perPage: 10) {
        media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
          id
          title { english romaji }
          coverImage { large extraLarge }
          description(asHtml: false)
          episodes
          seasonYear
          averageScore
          genres
        }
      }
    }
  `;
  const data = await fetchJson('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: gql, variables: { search: query } }),
  });

  const list = data?.data?.Page?.media || [];
  return list.map((m) => ({
    externalId: `anilist-${m.id}`,
    category: 'anime',
    title: m.title?.english || m.title?.romaji || 'Untitled Anime',
    subtitle: (m.genres || []).slice(0, 2).join(' · '),
    year: m.seasonYear ? String(m.seasonYear) : '',
    coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || '',
    description: stripTags(m.description || '').slice(0, 320),
    totalUnits: typeof m.episodes === 'number' ? m.episodes : 0,
    unitLabel: 'eps',
    ratingHint: m.averageScore ? Math.round((m.averageScore / 10) * 10) / 10 : undefined,
    source: 'AniList',
  }));
}

async function searchBooks(query, googleBooksKey) {
  if (googleBooksKey) {
    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
      query
    )}&maxResults=10&key=${encodeURIComponent(googleBooksKey)}`;
    const data = await fetchJson(url);
    return (data.items || []).map((item) => {
      const info = item.volumeInfo || {};
      const thumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '';
      return {
        externalId: `gbooks-${item.id}`,
        category: 'books',
        title: info.title || 'Untitled Book',
        subtitle: (info.authors || []).join(', '),
        year: (info.publishedDate || '').slice(0, 4),
        coverUrl: thumb.replace(/^http:/, 'https:'),
        description: stripTags(info.description || '').slice(0, 320),
        totalUnits: typeof info.pageCount === 'number' ? info.pageCount : 0,
        unitLabel: 'pages',
        source: 'Google Books',
      };
    });
  }

  // OpenLibrary (no API key required!)
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10`;
  const data = await fetchJson(url);
  return (data.docs || []).map((doc) => ({
    externalId: `ol-${doc.key}`,
    category: 'books',
    title: doc.title || 'Untitled Book',
    subtitle: (doc.author_name || []).slice(0, 2).join(', '),
    year: doc.first_publish_year ? String(doc.first_publish_year) : '',
    coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : '',
    description: doc.first_sentence
      ? Array.isArray(doc.first_sentence)
        ? doc.first_sentence[0]
        : doc.first_sentence
      : '',
    totalUnits: typeof doc.number_of_pages_median === 'number' ? doc.number_of_pages_median : 0,
    unitLabel: 'pages',
    source: 'OpenLibrary',
  }));
}

async function searchTmdb(query, tmdbKey) {
  if (!tmdbKey || !tmdbKey.trim()) {
    throw new Error('Add your TMDB API key in Settings → API Integrations to search Movies & TV.');
  }
  const cleanKey = tmdbKey.trim();
  const isBearer = cleanKey.length > 45;
  const url = isBearer
    ? `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(query)}&include_adult=false`
    : `https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(
        cleanKey
      )}&query=${encodeURIComponent(query)}&include_adult=false`;

  const data = await fetchJson(
    url,
    isBearer ? { headers: { Authorization: `Bearer ${cleanKey}` } } : {}
  );

  return (data.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 10)
    .map((r) => ({
      externalId: `tmdb-${r.media_type}-${r.id}`,
      category: 'movies-tv',
      title: r.title || r.name || 'Untitled',
      subtitle: r.media_type === 'tv' ? 'TV Series' : 'Movie',
      year: (r.release_date || r.first_air_date || '').slice(0, 4),
      coverUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : '',
      description: (r.overview || '').slice(0, 320),
      totalUnits: r.media_type === 'tv' ? 12 : 1,
      unitLabel: r.media_type === 'tv' ? 'eps' : 'film',
      ratingHint: typeof r.vote_average === 'number' ? Math.round(r.vote_average * 10) / 10 : undefined,
      source: 'TMDB',
    }));
}

async function searchGames(query, rawgKey) {
  if (rawgKey && rawgKey.trim()) {
    const url = `https://api.rawg.io/api/games?key=${encodeURIComponent(
      rawgKey.trim()
    )}&search=${encodeURIComponent(query)}&page_size=10`;
    const data = await fetchJson(url);
    return (data.results || []).map((g) => ({
      externalId: `rawg-${g.id}`,
      category: 'games',
      title: g.name || 'Untitled Game',
      subtitle: (g.genres || []).slice(0, 2).map((x) => x.name).join(' · '),
      year: (g.released || '').slice(0, 4),
      coverUrl: g.background_image || '',
      description: '',
      totalUnits: typeof g.playtime === 'number' && g.playtime > 0 ? g.playtime : 20,
      unitLabel: 'hrs',
      ratingHint: typeof g.rating === 'number' ? Math.round(g.rating * 2 * 10) / 10 : undefined,
      source: 'RAWG',
    }));
  }

  // Fallback: Steam Store public search API (works out-of-the-box with no key!)
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
    query
  )}&l=english&cc=US`;
  const data = await fetchJson(url);
  return (data.items || []).slice(0, 10).map((g) => ({
    externalId: `steam-${g.id}`,
    category: 'games',
    title: g.name || 'Untitled Game',
    subtitle: 'PC / Steam',
    year: '',
    coverUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/library_600x900.jpg`,
    description: '',
    totalUnits: 20,
    unitLabel: 'hrs',
    source: 'Steam',
  }));
}

export async function searchMediaCatalog({ category, query, apiKeys = {} }) {
  const q = String(query || '').trim();
  if (!q) return [];

  if (category === 'anime') return searchAniList(q);
  if (category === 'books') return searchBooks(q, apiKeys.googleBooksKey);
  if (category === 'movies-tv') return searchTmdb(q, apiKeys.tmdbKey);
  if (category === 'games') return searchGames(q, apiKeys.rawgKey);
  return [];
}
