// Runs after `vite build`. It makes many pages out of one:
//   app.html    what every address gets: the opening door, plus a head start on the files that address needs
//   index.html  only for the front page: the real Home, already written
//   written/    one file for each public page: the same opening door, with the page's own title and words behind it for
//               search engines and AI assistants, which often don't run code
import { build } from 'vite';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const out = path.resolve(process.argv[2] ?? 'dist');
const shell = await readFile(path.join(out, 'index.html'), 'utf8');
const manifest = JSON.parse(await readFile(path.join(out, '.vite/manifest.json'), 'utf8'));

// Which files each part of the app needs, so the phone can ask for them all at once instead of one after another
const needs = (...sources) => {
  const files = new Set();
  const add = (key) => {
    const one = manifest[key];
    if (!one || files.has(`/${one.file}`)) return;
    files.add(`/${one.file}`);
    (one.css ?? []).forEach((css) => files.add(`/${css}`));
    (one.imports ?? []).forEach(add);
  };
  sources.forEach((source) => {
    if (!manifest[source]) throw new Error(`${source} is not in the build. Update scripts/first-paint.mjs.`);
    add(source);
  });
  return [...files].filter((file) => !shell.includes(file));
};
const frame = 'src/layouts/DashboardLayout.tsx';
const starts = [
  ['^/dashboard/volunteer/?$', needs(frame, 'src/pages/volunteer/VolunteerDashboard.tsx')],
  ['^/dashboard/volunteer/gigs/?$', needs(frame, 'src/pages/volunteer/BrowseGigs.tsx')],
  ['^/dashboard/volunteer/my-gigs/[^/]+$', needs(frame, 'src/pages/volunteer/GigPage.tsx')],
  ['^/dashboard/org/?$', needs(frame, 'src/pages/organization/OrgDashboard.tsx')],
  ['^/dashboard/', needs(frame)],
  ['^/login', needs('src/pages/auth/Login.tsx')],
  ['^/signup', needs('src/pages/auth/Signup.tsx')],
  ['^/volunteer/', needs('src/layouts/MinimalProfileLayout.tsx', 'src/pages/public/PublicVolunteerProfile.tsx')],
  ['^/gig/', needs('src/layouts/MinimalProfileLayout.tsx', 'src/pages/public/PublicGigDetail.tsx')],
];
const head = `<script>(function(s,p){for(var i=0;i<s.length;i++)if(new RegExp(s[i][0]).test(p)){s[i][1].forEach(function(f){var l=document.createElement('link');l.crossOrigin='';l.rel=/css$/.test(f)?'stylesheet':'modulepreload';l.href=f;document.head.appendChild(l)});return}})(${JSON.stringify(starts)},location.pathname)</script>`;
// Shake hands with the database early: the page's own data is the last thing people wait for
const database = process.env.VITE_SUPABASE_URL ? `\n    <link rel="preconnect" href="${new URL(process.env.VITE_SUPABASE_URL).origin}" crossorigin>` : '';
await writeFile(path.join(out, 'app.html'), shell
  // First in line, before the styles, which would hold it up
  .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />${database}\n    ${head}`)
  // These belong to the front page. Left here, every page would tell Google it is the front page
  .replace(/ *<(?:link rel="canonical"|meta name="description"|meta property="og:url")[^>]*>\n/g, '')
  // The door has no words, so the font can wait its turn behind the code
  .replace(/ *<link rel="preload"[^>]*as="font"[^>]*>\n/, ''));

// If Home can't be drawn here, the front page simply opens with the door, as every other page does
try {
  const tmp = path.resolve('node_modules/.first-paint');
  await build({ logLevel: 'error', build: { ssr: 'src/prerender.tsx', outDir: tmp, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { manualChunks: undefined } } }, ssr: { noExternal: true } });
  const { home, draw, paths } = await import(pathToFileURL(path.join(tmp, 'prerender.js')).href);
  const words = home();
  if (!words.includes('<h1')) throw new Error('Home came out empty');
  const start = shell.indexOf('<div id="root">');
  const end = shell.indexOf('</div>\n    </div>', start) + '</div>\n    </div>'.length;
  if (start < 0 || end < start) throw new Error('The root element moved. Update scripts/first-paint.mjs.');
  await writeFile(path.join(out, 'index.html'), `${shell.slice(0, start)}<div id="root">${words}</div>${shell.slice(end)}`);
  const routes = JSON.parse(await readFile('vercel.json', 'utf8')).rewrites;
  const app = await readFile(path.join(out, 'app.html'), 'utf8');
  await mkdir(path.join(out, 'written'), { recursive: true });
  for (const at of paths) {
    const file = `written/${at.slice(1).replaceAll('/', '--')}.html`;
    if (!routes.some((one) => one.source === at && one.destination === `/${file}`)) throw new Error(`${at} has no line in vercel.json`);
    // If a page can't be drawn, it opens with the door and nothing behind it, as it did before
    await writeFile(path.join(out, file), app);
    try {
    const head = [];
    const page = draw(at)
      .replace(/<title>[\s\S]*?<\/title>|<script type="application\/ld\+json"[\s\S]*?<\/script>|<(?:meta|link) [^>]*>/g, (tag) => { if (!/rel="preload"/.test(tag)) head.push(tag); return ''; })
      // Behind the door, nobody sees them, so nobody's data pays for them
      .replace(/<svg[\s\S]*?<\/svg>|<img [^>]*>/g, '');
    const title = head.find((tag) => tag.startsWith('<title')) ?? '';
    const about = head.find((tag) => /name="description"/.test(tag))?.match(/content="([^"]*)"/)?.[1] ?? '';
    if (!page.includes('<h1') || !title || !about || !head.some((tag) => tag.includes(`href="https://www.ralvo.com.ng${at}"`))) throw new Error(`${at} is missing its heading, title, description or address`);
    const name = title.replace(/<[^>]+>/g, '');
    const share = `<meta property="og:url" content="https://www.ralvo.com.ng${at}" /><meta property="og:title" content="${name.replaceAll('"', '&quot;')}" /><meta property="og:description" content="${about}" /><meta name="twitter:title" content="${name.replaceAll('"', '&quot;')}" /><meta name="twitter:description" content="${about}" />`;
    await writeFile(path.join(out, file), app
      .replace(/ *<meta (?:property="og:(?:title|description|url)"|name="twitter:(?:title|description)"|name="keywords")[^>]*>\n?/g, '')
      .replace(/<title>[\s\S]*?<\/title>/, () => `${head.join('\n    ')}\n    ${share}`)
      .replace('</div>\n    </div>', () => `</div>\n      <div class="words">${page}</div>\n    </div>`));
    } catch (error) { console.warn('Not written ahead:', error.message); }
  }
  console.log(`${paths.length} public pages written ahead`);
  await rm(tmp, { recursive: true, force: true });
  console.log(`Front page written ahead (${Math.round(words.length / 1024)} KB)`);
} catch (error) {
  console.warn('Front page not written ahead:', error.message);
}
await rm(path.join(out, '.vite'), { recursive: true, force: true });
