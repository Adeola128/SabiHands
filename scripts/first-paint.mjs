// Runs after `vite build`. It makes two pages out of one:
//   app.html    what every address gets: the opening door, plus a head start on the files that address needs
//   index.html  only for the front page: the real Home, already written
import { build } from 'vite';
import { readFile, rm, writeFile } from 'node:fs/promises';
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
  const { home } = await import(pathToFileURL(path.join(tmp, 'prerender.js')).href);
  const words = home();
  if (!words.includes('<h1')) throw new Error('Home came out empty');
  const start = shell.indexOf('<div id="root">');
  const end = shell.indexOf('</div>\n    </div>', start) + '</div>\n    </div>'.length;
  if (start < 0 || end < start) throw new Error('The root element moved. Update scripts/first-paint.mjs.');
  await writeFile(path.join(out, 'index.html'), `${shell.slice(0, start)}<div id="root">${words}</div>${shell.slice(end)}`);
  await rm(tmp, { recursive: true, force: true });
  console.log(`Front page written ahead (${Math.round(words.length / 1024)} KB)`);
} catch (error) {
  console.warn('Front page not written ahead:', error.message);
}
await rm(path.join(out, '.vite'), { recursive: true, force: true });
