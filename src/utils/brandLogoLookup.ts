/**
 * Hybrid Brand Logo Lookup for Subscriptions & Services.
 * 1. Instant curated matches with real full-color brand logos (`logos:` or official brand hex)
 * 2. Live Iconify (`logos:` full-color) + Simple Icons CDN (`cdn.simpleicons.org/<slug>` in official brand color!)
 * 3. High-res 128px domain favicon fallback for 100% coverage (including regional services)
 */

export interface BrandLogoResult {
  id: string;
  name: string;
  logoUrl: string;
  domain?: string;
}

const CURATED_BRANDS: Array<{ name: string; domain: string; iconify?: string; hex?: string }> = [
  { name: 'Netflix', domain: 'netflix.com', iconify: 'logos:netflix-icon' },
  { name: 'Spotify', domain: 'spotify.com', iconify: 'logos:spotify-icon' },
  { name: 'YouTube Premium', domain: 'youtube.com', iconify: 'logos:youtube-icon' },
  { name: 'Amazon Prime', domain: 'primevideo.com', iconify: 'simple-icons:amazonprime', hex: '00A8E1' },
  { name: 'JioHotstar / Disney+', domain: 'hotstar.com' },
  { name: 'Apple Music', domain: 'music.apple.com', iconify: 'simple-icons:applemusic', hex: 'FA243C' },
  { name: 'Apple TV+', domain: 'tv.apple.com', iconify: 'simple-icons:appletv', hex: 'E2E8F0' },
  { name: 'iCloud+', domain: 'icloud.com', iconify: 'simple-icons:icloud', hex: '3693F3' },
  { name: 'ChatGPT', domain: 'chatgpt.com', iconify: 'simple-icons:openai', hex: '10A37F' },
  { name: 'Claude', domain: 'claude.ai', iconify: 'simple-icons:anthropic', hex: 'D97757' },
  { name: 'Google Gemini', domain: 'gemini.google.com', iconify: 'simple-icons:googlegemini', hex: '8E75B2' },
  { name: 'Google Antigravity', domain: 'antigravity.google' },
  { name: 'Perplexity', domain: 'perplexity.ai', iconify: 'simple-icons:perplexity', hex: '20B2AA' },
  { name: 'Cursor', domain: 'cursor.com' },
  { name: 'Windsurf', domain: 'windsurf.com' },
  { name: 'OpenRouter', domain: 'openrouter.ai' },
  { name: 'ElevenLabs', domain: 'elevenlabs.io', iconify: 'simple-icons:elevenlabs', hex: 'E2E8F0' },
  { name: 'Midjourney', domain: 'midjourney.com' },
  { name: 'Replit', domain: 'replit.com', iconify: 'simple-icons:replit', hex: 'F26207' },
  { name: 'Bolt.new', domain: 'bolt.new' },
  { name: 'Lovable', domain: 'lovable.dev' },
  { name: 'v0', domain: 'v0.dev', iconify: 'simple-icons:vercel', hex: 'E2E8F0' },
  { name: 'GitHub Copilot', domain: 'github.com', iconify: 'simple-icons:githubcopilot', hex: '60A5FA' },
  { name: 'Notion', domain: 'notion.so', iconify: 'logos:notion-icon' },
  { name: 'Figma', domain: 'figma.com', iconify: 'logos:figma' },
  { name: 'Framer', domain: 'framer.com', iconify: 'simple-icons:framer', hex: '0055FF' },
  { name: 'Webflow', domain: 'webflow.com', iconify: 'simple-icons:webflow', hex: '146EF5' },
  { name: 'Canva', domain: 'canva.com', iconify: 'simple-icons:canva', hex: '00C4CC' },
  { name: 'Adobe Creative Cloud', domain: 'adobe.com' },
  { name: 'Linear', domain: 'linear.app', iconify: 'logos:linear-icon' },
  { name: 'Raycast', domain: 'raycast.com', iconify: 'simple-icons:raycast', hex: 'FF6363' },
  { name: 'Obsidian', domain: 'obsidian.md', iconify: 'logos:obsidian-icon' },
  { name: 'Grammarly', domain: 'grammarly.com', iconify: 'simple-icons:grammarly', hex: '15C39A' },
  { name: 'Readwise', domain: 'readwise.io' },
  { name: 'Todoist', domain: 'todoist.com', iconify: 'simple-icons:todoist', hex: 'E44332' },
  { name: 'TickTick', domain: 'ticktick.com', iconify: 'simple-icons:ticktick', hex: '4772FA' },
  { name: 'Google One', domain: 'one.google.com', iconify: 'logos:google-icon' },
  { name: 'Microsoft 365', domain: 'microsoft.com', iconify: 'logos:microsoft-icon' },
  { name: 'Dropbox', domain: 'dropbox.com', iconify: 'logos:dropbox' },
  { name: '1Password', domain: '1password.com', iconify: 'simple-icons:1password', hex: '0094F5' },
  { name: 'Proton', domain: 'proton.me', iconify: 'simple-icons:proton', hex: '6D4AFF' },
  { name: 'Crunchyroll', domain: 'crunchyroll.com', iconify: 'simple-icons:crunchyroll', hex: 'F47521' },
  { name: 'Max (HBO)', domain: 'max.com' },
  { name: 'SonyLIV', domain: 'sonyliv.com' },
  { name: 'ZEE5', domain: 'zee5.com' },
  { name: 'Twitch', domain: 'twitch.tv', iconify: 'logos:twitch' },
  { name: 'Xbox Game Pass', domain: 'xbox.com', iconify: 'simple-icons:xbox', hex: '107C10' },
  { name: 'PlayStation Plus', domain: 'playstation.com', iconify: 'simple-icons:playstation', hex: '0070D1' },
  { name: 'Nintendo Switch Online', domain: 'nintendo.com', iconify: 'simple-icons:nintendoswitch', hex: 'E60012' },
  { name: 'Discord Nitro', domain: 'discord.com', iconify: 'logos:discord-icon' },
  { name: 'Vercel', domain: 'vercel.com', iconify: 'simple-icons:vercel', hex: 'E2E8F0' },
  { name: 'Netlify', domain: 'netlify.com', iconify: 'logos:netlify-icon' },
  { name: 'Railway', domain: 'railway.app', iconify: 'simple-icons:railway', hex: 'C084FC' },
  { name: 'Render', domain: 'render.com', iconify: 'simple-icons:render', hex: '46E3B7' },
  { name: 'DigitalOcean', domain: 'digitalocean.com', iconify: 'logos:digital-ocean-icon' },
  { name: 'Supabase', domain: 'supabase.com', iconify: 'logos:supabase-icon' },
  { name: 'Cloudflare', domain: 'cloudflare.com', iconify: 'logos:cloudflare-icon' },
  { name: 'JetBrains', domain: 'jetbrains.com', iconify: 'logos:jetbrains-icon' },
  { name: 'SoundCloud', domain: 'soundcloud.com', iconify: 'simple-icons:soundcloud', hex: 'FF5500' },
  { name: 'Tidal', domain: 'tidal.com', iconify: 'simple-icons:tidal', hex: '38BDF8' },
  { name: 'Audible', domain: 'audible.com', iconify: 'simple-icons:audible', hex: 'F8991C' },
  { name: 'Duolingo', domain: 'duolingo.com', iconify: 'simple-icons:duolingo', hex: '58CC02' },
  { name: 'Strava', domain: 'strava.com', iconify: 'simple-icons:strava', hex: 'FC4C02' },
  { name: 'Headspace', domain: 'headspace.com', iconify: 'simple-icons:headspace', hex: 'F47D31' },
  { name: 'LinkedIn Premium', domain: 'linkedin.com', iconify: 'logos:linkedin-icon' },
  { name: 'X Premium', domain: 'x.com', iconify: 'simple-icons:x', hex: 'E2E8F0' },
  { name: 'Substack', domain: 'substack.com', iconify: 'simple-icons:substack', hex: 'FF6719' },
  { name: 'Patreon', domain: 'patreon.com', iconify: 'simple-icons:patreon', hex: 'FF424D' },
  { name: 'Medium', domain: 'medium.com', iconify: 'simple-icons:medium', hex: 'E2E8F0' },
  { name: 'Swiggy One', domain: 'swiggy.com' },
  { name: 'Zomato Gold', domain: 'zomato.com' },
  { name: 'Uber One', domain: 'uber.com', iconify: 'simple-icons:uber', hex: 'E2E8F0' },
  { name: 'Slack', domain: 'slack.com', iconify: 'logos:slack-icon' },
  { name: 'Zoom', domain: 'zoom.us', iconify: 'simple-icons:zoom', hex: '0B5CFF' },
  { name: 'NordVPN', domain: 'nordvpn.com', iconify: 'simple-icons:nordvpn', hex: '4687FF' },
];

export function domainFaviconUrl(domainOrUrl: string): string {
  const clean = domainOrUrl.trim();
  if (!clean) return '';
  let host = clean;
  try {
    host = new URL(/^https?:\/\//i.test(clean) ? clean : `https://${clean}`).hostname;
  } catch {
    host = clean.replace(/^https?:\/\//i, '').split('/')[0];
  }
  host = host.replace(/^www\./i, '');
  if (!host.includes('.')) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
}

export function iconifySvgUrl(iconId: string, hexColor?: string): string {
  const [prefix, name] = iconId.split(':');
  if (!prefix || !name) return '';
  if (prefix === 'simple-icons') {
    if (hexColor) {
      return `https://api.iconify.design/${prefix}/${name}.svg?color=%23${hexColor.replace(/^#/, '')}`;
    }
    // cdn.simpleicons.org automatically renders each brand in its official brand color!
    return `https://cdn.simpleicons.org/${encodeURIComponent(name)}`;
  }
  return `https://api.iconify.design/${prefix}/${name}.svg`;
}

export function getPopularSubscriptionBrands(): BrandLogoResult[] {
  return CURATED_BRANDS.slice(0, 10).map((b) => ({
    id: `cur_${b.domain}`,
    name: b.name,
    domain: b.domain,
    logoUrl: b.iconify ? iconifySvgUrl(b.iconify, b.hex) : domainFaviconUrl(b.domain),
  }));
}

export function getAllSubscriptionBrands(): BrandLogoResult[] {
  return CURATED_BRANDS.map((b) => ({
    id: `cur_${b.domain}`,
    name: b.name,
    domain: b.domain,
    logoUrl: b.iconify ? iconifySvgUrl(b.iconify, b.hex) : domainFaviconUrl(b.domain),
  }));
}

export function resolveFallbackBrandLogo(serviceName: string, url?: string): string | undefined {
  if (url && /^https?:\/\//i.test(url.trim())) {
    const fav = domainFaviconUrl(url);
    if (fav) return fav;
  }
  const q = serviceName.trim().toLowerCase();
  if (!q) return undefined;
  const hit = CURATED_BRANDS.find(
    (b) => b.name.toLowerCase().includes(q) || q.includes(b.name.toLowerCase().split(' ')[0])
  );
  if (hit) {
    return hit.iconify ? iconifySvgUrl(hit.iconify, hit.hex) : domainFaviconUrl(hit.domain);
  }
  if (q.includes('.')) {
    return domainFaviconUrl(q);
  }
  const guessedDomain = `${q.replace(/[^a-z0-9]/g, '')}.com`;
  return domainFaviconUrl(guessedDomain);
}

export async function searchBrandLogos(query: string): Promise<BrandLogoResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) return getPopularSubscriptionBrands();

  const results: BrandLogoResult[] = [];
  const seen = new Set<string>();

  // 1. Instant curated matches with real brand colors
  for (const b of CURATED_BRANDS) {
    if (b.name.toLowerCase().includes(q) || b.domain.toLowerCase().includes(q)) {
      const logoUrl = b.iconify ? iconifySvgUrl(b.iconify, b.hex) : domainFaviconUrl(b.domain);
      if (logoUrl && !seen.has(logoUrl)) {
        seen.add(logoUrl);
        results.push({ id: `cur_${b.domain}`, name: b.name, domain: b.domain, logoUrl });
      }
    }
  }

  // 2. Live Iconify search (`logos` full-color + `simple-icons` in official brand colors via cdn.simpleicons.org)
  try {
    const resp = await fetch(
      `https://api.iconify.design/search?query=${encodeURIComponent(q)}&prefixes=logos,simple-icons&limit=8`
    );
    if (resp.ok) {
      const data = (await resp.json()) as { icons?: string[] };
      for (const iconId of data.icons || []) {
        const logoUrl = iconifySvgUrl(iconId);
        if (!logoUrl || seen.has(logoUrl)) continue;
        seen.add(logoUrl);
        const rawName = (iconId.split(':')[1] || iconId)
          .replace(/-icon$/i, '')
          .replace(/-/g, ' ');
        const pretty = rawName.replace(/\b\w/g, (c) => c.toUpperCase());
        results.push({ id: `ico_${iconId}`, name: pretty, logoUrl });
        if (results.length >= 10) break;
      }
    }
  } catch {
    // Offline — curated + domain fallback still work cleanly
  }

  // 3. Domain favicon fallback so 100% of services (including regional apps) get a full-color logo
  const cleanDomain = q.includes('.') ? q : `${q.replace(/[^a-z0-9]/g, '')}.com`;
  const favUrl = domainFaviconUrl(cleanDomain);
  if (favUrl && !seen.has(favUrl) && cleanDomain.length >= 5) {
    results.push({
      id: `dom_${cleanDomain}`,
      name: query.trim(),
      domain: cleanDomain,
      logoUrl: favUrl,
    });
  }

  return results.slice(0, 10);
}
