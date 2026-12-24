import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import Face from '../../components/Face';
import LoadingScreen from '../../components/LoadingScreen';
import { count } from '../../lib/people';
import type { PersonCard } from '../../lib/people';
import { plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import { Crumbs } from '../../redesign/PageParts';
import '../../redesign/pages.css';
import '../../redesign/people.css';

interface Found { total: number; people: PersonCard[]; places: string[]; skills: string[] }

const FindPeople: React.FC = () => {
  const [search, setSearch] = useSearchParams();
  const words = search.get('q') ?? '';
  const place = search.get('in') ?? '';
  const skill = search.get('skill') ?? '';
  const [typed, setTyped] = useState(words);
  const [where, setWhere] = useState(place);
  const [found, setFound] = useState<Found | null>(null);
  const [more, setMore] = useState<'idle' | 'busy' | string>('idle');

  const ask = (skip: number) => supabase.rpc('find_people', { words, place, skill, skip }, { get: true });
  useEffect(() => {
    let old = false;
    setFound(null);
    setMore('idle');
    setTyped(words);
    setWhere(place);
    void ask(0).then(({ data }) => { if (!old && data) setFound(data as Found); });
    return () => { old = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, place, skill]);

  const go = (next: Record<string, string>) => setSearch(Object.fromEntries(Object.entries({ q: words, in: place, skill, ...next }).filter(([, value]) => value)));
  const showMore = async () => {
    if (!found) return;
    setMore('busy');
    const { data, error } = await ask(found.people.length);
    if (error) return setMore(plain(error, 'We couldn’t load more people. Try again.'));
    setFound({ ...found, people: [...found.people, ...(data as Found).people] });
    setMore('idle');
  };
  const narrowed = !!(words || place || skill);

  return (
    <div className="rv r-pg">
      <Helmet>
        <title>Find Volunteers in Nigeria | Ralvo</title>
        <meta name="description" content="Find volunteers in Nigeria by name, skill and state. See the work organisations confirmed, then invite them to your gig." />
        <link rel="canonical" href="https://www.ralvo.com.ng/people" />
        {(narrowed || found?.total === 0) && <meta name="robots" content="noindex, follow" />}
      </Helmet>
      <section className="r-top2">
        <div className="r-in">
          <Crumbs here="People" />
          <h1 className="r-long">Find volunteers in Nigeria</h1>
          <p className="r-lead">Real people, and the work organisations say they did.</p>
          <form className="r-hunt" role="search" onSubmit={(event) => { event.preventDefault(); go({ q: typed.trim(), in: where }); }}>
            <input type="search" aria-label="Name or skill" placeholder="Name or skill" value={typed} onChange={(event) => setTyped(event.target.value)} />
            <select aria-label="State" value={where} onChange={(event) => { setWhere(event.target.value); go({ q: typed.trim(), in: event.target.value }); }}>
              <option value="">All of Nigeria</option>
              {[...new Set([...(found?.places ?? []), where].filter(Boolean))].sort().map((state) => <option key={state}>{state}</option>)}
            </select>
            <button type="submit" className="r-bt r-nv">Search</button>
          </form>
        </div>
      </section>
      <section className="r-sec r-tint" style={{ paddingTop: 32 }}>
        <div className="r-in">
          {!found ? <LoadingScreen message="Finding people" fullScreen={false} /> : (
            <>
              {found.skills.length > 0 && (
                <nav className="r-chips" aria-label="Skills" style={{ marginTop: 0 }}>
                  {['', ...new Set([...found.skills, skill].filter(Boolean))].map((name) => {
                    const to = new URLSearchParams(Object.entries({ q: words, in: place, skill: name }).filter(([, value]) => value)).toString();
                    return <Link key={name} to={`/people${to ? `?${to}` : ''}`} aria-current={name === skill ? 'true' : undefined} style={name === skill ? undefined : { background: '#fff' }}>{name || 'Any skill'}</Link>;
                  })}
                </nav>
              )}
              {found.total > 0 ? (
                <>
                  <p className="r-found" role="status">{narrowed && 'Found '}{count(found.total, 'volunteer')}</p>
                  <ul className="r-people" style={{ marginTop: 14 }}>
                    {found.people.map((one) => (
                      <li key={one.slug}>
                        <Link to={`/volunteer/${one.slug}`}>
                          <span className="r-top3"><Face name={one.name} photo={one.photo} /><span><h2>{one.name}</h2>{one.state && <span className="r-quiet">{one.state}</span>}</span></span>
                          <p>{one.headline || (one.skills?.length ? one.skills.join(', ') : 'New to Ralvo')}</p>
                          <span>{one.gigs ? `${count(one.gigs, 'gig')} confirmed` : 'Ready for a first gig'}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {more !== 'idle' && more !== 'busy' && <p className="r-found" role="alert">{more}</p>}
                  {found.people.length < found.total && <div className="r-more"><button type="button" className="r-bt r-nv" disabled={more === 'busy'} onClick={() => void showMore()}>{more === 'busy' ? 'Loading' : 'Show more people'}</button></div>}
                </>
              ) : (
                <div className="r-none" style={{ marginTop: 24 }}>
                  <div>
                    <h2>{narrowed ? 'Nobody fits that yet.' : 'The first pages open soon.'}</h2>
                    <p>{narrowed ? 'Try another word, or look across all of Nigeria.' : 'Volunteers choose if people can find them. For now, post a gig and they’ll come to you.'}</p>
                  </div>
                  <Link className="r-bt r-mt" to={narrowed ? '/people' : '/organizations'}>{narrowed ? 'See everyone' : 'Post a gig'}</Link>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};

export default FindPeople;
