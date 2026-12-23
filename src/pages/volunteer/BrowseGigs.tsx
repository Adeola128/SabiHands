import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { Search } from 'lucide-react';
import { hasEnded } from '../../lib/publicGigs';
import GigCard from '../../components/GigCard';

const NIGERIA_STATES = [
  'Remote', 'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa',
  'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti',
  'Enugu', 'FCT (Abuja)', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano',
  'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger',
  'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
  'Taraba', 'Yobe', 'Zamfara',
];

const BrowseGigs: React.FC = () => {
  const [gigs, setGigs] = useState<any[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string[]>(['skilled', 'physical']);
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  const hasActiveFilters = locationFilter !== '' || dateFrom !== '' || dateTo !== '' || typeFilter.length < 2;

  const clearFilters = () => {
    setSearch('');
    setTypeFilter(['skilled', 'physical']);
    setLocationFilter('');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
    setCurrentPage(1);
  };

  const filtered = gigs
    .filter(g => typeFilter.includes(g.type))
    .filter(g => g.title && g.title.length >= 5 && g.description && g.description.length >= 20)
    .filter(g =>
      !locationFilter ||
      g.location?.toLowerCase().includes(locationFilter.toLowerCase())
    )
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
      g.organizations?.name?.toLowerCase().includes(search.toLowerCase())
    );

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
  }, [search, typeFilter, locationFilter, dateFrom, dateTo, sortBy]);

  const toggleType = (t: string) => setTypeFilter(prev =>
    prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]
  );

  useEffect(() => {
    const fetchGigs = async () => {
      const { data } = await supabase
        .from('gigs')
        .select(`*, organizations(name, slug)`)
        .eq('status', 'published')
        .order('created_at', { ascending: false });

      if (data) setGigs(data.filter((gig) => !hasEnded(gig)));
      setLoading(false);
    };
    fetchGigs();
  }, []);

  const filterCount = (typeFilter.length < 2 ? 1 : 0) + (locationFilter ? 1 : 0) + (dateFrom || dateTo ? 1 : 0);

  return (
    <div className="a-home">
      <h1>Find a gig</h1>

      <div className="a-find">
        <label className="a-search">
          <Search size={22} strokeWidth={2.6} aria-hidden="true" />
          <span className="a-sr">Search gigs</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="A task, a skill or an organisation" />
        </label>
        <select aria-label="Order" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
          <option value="newest">Newest first</option>
          <option value="closing">Soonest first</option>
        </select>
        <button type="button" className="a-btn a-soft" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
          Filters{filterCount > 0 && ` ${filterCount}`}
        </button>
      </div>

      {showFilters && (
        <div className="a-card a-filters">
          <div role="group" aria-label="Kind of work">
            <b>Kind of work</b>
            <div className="a-pills">
              <button type="button" aria-pressed={typeFilter.includes('physical')} onClick={() => toggleType('physical')}>
                Hands-on
              </button>
              <button type="button" aria-pressed={typeFilter.includes('skilled')} onClick={() => toggleType('skilled')}>
                Skilled
              </button>
            </div>
          </div>
          <label>
            <b>State</b>
            <select value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)}>
              <option value="">All of Nigeria</option>
              {NIGERIA_STATES.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </label>
          <label>
            <b>From</b>
            <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
          </label>
          <label>
            <b>To</b>
            <input type="date" value={dateTo} min={dateFrom} onChange={(event) => setDateTo(event.target.value)} />
          </label>
          {hasActiveFilters && (
            <button type="button" className="a-hide" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      )}

      {loading ? (
        <LoadingScreen message="Looking for gigs" />
      ) : sorted.length === 0 ? (
        <EmptyState
          title={hasActiveFilters || search ? 'Nothing matches' : 'No open gigs right now'}
          description={hasActiveFilters || search ? 'Try fewer filters, or another word.' : 'New ones appear here as soon as an organisation posts them.'}
          actionButton={
            (hasActiveFilters || search) && (
              <button
                type="button"
                className="a-btn"
                onClick={() => {
                  clearFilters();
                  setSearch('');
                }}
              >
                Show everything
              </button>
            )
          }
        />
      ) : (
        <>
          <p role="status">
            {sorted.length} open {sorted.length === 1 ? 'gig' : 'gigs'}
          </p>
          <div className="rv a-tiles">
            <div className="r-gg r-all">
              {paginatedGigs.map((gig) => (
                <GigCard key={gig.id} gig={gig} />
              ))}
            </div>
          </div>
          {totalPages > 1 && (
            <nav className="a-pages" aria-label="Pages">
              <button type="button" className="a-btn a-soft" disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>
                Back
              </button>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <button type="button" className="a-btn a-soft" disabled={currentPage === totalPages} onClick={() => setCurrentPage(currentPage + 1)}>
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
};

export default BrowseGigs;
