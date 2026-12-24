// Writes the title, description, picture and words of a page before it leaves the server.
// Google, WhatsApp and the rest don't have to run the app to know what the page is. People get the same page, and it opens faster.
import { SITE, ask, count, cut, enc, esc, inState, isId, list, ownPicture } from './_lib.js';

let shell = null;
const getShell = async (host) => {
  if (shell) return shell;
  for (const at of [host, 'www.ralvo.com.ng']) {
    const answer = await fetch(`${/^(localhost|127\.)/.test(at) ? 'http' : 'https'}://${at}/app.html`, { headers: { 'user-agent': 'Mozilla/5.0 (Ralvo page writer)' }, signal: AbortSignal.timeout(6000) }).catch(() => null);
    const text = answer?.ok ? await answer.text() : '';
    if (text.includes('id="root"')) return (shell = text);
  }
  throw new Error('The app page could not be read');
};
const day = (when) => new Date(when).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric' });
const first = (name) => name.trim().split(/\s+/)[0];
const over = (gig) => { const ends = gig.date_end || gig.date_start; return ends && new Date(ends).getTime() + (gig.date_end ? 0 : 86400000) < Date.now(); };
const crumbs = (...steps) => ({ '@type': 'BreadcrumbList', itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) });

const kinds = {
  async volunteer(id) {
    const one = await ask(`rpc/public_profile?who=${enc(id)}`);
    if (!one?.open) return null;
    if (one.slug !== id) return { to: `/volunteer/${one.slug}` };
    const path = `/volunteer/${one.slug}`;
    const work = one.work ?? [];
    const orgs = [...new Set(work.map((job) => job.org))].slice(0, 3);
    const place = inState(one.state);
    const about = [
      one.headline && `${one.headline.replace(/[.\s]+$/, '')}.`,
      work.length ? `${count(work.length, 'volunteer gig')} confirmed by ${list(orgs)}.` : `${first(one.name)} is ready for a first volunteer gig${place ? ` in ${place}` : ''}.`,
      one.skills?.length && `Good at ${list(one.skills.slice(0, 3))}.`,
    ].filter(Boolean).join(' ');
    return {
      path, fresh: true, listed: one.listed, data: one, type: 'profile',
      title: `${[one.name, [one.skills?.[0], place].filter(Boolean).join(', ')].filter(Boolean).join(': ')} | Ralvo`,
      share: `${one.name} on Ralvo`, about,
      picture: `${SITE}/api/share?who=${enc(one.slug)}&v=${work.length}-${(one.photo ?? '').slice(-12).replace(/\W/g, '')}`,
      facts: [
        { '@type': 'ProfilePage', url: SITE + path, dateCreated: one.joined, mainEntity: {
          '@type': 'Person', name: one.name, url: SITE + path, description: cut(one.about || one.headline || about, 400), ...(one.photo && { image: one.photo }), ...(one.skills?.length && { knowsAbout: one.skills }),
          ...(one.state && { address: { '@type': 'PostalAddress', addressRegion: one.state, addressCountry: 'NG' } }),
        } },
        crumbs(['People', '/people'], [one.name, path]),
      ],
      words: `<h1>${esc(one.name)}</h1><p>${esc(one.headline)}</p><p>${esc(place)}</p>${work.length ? `<h2>Confirmed work</h2><ul>${work.map((job) => `<li>${esc(job.gig)}, confirmed by ${esc(job.org)}</li>`).join('')}</ul>` : ''}${one.about ? `<h2>About ${esc(first(one.name))}</h2><p>${esc(one.about)}</p>` : ''}${one.skills?.length ? `<h2>Good at</h2><p>${esc(one.skills.join(', '))}</p>` : ''}`,
    };
  },

  async gig(id) {
    const [gig] = await ask(`gigs?${isId(id) ? 'id' : 'slug'}=eq.${enc(id)}&status=eq.published&select=id,slug,title,description,location,type,created_at,date_start,date_end,hours_required,image_url,cancelled_at,organizations!inner(id,name,slug,logo_url,verification_status)&limit=1`);
    if (!gig || gig.cancelled_at || gig.organizations.verification_status !== 'verified' || over(gig)) return null;
    const org = gig.organizations;
    const path = `/gig/${gig.slug || gig.id}`;
    const remote = /remote/i.test(gig.location || '') || gig.type === 'remote';
    const about = `Volunteer with ${org.name}${remote ? ' from anywhere' : gig.location ? ` in ${gig.location}` : ''}${gig.date_start ? ` on ${day(gig.date_start)}` : ''}. ${cut(gig.description, 150)}`;
    return {
      path, listed: true, title: `${gig.title} | ${org.name} | Ralvo`, share: `${gig.title}, with ${org.name}`, about, picture: ownPicture(gig.image_url),
      // The app adds the full job details to the page itself
      facts: [crumbs(['Volunteer opportunities', '/volunteer-opportunities/nigeria'], [gig.title, path])],
      words: `<h1>${esc(gig.title)}</h1><p>${esc(about)}</p><p>${esc(gig.description)}</p><p><a href="/organization/${esc(org.slug || org.id)}">${esc(org.name)}</a></p>`,
    };
  },

  async organization(id) {
    const [org] = await ask(`organizations?${isId(id) ? 'id' : 'slug'}=eq.${enc(id)}&select=id,name,slug,bio,location,logo_url,cover_url,org_type,verification_status&limit=1`);
    if (!org) return null;
    const path = `/organization/${org.slug || org.id}`;
    const gigs = (await ask(`gigs?organization_id=eq.${org.id}&status=eq.published&select=id,slug,title,date_start,date_end&order=created_at.desc&limit=20`)).filter((gig) => !over(gig));
    const about = `${org.bio ? `${cut(org.bio, 170)} ` : ''}${gigs.length ? `${count(gigs.length, 'open volunteer gig')} with ${org.name} on Ralvo.` : `See ${org.name} on Ralvo and follow for new volunteer gigs.`}`;
    return {
      path, listed: org.verification_status === 'verified', title: `${org.name} | Ralvo`, share: `Volunteer with ${org.name}`, about, picture: ownPicture(org.cover_url) || ownPicture(org.logo_url),
      facts: [crumbs(['Organisations', '/organizations'], [org.name, path])],
      words: `<h1>${esc(org.name)}</h1><p>${esc(org.bio)}</p>${gigs.length ? `<h2>Open gigs</h2><ul>${gigs.map((gig) => `<li><a href="/gig/${esc(gig.slug || gig.id)}">${esc(gig.title)}</a></li>`).join('')}</ul>` : ''}`,
    };
  },

  async people(_, query) {
    const found = await ask('rpc/find_people?words=');
    const narrowed = !!(query.q || query.in || query.skill);
    return {
      path: '/people', fresh: true, listed: !narrowed && found.total > 0, title: 'Find Volunteers in Nigeria | Ralvo', share: 'Find volunteers in Nigeria',
      about: 'Find volunteers in Nigeria by name, skill and state. See the work organisations confirmed, then invite them to your gig.', facts: [],
      words: `<h1>Find volunteers in Nigeria</h1><ul>${found.people.map((one) => `<li><a href="/volunteer/${esc(one.slug)}">${esc(one.name)}</a> ${esc(one.headline)}</li>`).join('')}</ul>`,
    };
  },
};

const write = (page, base) => {
  const picture = page.picture || `${SITE}/og-image.png?v=2`;
  const wide = !page.picture || page.type === 'profile';
  const head = `<title>${esc(page.title)}</title>
    <meta name="description" content="${esc(cut(page.about, 300))}">
    <link rel="canonical" href="${esc(SITE + page.path)}">${page.listed ? '' : '\n    <meta name="robots" content="noindex">'}
    <meta property="og:site_name" content="Ralvo"><meta property="og:type" content="${page.type || 'website'}"><meta property="og:url" content="${esc(SITE + page.path)}">
    <meta property="og:title" content="${esc(page.share)}"><meta property="og:description" content="${esc(cut(page.about, 200))}">
    <meta property="og:image" content="${esc(picture)}">${wide ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ''}
    <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(page.share)}"><meta name="twitter:description" content="${esc(cut(page.about, 200))}"><meta name="twitter:image" content="${esc(picture)}">`;
  const safe = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const extra = `${page.facts?.length ? `<script type="application/ld+json">${safe({ '@context': 'https://schema.org', '@graph': page.facts })}</script>` : ''}${page.data ? `<script type="application/json" id="page-data">${safe(page.data)}</script>` : ''}`;
  return base
    .replace(/ *<meta (?:property="og:|name="twitter:)[^>]*>\n?/g, '')
    .replace(/<title>[\s\S]*?<\/title>/, () => head)
    .replace('</head>', () => `${extra}</head>`)
    .replace('</body>', () => `<noscript><main>${page.words}</main></noscript></body>`);
};

export default async function handler(req, res) {
  const { kind, id = '', ...query } = req.query;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  let base;
  try {
    base = await getShell(req.headers.host);
  } catch (error) {
    console.error('Page writer:', error);
    res.setHeader('Retry-After', '30');
    return res.status(503).send('<!doctype html><meta name="viewport" content="width=device-width"><title>Ralvo</title><p style="font:18px Arial;padding:24px">Ralvo is taking a moment. <a href="">Try again</a></p>');
  }
  try {
    const page = kinds[kind] ? await kinds[kind](String(id), query) : null;
    if (page?.to) {
      res.setHeader('Cache-Control', 'no-store');
      return res.redirect(302, page.to);
    }
    if (!page) {
      // The app still opens and explains itself. The number tells Google there is nothing here.
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).send(base.replace('</head>', '<meta name="robots" content="noindex"></head>'));
    }
    // A person can close their page at any moment, so theirs is never kept
    res.setHeader('Cache-Control', page.fresh ? 'no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).send(write(page, base));
  } catch (error) {
    // The database is slow or down: people still get the app, which says so and offers another try
    console.error('Page writer:', error);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(base);
  }
}
