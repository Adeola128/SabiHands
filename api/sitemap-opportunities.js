import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default async function handler(req, res) {
  try {
    const { data: gigs, error } = await supabase
      .from('gigs')
      .select('id, slug, created_at, date_start, date_end')
      .eq('status', 'published');

    if (error) {
      console.error('Error fetching gigs from Supabase:', error);
      throw error;
    }

    const baseUrl = 'https://www.ralvo.com.ng';
    
    const dynamicUrls = (gigs || []).filter(gig => !(gig.date_end || gig.date_start) || new Date(gig.date_end || gig.date_start).getTime() + (gig.date_end ? 0 : 86400000) > Date.now()).map(gig => {
      const date = gig.created_at || new Date().toISOString();
      return `
  <url>
    <loc>${baseUrl}/gig/${gig.slug || gig.id}</loc>
    <lastmod>${new Date(date).toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`;
    }).join('');

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${dynamicUrls}
</urlset>`;

    res.setHeader('Content-Type', 'text/xml');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=1800');
    res.status(200).send(sitemap);
  } catch (error) {
    console.error('Failed to generate opportunities sitemap:', error);
    res.status(500).send('Error generating sitemap');
  }
}
