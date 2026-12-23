import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import GigCard from '../../components/GigCard';
import { useAuth } from '../../contexts/AuthContext';
import { getPlaces, isOver, isRemoteGig } from '../../lib/gigs';

const NIGERIA_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa',
  'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti',
  'Enugu', 'FCT (Abuja)', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano',
  'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger',
  'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
  'Taraba', 'Yobe', 'Zamfara',
];

type Place = '' | 'in-person' | 'remote';
const inPlace = (gig: any, place: Place) => !place || isRemoteGig(gig) === (place === 'remote');
const inState = (gig: any, state: string) =>
  !state || !!gig.location?.toLowerCase().includes(state === 'FCT (Abuja)' ? 'abuja' : state.toLowerCase());

const BrowseGigs: React.FC = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const place = (['in-person', 'remote'].includes(params.get('place') ?? '') ? params.get('place') : '') as Place;
  const setPlace = (next: Place) => setParams(next ? { place: next } : {}, { replace: true });
  const [showFilters, setShowFilters] = useState(false);
  const [category, setCategory] = useState('');
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const [gigs, setGigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string[]>(['skilled', 'physical']);
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const hasActiveFilters = locationFilter !== '' || dateFrom !== '' || dateTo !== '' || typeFilter.length < 2 || place !== '' || category !== '';

  const clearFilters = () => {
    setSearch('');
    setPlace('');
    setCategory('');
    setTypeFilter(['skilled', 'physical']);
    setLocationFilter('');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
    setCurrentPage(1);
  };

  const filtered = gigs
    .filter(g => typeFilter.includes(g.type))
    .filter(g => inPlace(g, place) && inState(g, locationFilter))
    .filter(g => !category || g.category === category)
    .filter(g => {
      if (!dateFrom && !dateTo) return true;
      const gigDate = g.date_start ? new Date(g.date_start) : null;
      if (!gigDate) return false;
      if (dateFrom && gigDate < new Date(dateFrom)) return false;
      if (dateTo && gigDate > new Date(dateTo + 'T23:59:59')) return false;
      return true;
    })
    .filter(g =>
      !search ||
      g.title?.toLowerCase().includes(search.toLowerCase()) ||
      g.description?.toLowerCase().includes(search.toLowerCase()) ||
      g.organizations?.name?.toLowerCase().includes(search.toLowerCase()) ||
      g.skills_required?.some((skill: string) => skill.toLowerCase().includes(search.toLowerCase()))
    );

  const categories = [...new Set(gigs.map(g => g.category).filter(Boolean))].sort() as string[];
  const count = (test: (gig: any) => boolean) => gigs.filter(test).length;

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === 'newest') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (sortBy === 'closing') return new Date(a.date_start || '9999').getTime() - new Date(b.date_start || '9999').getTime();
    return 0;
  });

  const totalPages = Math.ceil(sorted.length / ITEMS_PER_PAGE);
  const paginatedGigs = sorted.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, typeFilter, locationFilter, dateFrom, dateTo, sortBy, place, category]);

  const toggleType = (t: string) => setTypeFilter(prev =>
    prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]
  );

  useEffect(() => {
    const fetchGigs = async () => {
      const [{ data }, mine] = await Promise.all([
        supabase
          .from('gigs')
          .select('*, organizations(name, slug, logo_url, verification_status)')
          .eq('status', 'published')
          .order('created_at', { ascending: false }),
        user
          ? supabase.from('applications').select('gig_id').eq('volunteer_id', user.id).neq('status', 'withdrawn')
          : Promise.resolve({ data: [] }),
      ]);

      const open = (data ?? []).filter((gig) => gig.title?.trim() && !isOver(gig));
      setGigs(open);
      setApplied(new Set((mine.data ?? []).map((row: any) => row.gig_id)));
      setLoading(false);

      const taken = await getPlaces(open.map((gig) => gig.id));
      if (taken) setGigs(open.map((gig) => ({ ...gig, taken: taken[gig.id] ?? 0 })));
    };
    void fetchGigs();
  }, [user]);

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '10px 12px', borderRadius: '8px',
    border: '1.5px solid #D6E8DF', fontSize: '14px', color: 'var(--ink)',
    outline: 'none', fontFamily: 'var(--sans)', backgroundColor: 'var(--white)',
    transition: 'border-color 0.2s',
  };

  return (
    <>
      {/* ── SIDEBAR ── */}
      <aside className="context-col">
        <button type="button" className="filters-toggle" aria-expanded={showFilters} aria-controls="gig-filters" onClick={() => setShowFilters(!showFilters)}>
          {showFilters ? 'Hide filters' : hasActiveFilters ? 'Filters are on' : 'Filters'}
        </button>
        <div id="gig-filters" className={`dash-card gig-filters${showFilters ? ' is-open' : ''}`}>
          <div className="dash-card-padding">

            {/* Header + clear */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
              <h2 className="dash-card-title" style={{ fontSize: '16px', margin: 0 }}>Filters</h2>
              {hasActiveFilters && (
                <button
                  onClick={clearFilters}
                  style={{ fontSize: '13px', fontWeight: 600, color: 'var(--purple-600)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px', borderRadius: '6px', transition: 'background 0.15s' }}
                  onMouseOver={e => (e.currentTarget.style.background = 'var(--purple-50)')}
                  onMouseOut={e => (e.currentTarget.style.background = 'none')}
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Active filter badges */}
            {hasActiveFilters && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px' }}>
                {typeFilter.length < 2 && typeFilter.map(t => (
                  <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', backgroundColor: 'var(--purple-50)', color: 'var(--purple-700)', borderRadius: '99px', fontSize: '12px', fontWeight: 600 }}>
                    {t === 'skilled' ? 'Uses a skill' : 'Hands-on'}
                    <button onClick={() => toggleType(t)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--purple-500)', lineHeight: 1, padding: 0 }}>×</button>
                  </span>
                ))}
                {locationFilter && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', backgroundColor: 'var(--teal-50)', color: 'var(--teal-700)', borderRadius: '99px', fontSize: '12px', fontWeight: 600 }}>
                    {locationFilter}
                    <button onClick={() => setLocationFilter('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--teal-500)', lineHeight: 1, padding: 0 }}>×</button>
                  </span>
                )}
                {(dateFrom || dateTo) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', backgroundColor: '#FFF8E7', color: '#92640A', borderRadius: '99px', fontSize: '12px', fontWeight: 600 }}>
                    {dateFrom || '…'} → {dateTo || '…'}
                    <button onClick={() => { setDateFrom(''); setDateTo(''); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#B7791F', lineHeight: 1, padding: 0 }}>×</button>
                  </span>
                )}
              </div>
            )}

            {/* Where */}
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '13px', color: 'var(--ink)', marginBottom: '8px', fontWeight: 700 }}>Where</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', padding: '6px 0', cursor: 'pointer' }}>
                <input type="radio" name="place" checked={place === ''} onChange={() => setPlace('')} style={{ width: '16px', height: '16px', accentColor: 'var(--purple-600)' }} /> Anywhere
                <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--muted)' }}>{gigs.length}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', padding: '6px 0', cursor: 'pointer' }}>
                <input type="radio" name="place" checked={place === 'in-person'} onChange={() => setPlace('in-person')} style={{ width: '16px', height: '16px', accentColor: 'var(--purple-600)' }} /> In person
                <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--muted)' }}>{count(g => !isRemoteGig(g))}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', padding: '6px 0', cursor: 'pointer' }}>
                <input type="radio" name="place" checked={place === 'remote'} onChange={() => setPlace('remote')} style={{ width: '16px', height: '16px', accentColor: 'var(--purple-600)' }} /> Remote
                <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--muted)' }}>{count(isRemoteGig)}</span>
              </label>
            </div>

            {/* Kind of work */}
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '13px', color: 'var(--ink)', marginBottom: '8px', fontWeight: 700 }}>Kind of work</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', padding: '6px 0', cursor: 'pointer' }}>
                <input type="checkbox" checked={typeFilter.includes('physical')} onChange={() => toggleType('physical')} style={{ width: '16px', height: '16px', accentColor: 'var(--purple-600)' }} /> Hands-on
                <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--muted)' }}>{count(g => g.type === 'physical')}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', padding: '6px 0', cursor: 'pointer' }}>
                <input type="checkbox" checked={typeFilter.includes('skilled')} onChange={() => toggleType('skilled')} style={{ width: '16px', height: '16px', accentColor: 'var(--purple-600)' }} /> Uses a skill
                <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--muted)' }}>{count(g => g.type === 'skilled')}</span>
              </label>
            </div>

            {categories.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <h3 style={{ fontSize: '13px', color: 'var(--ink)', marginBottom: '8px', fontWeight: 700 }}>Category</h3>
                <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                  <option value="">All categories</option>
                  {categories.map(c => <option key={c} value={c}>{c} ({count(g => g.category === c)})</option>)}
                </select>
              </div>
            )}

            {/* Location — All of Nigeria */}
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '13px', color: 'var(--ink)', marginBottom: '12px', fontWeight: 700 }}>State</h3>
              <div style={{ position: 'relative' }}>
                <svg style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#5B6485', pointerEvents: 'none' }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                <select
                  value={locationFilter}
                  onChange={e => setLocationFilter(e.target.value)}
                  style={{ ...inputStyle, paddingLeft: '34px', appearance: 'none', cursor: 'pointer', color: locationFilter ? 'var(--ink)' : 'var(--muted)' }}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--purple-400)')}
                  onBlur={e => (e.currentTarget.style.borderColor = '#D6E8DF')}
                >
                  <option value="">All of Nigeria</option>
                  {NIGERIA_STATES.map(s => { const n = count(g => inState(g, s)); return <option key={s} value={s}>{s}{n ? ` (${n})` : ''}</option>; })}
                </select>
              </div>
            </div>

            {/* Date Range */}
            <div style={{ marginBottom: '8px' }}>
              <h3 style={{ fontSize: '13px', color: 'var(--ink)', marginBottom: '12px', fontWeight: 700 }}>Dates</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, marginBottom: '4px', display: 'block' }}>From</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={e => setDateFrom(e.target.value)}
                    style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--purple-400)')}
                    onBlur={e => (e.currentTarget.style.borderColor = '#D6E8DF')}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, marginBottom: '4px', display: 'block' }}>To</label>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom}
                    onChange={e => setDateTo(e.target.value)}
                    style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--purple-400)')}
                    onBlur={e => (e.currentTarget.style.borderColor = '#D6E8DF')}
                  />
                </div>
              </div>
            </div>

          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ── */}
      <div className="main-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div>
            <h1 style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', margin: '0 0 4px 0' }}>Find a gig</h1>
            <p style={{ fontSize: '14px', color: 'var(--body)', margin: 0 }}>
              {loading ? 'Loading...' : `${sorted.length} open gig${sorted.length !== 1 ? 's' : ''}${hasActiveFilters || search ? ' for what you chose' : ' right now'}`}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '14px', color: 'var(--body)' }}>Sort by:</span>
            <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #B4D2C5', background: 'var(--white)', fontSize: '14px', color: 'var(--ink)', outline: 'none', cursor: 'pointer' }}>
              <option value="newest">Newest first</option>
              <option value="closing">Starting soonest</option>
            </select>
          </div>
        </div>

        <div className="dash-card">
          {/* Search bar */}
          <div className="dash-card-padding" style={{ borderBottom: '1px solid #D6E8DF', backgroundColor: '#F3FBF7', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <svg style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#5B6485' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input
                type="search"
                aria-label="Search gigs"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by title, skill, or organization..."
                style={{ width: '100%', padding: '14px 20px 14px 48px', border: '1px solid #B4D2C5', borderRadius: '8px', fontSize: '15px', background: 'var(--white)', outline: 'none' }}
              />
            </div>
            {search && (
              <button onClick={() => setSearch('')} style={{ padding: '14px 16px', background: '#F3FBF7', border: 'none', borderRadius: '8px', cursor: 'pointer', color: 'var(--body)', fontWeight: 600, fontSize: '13px', whiteSpace: 'nowrap' }}>
                Clear
              </button>
            )}
          </div>

          {/* Results */}
          {loading ? (
            <LoadingScreen message="Loading gigs across Nigeria..." fullScreen={false} />
          ) : sorted.length === 0 ? (
            <EmptyState
              icon={<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>}
              title={hasActiveFilters || search ? "Nothing matches that" : "No open gigs right now"}
              description={
                hasActiveFilters || search
                  ? "Take off a filter or try another word."
                  : "Organisations post new ones as they need people. Finish your profile so you’re ready."
              }
              actionButton={
                hasActiveFilters || search ? (
                  <button onClick={clearFilters} style={{ padding: '12px 24px', backgroundColor: 'var(--purple-600)', color: 'white', border: 'none', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(11, 18, 56, 0.3)' }}>
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              {paginatedGigs.map(gig => (
                <GigCard key={gig.id} gig={gig} userRole="volunteer" applied={applied.has(gig.id)} />
              ))}
              
              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderTop: '1px solid #D6E8DF', backgroundColor: '#F3FBF7', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                  <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                    Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1} to {Math.min(currentPage * ITEMS_PER_PAGE, sorted.length)} of {sorted.length} gigs
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      style={{ padding: '8px 12px', border: '1px solid #B4D2C5', background: 'var(--white)', borderRadius: '8px', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', opacity: currentPage === 1 ? 0.5 : 1, color: 'var(--ink)' }}
                    >
                      Previous
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          style={{ width: '32px', height: '32px', border: 'none', background: currentPage === page ? 'var(--purple-600)' : 'transparent', color: currentPage === page ? 'white' : 'var(--ink)', borderRadius: '8px', cursor: 'pointer', fontWeight: currentPage === page ? 600 : 400 }}
                        >
                          {page}
                        </button>
                      ))}
                    </div>
                    <button 
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      style={{ padding: '8px 12px', border: '1px solid #B4D2C5', background: 'var(--white)', borderRadius: '8px', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', opacity: currentPage === totalPages ? 0.5 : 1, color: 'var(--ink)' }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default BrowseGigs;
