import { SITE, ask, esc } from './_lib.js';

// Only people who said yes, and whose page has enough on it to be useful
export default async function handler(req, res) {
  try {
    const people = (await ask('rpc/listed_profiles')) ?? [];
    res.setHeader('Content-Type', 'text/xml');
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=600');
    res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${people.map((one) => `  <url><loc>${SITE}/volunteer/${esc(one.slug)}</loc><changefreq>weekly</changefreq></url>`).join('\n')}
</urlset>`);
  } catch (error) {
    console.error('Failed to generate people sitemap:', error);
    res.status(500).send('Error generating sitemap');
  }
}
