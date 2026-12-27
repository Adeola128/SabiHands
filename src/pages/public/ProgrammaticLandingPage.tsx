import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation, useParams, Link } from 'react-router-dom';
import { isOver, nextOfEach } from '../../lib/gigs';
import { supabase } from '../../lib/supabase';
import { Closing, Crumbs } from '../../redesign/PageParts';
import { GigTile } from '../../redesign/GigTile';
import '../../redesign/pages.css';

type LandingType = 'nigeria' | 'ngo' | 'remote' | 'graduate' | 'location' | 'skill';

interface ProgrammaticLandingPageProps {
  type: LandingType;
}

const LISTS = [
  { type: 'nigeria', to: '/volunteer-opportunities/nigeria', label: 'All gigs' },
  { type: 'remote', to: '/volunteer-opportunities/remote', label: 'Remote' },
  { type: 'ngo', to: '/volunteer-opportunities/ngo/nigeria', label: 'With NGOs' },
  { type: 'graduate', to: '/nysc-volunteer-opportunities', label: 'NYSC and graduates' },
];

const ProgrammaticLandingPage: React.FC<ProgrammaticLandingPageProps> = ({ type }) => {
  const { pathname } = useLocation();
  const { location, skill } = useParams<{ location?: string; skill?: string }>();
  const [gigs, setGigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  
  // Format params for display and query
  const formatParam = (p?: string) => (p ? p.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '');
  const formattedLocation = formatParam(location);
  const formattedSkill = formatParam(skill);

  // Generate page metadata based on type
  let pageTitle = 'Volunteer Opportunities in Nigeria';
  let pageDescription = 'Find the best volunteer opportunities and NGO gigs in Nigeria on Ralvo.';
  let pageH1 = 'Volunteer Opportunities in Nigeria';
  let pageIntro = 'Explore active volunteer roles across Nigeria to gain experience and make an impact.';
  
  switch (type) {
    case 'ngo':
      pageTitle = 'NGO Volunteer Jobs in Nigeria';
      pageDescription = 'Discover verified NGO volunteer jobs in Nigeria. Contribute to causes you care about.';
      pageH1 = 'NGO Volunteer Jobs in Nigeria';
      pageIntro = 'Join trusted Non-Governmental Organisations across Nigeria looking for passionate volunteers.';
      break;
    case 'remote':
      pageTitle = 'Remote Volunteer Opportunities in Nigeria';
      pageDescription = 'Find virtual and remote volunteering opportunities in Nigeria. Build skills from anywhere.';
      pageH1 = 'Remote Volunteer Opportunities';
      pageIntro = 'Make an impact from anywhere. Browse active virtual and remote volunteer roles available for Nigerians.';
      break;
    case 'graduate':
      pageTitle = 'NYSC & Graduate Volunteer Opportunities';
      pageDescription = 'Volunteer jobs for NYSC members and fresh graduates in Nigeria. Gain practical experience.';
      pageH1 = 'NYSC & Graduate Volunteer Opportunities';
      pageIntro = 'Build your CV and gain practical skills with volunteer opportunities tailored for graduates and NYSC members.';
      break;
    case 'location':
      pageTitle = `Volunteer Opportunities in ${formattedLocation}, Nigeria`;
      pageDescription = `Find the best volunteer jobs and NGO opportunities in ${formattedLocation}.`;
      pageH1 = `Volunteer Opportunities in ${formattedLocation}`;
      pageIntro = `Browse active volunteer roles located in ${formattedLocation}. Connect with organisations in your city.`;
      break;
    case 'skill':
      pageTitle = `${formattedSkill} Volunteer Opportunities in Nigeria`;
      pageDescription = `Find volunteer roles requiring ${formattedSkill} skills in Nigeria.`;
      pageH1 = `${formattedSkill} Volunteer Opportunities`;
      pageIntro = `Looking to use your ${formattedSkill} skills? Discover organisations seeking your expertise.`;
      break;
  }

  useEffect(() => {
    const fetchGigs = async () => {
      setLoading(true);
      setFailed(false);
      setGigs([]);
      try {
        let query = supabase
          .from('gigs')
          .select(`*, organizations(name, logo_url, slug, user_id, verification_status, org_type)`)
          .eq('status', 'published')
          .order('created_at', { ascending: false });

        // Apply filters based on landing type
        if (type === 'remote') {
          query = query.ilike('location', 'remote');
        } else if (type === 'ngo') {
          // This requires organizations to have org_type 'NGO' or similar.
          // Since we can't easily filter by nested table in supabase, we'll fetch all and filter in JS if needed.
          // However, supabase supports inner joins via the select string if configured, 
          // e.g., '*, organizations!inner(*)' where org_type.eq.NGO. 
          // For now, we'll just fetch all published and filter client-side if it's NGO.
        } else if (type === 'location' && formattedLocation) {
          query = query.ilike('location', `%${formattedLocation}%`);
        } else if (type === 'skill' && formattedSkill) {
          // Use Postgres contains or simply fetch and filter.
          // Postgres JSONB or Array contains operator is not natively easy via basic JS client for complex strings without exact matches.
          // For simplicity, fetch all published and filter in JS.
        }
        
        const { data, error } = await query;
        if (error) throw error;
        
        // Only gigs from organisations we checked, and only ones that have not ended
        let filteredGigs = (data || []).filter(g => g.organizations?.verification_status === 'verified' && !isOver(g));
        
        if (type === 'ngo') {
          filteredGigs = filteredGigs.filter(g => g.organizations?.org_type?.toLowerCase().includes('ngo'));
        } else if (type === 'skill' && formattedSkill) {
          filteredGigs = filteredGigs.filter(g => {
             const skills = g.skills_required || [];
             return skills.some((s: string) => s.toLowerCase().includes(formattedSkill.toLowerCase()));
          });
        }
        
        setGigs(nextOfEach(filteredGigs));
      } catch (err) {
        console.error("Error fetching programmatic gigs:", err);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    };
    
    fetchGigs();
  }, [type, location, skill, formattedLocation, formattedSkill]);

  const noInventory = !loading && gigs.length === 0;

  return (
    <div className="rv r-pg">
      <Helmet>
        <title>{`${pageTitle} | Ralvo`}</title>
        <link rel="canonical" href={`https://www.ralvo.com.ng${pathname.replace(/\/+$/, '')}`} />
        <meta name="description" content={pageDescription} />
        {/* The four main lists stay in search even on a quiet day; a town or skill with nothing open does not */}
        {noInventory && !failed && (type === 'location' || type === 'skill') && <meta name="robots" content="noindex" />}
        {gigs.length > 0 && (
          <script type="application/ld+json">
            {`
              {
                "@context": "https://schema.org",
                "@type": "CollectionPage",
                "name": "${pageTitle}",
                "description": "${pageDescription}",
                "mainEntity": {
                  "@type": "ItemList",
                  "itemListElement": [
                    ${gigs.map((g, i) => `{
                      "@type": "ListItem",
                      "position": ${i + 1},
                      "url": "https://www.ralvo.com.ng/gig/${g.slug || g.id}"
                    }`).join(',\n                    ')}
                  ]
                }
              }
            `}
          </script>
        )}
      </Helmet>
      
      <section className="r-top2">
        <div className="r-in">
          <Crumbs trail={type === 'nigeria' ? [] : [['All gigs', LISTS[0].to]]} here={pageH1} />
          <h1 className="r-long">{pageH1}</h1>
          <p className="r-lead">{pageIntro}</p>
          <nav className="r-tabs" aria-label="Kinds of gig">
            {LISTS.map((list) => (
              <Link key={list.type} to={list.to} aria-current={list.type === type ? 'page' : undefined}>
                {list.label}
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <section className="r-sec r-tint">
        <div className="r-in">
          {loading && (
            <div className="r-gg r-all" aria-busy="true" aria-label="Loading gigs">
              <span className="r-gig r-wait" />
              <span className="r-gig r-wait" />
              <span className="r-gig r-wait" />
            </div>
          )}

          {noInventory && (
            <div className="r-none">
              <div>
                <h2>{failed ? 'We couldn’t load the gigs.' : 'Nothing open here today.'}</h2>
                <p>
                  {failed
                    ? 'Check your connection and refresh the page.'
                    : type === 'nigeria'
                      ? 'Join free and tell us what you care about, so you’re ready when the next one opens.'
                      : 'New gigs are added often. For now, see everything that’s open across Nigeria.'}
                </p>
              </div>
              <Link className="r-bt r-mt" to={type === 'nigeria' ? '/signup?role=volunteer' : LISTS[0].to}>
                {type === 'nigeria' ? 'Join as a volunteer' : 'See all gigs'}
              </Link>
            </div>
          )}

          {gigs.length > 0 && (
            <div className="r-gg r-all">
              {gigs.map((gig, i) => (
                <GigTile key={gig.id} gig={gig} spare={i} />
              ))}
            </div>
          )}
        </div>
      </section>

      <Closing title="Found one you like?" text="Join free, then apply in a few minutes." to="/signup?role=volunteer" label="Join as a volunteer" />
    </div>
  );
};

export default ProgrammaticLandingPage;
