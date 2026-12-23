import React, { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation } from 'react-router-dom';
import { findCertificate } from '../lib/certificates';
import type { VerifiedCertificate } from '../lib/certificates';
import { getLatestGigs, gigDay, gigTime, isRemote } from '../lib/publicGigs';
import type { PublicGig } from '../lib/publicGigs';
import { img, prefersLessMotion, useSeen } from '../redesign/helpers';
import { Arrow, Tick } from '../redesign/parts';
import './Home.css'; // Shared: other pages still use some of these classes
import '../redesign/base.css';
import '../redesign/landing.css';

// ── Gigs ────────────────────────────────────────────────────────────────────

type Filter = 'all' | 'person' | 'remote';

// Shown when a gig has no picture of its own
const SPARE_PHOTOS = [
  { src: img('health'), alt: '' },
  { src: img('laptop'), alt: '' },
  { src: img('kids'), alt: '' },
];
const OLD_DEFAULT_COVER = '/images/hero_illustration.png';

const Gigs: React.FC = () => {
  const [gigs, setGigs] = useState<PublicGig[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    let open = true;
    getLatestGigs()
      .then((found) => open && setGigs(found))
      .catch((error) => {
        console.error('Could not load gigs', error);
        if (open) setFailed(true);
      });
    return () => {
      open = false;
    };
  }, []);

  const all = gigs ?? [];
  const remote = all.filter(isRemote).length;
  const person = all.length - remote;
  const shown = all.filter((gig) => filter === 'all' || (filter === 'remote') === isRemote(gig));
  const filters: [Filter, string][] = [
    ['all', `All ${all.length}`],
    ['person', `In person ${person}`],
    ['remote', `Remote ${remote}`],
  ];

  return (
    <section className="r-sec" id="gigs" style={{ background: '#EFFFF7' }}>
      <div className="r-in">
        <div className="r-hd">
          <div>
            <h2>Pick a gig.</h2>
            <p className="r-lead">See the task, the hours and the place before you apply.</p>
          </div>
          {remote > 0 && person > 0 && (
            <div className="r-fl" role="group" aria-label="Filter gigs">
              {filters.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {!gigs && !failed && (
          <div className="r-gg" aria-busy="true" aria-label="Loading gigs">
            <span className="r-gig r-big r-wait" />
            <span className="r-gig r-wait" />
            <span className="r-gig r-wait" />
          </div>
        )}

        {(failed || gigs?.length === 0) && (
          <div className="r-none">
            <div>
              <h3>{failed ? 'We couldn’t load the gigs.' : 'No open gigs today.'}</h3>
              <p>
                {failed
                  ? 'Check your connection and refresh the page, or join now and look again later.'
                  : 'Join free and tell us what you care about, so you’re ready when the next one opens.'}
              </p>
            </div>
            <Link className="r-bt r-mt" to="/signup?role=volunteer">
              Join as a volunteer
            </Link>
          </div>
        )}

        {all.length > 0 && (
          <>
            <div className={`r-gg${shown.length < 3 ? ' r-solo' : ''}`}>
              {shown.map((gig, i) => {
                const own = gig.image_url && gig.image_url !== OLD_DEFAULT_COVER;
                const photo = own ? { src: gig.image_url!, alt: '' } : SPARE_PHOTOS[i % SPARE_PHOTOS.length];
                const org = gig.organizations?.name;
                return (
                  <Link
                    key={`${filter}-${gig.id}`}
                    className={`r-gig r-in-view${shown.length >= 3 && i === 0 ? ' r-big' : ''}`}
                    to={`/gig/${gig.id}`}
                  >
                    <span className="r-im">
                      <img src={photo.src} alt={photo.alt} loading="lazy" />
                    </span>
                    <span className="r-bd">
                      <span className="r-dt">{gigDay(gig)}</span>
                      <span className="r-tm">{gigTime(gig)}</span>
                      <h3>{gig.title}</h3>
                      <span className="r-pl">
                        {isRemote(gig) ? 'Remote' : gig.location || 'Nigeria'}
                        {org && `. With ${org}.`}
                      </span>
                      <span className="r-ft">
                        {gig.volunteers_needed ? `${gig.volunteers_needed} needed` : 'See the gig'}
                        <span className="r-go">
                          <Arrow />
                        </span>
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
            <p className="r-nt">
              <Link className="r-ul" to="/volunteer-opportunities/nigeria">
                See every open gig
              </Link>
            </p>
          </>
        )}
      </div>
    </section>
  );
};

// ── How it works ────────────────────────────────────────────────────────────

const STEPS = [
  { title: 'Apply', text: 'Choose a gig and tell the NGO why you fit.' },
  { title: 'Show up', text: 'The NGO picks its team. Come on the day and do the work.' },
  { title: 'Get your proof', text: 'Your certificate is issued when the gig is done.' },
];
const STEP_MS = 4200;

const HowItWorks: React.FC = () => {
  const stage = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [before, setBefore] = useState(-1);
  const [playing, setPlaying] = useState(false);

  const show = (next: number) => {
    if (next === step) return;
    setBefore(step);
    setStep(next);
  };

  // Plays through once, then waits for the reader
  useSeen(stage, () => !prefersLessMotion() && setPlaying(true));
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (step < STEPS.length - 1) {
        setBefore(step);
        setStep(step + 1);
      } else setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, step]);

  const panel = (i: number, name: string) =>
    `r-pn ${name}${step === i ? ' r-on' : ''}${before === i && step !== i ? ' r-was' : ''}`;

  return (
    <section className="r-sec" id="how">
      <div className="r-in r-sw">
        <div>
          <h2 className="r-os">
            One Saturday,
            <br />
            start to proof.
          </h2>
          <div className={`r-steps${playing ? ' r-play' : ''}`}>
            {STEPS.map(({ title, text }, i) => (
              <button
                key={title}
                type="button"
                className={`r-stp${step === i ? ' r-on' : ''}`}
                aria-pressed={step === i}
                onClick={() => {
                  setPlaying(false);
                  show(i);
                }}
              >
                <i />
                <b>{title}</b>
                {text}
              </button>
            ))}
          </div>
        </div>
        <div className="r-stage" ref={stage}>
          <div className={panel(0, 'r-p1')}>
            <img src={img('phone')} alt="A smiling man pointing at gigs on the Ralvo app" />
          </div>
          <div className={panel(1, 'r-p2')}>
            <img src={img('friends')} alt="Five friends laughing together in the street" />
          </div>
          <div className={panel(2, 'r-p3')}>
            <img src={img('proof')} alt="A young man smiling at his phone" />
            <div className="r-chip">
              <Tick size={34} />
              Certificate ready
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

// ── Certificate ─────────────────────────────────────────────────────────────

const Certificate: React.FC = () => {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<VerifiedCertificate | null>(null);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const card = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const check = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      setMessage('Type the code on the certificate first.');
      input.current?.focus();
      return;
    }
    setChecking(true);
    setMessage('Checking.');
    try {
      const result = await findCertificate(code);
      setFound(result);
      setMessage(result ? 'This one is real. See the details on the card.' : 'We don’t have a certificate with that code. Check it and try again.');
      if (result && window.innerWidth < 1060) card.current?.scrollIntoView?.({ block: 'center' });
    } catch (error) {
      console.error('Could not check the certificate', error);
      setMessage('We couldn’t check that just now. Try again in a moment.');
    } finally {
      setChecking(false);
    }
  };

  const label = checking ? 'Checking' : found ? 'Verified' : 'Sample certificate';

  return (
    <section className="r-ce" id="certificate">
      <div className="r-in r-cg">
        <div className="r-tx">
          <h2>Proof they can check.</h2>
          <p className="r-lead">Every certificate has its own code. An employer types it in and sees the work is real.</p>
          <form onSubmit={check} noValidate>
            <label htmlFor="certificate-code">Certificate code</label>
            <div className="r-fd">
              <input
                id="certificate-code"
                ref={input}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="SH-2941-XYZ"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
              />
              <button className="r-bt r-mt" disabled={checking}>
                Check it
              </button>
            </div>
            <p id="ck" role="status">
              {message}
            </p>
          </form>
        </div>
        <div className="r-mn">
          <img src={img('card')} alt="A young man in a red cap holding up his Ralvo certificate" loading="lazy" />
          <div className={`r-cert${checking ? ' r-wait' : ''}`} ref={card}>
            <div className="r-st">
              <Tick size={34} />
              <span>{label}</span>
            </div>
            <h3>{found?.name ?? 'Tobi Adeyemi'}</h3>
            <p>{found ? `${found.gig}, with ${found.org}` : 'Registered people at a health outreach.'}</p>
            <dl>
              <div>
                <dt>Issued</dt>
                <dd>{found?.date ?? '05/12/2026'}</dd>
              </div>
              <div>
                <dt>Code</dt>
                <dd>{found?.code ?? 'SH-0000-XXX'}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
};

// ── NGOs ────────────────────────────────────────────────────────────────────

const APPLICANTS = [
  { name: 'Amaka O.', note: '3 gigs done' },
  { name: 'Yusuf B.', note: 'First gig' },
  { name: 'Dami A.', note: '1 gig done' },
];

const ForNgos: React.FC = () => {
  const list = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const [chosen, setChosen] = useState<string[]>(['Amaka O.']);

  useSeen(
    list,
    () => {
      if (prefersLessMotion()) return;
      setTimeout(() => !touched.current && setChosen(['Amaka O.', 'Yusuf B.']), 1100);
    },
    0.8,
  );

  const toggle = (name: string) => {
    touched.current = true;
    setChosen((was) => (was.includes(name) ? was.filter((n) => n !== name) : [...was, name]));
  };

  return (
    <section className="r-ngo" id="ngos">
      <div className="r-in r-ng">
        <div className="r-w">
          <img src={img('ngo')} alt="A confident woman in an orange patterned dress, arms folded" loading="lazy" />
        </div>
        <div className="r-tx">
          <h2>Need hands this Saturday?</h2>
          <p className="r-lead">
            Get verified, post a gig and choose from the people who apply. Their certificates go out when the work is done.
          </p>
          <div className="r-ap" role="group" aria-label="Sample list of applicants" ref={list}>
            <p>
              <span>Sample: health outreach</span>
              <span>{chosen.length} chosen</span>
            </p>
            {APPLICANTS.map(({ name, note }) => {
              const on = chosen.includes(name);
              return (
                <div key={name}>
                  <span>
                    <b>{name}</b>
                    <small>{note}</small>
                  </span>
                  <button type="button" aria-pressed={on} aria-label={`Choose ${name}`} onClick={() => toggle(name)}>
                    {on ? 'Chosen' : 'Choose'}
                  </button>
                </div>
              );
            })}
          </div>
          <Link className="r-bt r-nv" to="/signup?role=org">
            Post a gig <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
};

// ── Page ────────────────────────────────────────────────────────────────────

const QUESTIONS = [
  ['Do I need a CV or experience?', 'No. Many people join Ralvo to get their first experience. Some gigs ask for a skill or a CV, and they tell you before you apply.'],
  ['Does it cost anything?', 'No. Ralvo is free for volunteers.'],
  ['How do I know the NGO is real?', 'We check every organisation before it can post a gig. Our guide also shows you how to check any NGO yourself.'],
  ['Who decides if I get the gig?', 'The organisation does. They look at who applied and choose their team.'],
  ['Where can I volunteer?', 'Anywhere in Nigeria. Every gig shows its place, and you can do remote gigs from home.'],
];

const Home: React.FC = () => {
  const { hash, key } = useLocation();

  // Links such as /#gigs scroll to their section, from this page or any other
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash, key]);

  return (
    <div className="rv">
      <Helmet>
        <title>Ralvo &mdash; Find Volunteer Opportunities &amp; NGO Gigs in Nigeria</title>
        <meta name="description" content="Find verified volunteer opportunities and NGO gigs across Nigeria. Connect with local non-profits, build your track record, and earn verifiable certificates on Ralvo." />
        <link rel="canonical" href="https://www.ralvo.com.ng/" />
        <script type="application/ld+json">
          {`
            {
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  "name": "Ralvo",
                  "url": "https://www.ralvo.com.ng/",
                  "potentialAction": {
                    "@type": "SearchAction",
                    "target": "https://www.ralvo.com.ng/opportunities?q={search_term_string}",
                    "query-input": "required name=search_term_string"
                  }
                },
                {
                  "@type": "Organization",
                  "name": "Ralvo",
                  "url": "https://www.ralvo.com.ng/",
                  "logo": "https://www.ralvo.com.ng/logo.png",
                  "description": "Ralvo connects NGOs with young volunteers across Nigeria.",
                  "address": {
                    "@type": "PostalAddress",
                    "addressLocality": "Lagos",
                    "addressCountry": "NG"
                  }
                }
              ]
            }
          `}
        </script>
      </Helmet>

      <section className="r-hero">
        <div className="r-in r-hc">
          <h1>They want experience. Go get it.</h1>
          <p>Volunteer with verified NGOs across Nigeria. Leave with a certificate employers can check.</p>
          <div className="r-cta">
            <Link className="r-bt r-nv" to="/#gigs">
              Find a gig
            </Link>
            <Link className="r-bt r-ln" to="/#ngos">
              I run an NGO
            </Link>
          </div>
          <small>Free for volunteers. No CV needed to join.</small>
        </div>
        <div className="r-duo">
          <div className="r-door r-dl">
            <div className="r-hole" />
            <img src={img('flag')} alt="A smiling young woman holding a small Nigerian flag" />
            <div className="r-leaf" />
          </div>
          <div className="r-door r-dr">
            <div className="r-hole" />
            <img src={img('pair')} alt="Two friends back to back with their phones, one giving a thumbs up" />
            <div className="r-leaf" />
          </div>
        </div>
      </section>

      <Gigs />
      <HowItWorks />
      <Certificate />

      <section className="r-sec" style={{ background: '#EFFFF7' }}>
        <div className="r-in r-fq">
          <div>
            <h2>Before you join</h2>
            <div className="r-ph">
              <img src={img('women')} alt="Three young women laughing and dancing" loading="lazy" />
            </div>
            <p style={{ marginTop: 18 }}>
              Still unsure?{' '}
              <Link className="r-ul" to="/contact">
                Talk to a person
              </Link>
            </p>
          </div>
          <div>
            {QUESTIONS.map(([question, answer], i) => (
              <details key={question} open={i === 0}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <ForNgos />

      <section className="r-end">
        <div className="r-in">
          <h2>Come in.</h2>
          <p>Your first gig is on the other side.</p>
          <Link className="r-bt r-mt" to="/signup">
            Join free
          </Link>
          <div className="r-pic">
            <img src={img('selfie')} alt="Five friends sitting on a wall, posing for a selfie" loading="lazy" />
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
