import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams, Navigate } from 'react-router-dom';
import { isOver } from '../../lib/gigs';
import { idOrSlug } from '../../lib/ids';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import { MoreDates, WithChildren } from '../../components/gig/MoreDates';
import ShareGigButton from '../../components/ShareGigButton';
import { gigDay, gigTime, isRemote } from '../../lib/publicGigs';
import { Crumbs } from '../../redesign/PageParts';
import { gigPhoto } from '../../redesign/helpers';
import { Tick } from '../../redesign/parts';
import '../../redesign/pages.css';

const PublicGigDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [gig, setGig] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchGig = async () => {
      if (!id) return;
      
      try {
        const { data } = await supabase
          .from('gigs')
          .select(`
            *,
            organizations (
              user_id,
              name,
              org_type,
              logo_url,
              verification_status,
              checked_as,
              slug
            )
          `)
          .eq(idOrSlug(id), id)
          .eq('status', 'published')
          .single();
          
        if (data) setGig(data);
      } catch (error) {
        console.error("Error fetching public gig:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchGig();
  }, [id]);

  if (loading) return <LoadingScreen message="Opening the gig" fullScreen={true} />;

  if (!gig) {
    return (
      <div className="rv r-pg">
        <Helmet>
          <title>This gig is closed | Ralvo</title>
          <meta name="robots" content="noindex" />
        </Helmet>
        <section className="r-lost">
          <div className="r-in">
            <div className="r-shut" aria-hidden="true">
              <i />
            </div>
            <div>
              <h1>This gig is closed.</h1>
              <p className="r-lead">The organisation may have found its team, or taken it down.</p>
              <div className="r-cta">
                <Link className="r-bt r-nv" to="/volunteer-opportunities/nigeria">
                  See open gigs
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Redirect to slug URL if accessed via UUID and slug exists
  if (gig.slug && id !== gig.slug) {
    return <Navigate to={`/gig/${gig.slug}`} replace />;
  }

  const gigImageUrl = gig.image_url || 'https://www.ralvo.com.ng/og-image.png';
  const org = gig.organizations;
  const remote = isRemote(gig);
  const over = isOver(gig);
  const verified = org?.verification_status === 'verified';
  const needs = [
    ['CV', gig.resume_requirement],
    ['LinkedIn profile', gig.linkedin_requirement],
    ['Portfolio', gig.portfolio_requirement],
  ].filter(([, rule]) => rule && !['off', 'not_required'].includes(rule));
  const skills: string[] = Array.isArray(gig.skills_required) ? gig.skills_required : [];
  const urlSlug = gig.slug || gig.id;
  const canonicalUrl = `https://www.ralvo.com.ng/gig/${urlSlug}`;

  return (
    <div className="rv r-pg r-job">
      <Helmet>
        <title>{`${gig.title} | ${gig.organizations?.name || 'NGO'} | Ralvo`}</title>
        <meta name="description" content={`Apply for ${gig.title} with ${gig.organizations?.name || 'an NGO'} on Ralvo. Join to volunteer and make an impact.`} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={`${gig.title} | ${gig.organizations?.name} | Ralvo`} />
        <meta property="og:description" content={`Apply for ${gig.title} with ${gig.organizations?.name || 'an NGO'} on Ralvo.`} />
        <meta property="og:image" content={gigImageUrl} />
        <meta property="og:url" content={canonicalUrl} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${gig.title} | Ralvo`} />
        <meta name="twitter:description" content={`Apply for ${gig.title} with ${gig.organizations?.name || 'an NGO'} on Ralvo.`} />
        <meta name="twitter:image" content={gigImageUrl} />
        <script type="application/ld+json">
          {`
            {
              "@context": "https://schema.org/",
              "@type": "JobPosting",
              "title": ${JSON.stringify(gig.title)},
              "description": ${JSON.stringify(gig.description ? gig.description.replace(/\n/g, '<br>') : '')},
              "identifier": {
                "@type": "PropertyValue",
                "name": ${JSON.stringify(gig.organizations?.name || 'Ralvo')},
                "value": "${gig.id}"
              },
              "datePosted": "${gig.created_at || new Date().toISOString()}",
              "employmentType": "VOLUNTEER",
              "hiringOrganization": {
                "@type": "Organization",
                "name": ${JSON.stringify(gig.organizations?.name || 'NGO')},
                "sameAs": "https://www.ralvo.com.ng/organization/${gig.organizations?.slug || gig.organizations?.user_id || ''}",
                "logo": "${gig.organizations?.logo_url || 'https://www.ralvo.com.ng/logo.png'}"
              },
              "jobLocation": {
                "@type": "Place",
                "address": {
                  "@type": "PostalAddress",
                  "addressLocality": ${JSON.stringify(gig.location === 'Remote' ? '' : (gig.location || ''))},
                  "addressCountry": "NG"
                }
              },
              "applicantLocationRequirements": {
                "@type": "Country",
                "name": "Nigeria"
              }
              ${gig.location === 'Remote' ? ',"jobLocationType": "TELECOMMUTE"' : ''}
              ${gig.skills_required && gig.skills_required.length > 0 ? `,"skills": ${JSON.stringify(gig.skills_required.join(', '))}` : ''}
              ${gig.volunteers_needed ? `,"totalJobOpenings": ${gig.volunteers_needed}` : ''}
              ${gig.date_end ? `,"validThrough": "${gig.date_end}"` : ''}
            }
          `}
        </script>
      </Helmet>
      
      <section className="r-top2">
        <div className="r-in">
          <Crumbs trail={[['All gigs', '/volunteer-opportunities/nigeria']]} here={gig.title} />
          <h1 className="r-long">{gig.title}</h1>
          <p className="r-lead">
            {remote ? 'Remote' : gig.location?.trim() || 'Nigeria'}, with {org?.name?.trim() || 'an organisation on Ralvo'}
          </p>
        </div>
      </section>

      <section className="r-sec">
        <div className="r-in r-jobs">
          <div className="r-prose">
            <img className="r-cov" src={gigPhoto(gig.image_url)} alt="" />
            <WithChildren gig={gig} />
            <h2>What you’ll do</h2>
            <p className="r-pre">{gig.description || 'The organisation has not added a description yet.'}</p>

            {(needs.length > 0 || skills.length > 0) && (
              <>
                <h2>What they ask for</h2>
                <ul>
                  {needs.map(([label, rule]) => (
                    <li key={label}>
                      {label} ({rule})
                    </li>
                  ))}
                  {skills.length > 0 && <li>Skills: {skills.join(', ')}</li>}
                </ul>
              </>
            )}

            <h2>What you get</h2>
            <p>When the gig is done and the organisation confirms that you came, you get a Ralvo certificate with its own code.</p>
          </div>

          <aside className="r-side2">
            <div className="r-when">
              <p className="r-dt">{gigDay(gig)}</p>
              <p className="r-tm">{gigTime(gig) || 'Hours to agree'}</p>
              <dl>
                <div>
                  <dt>Where</dt>
                  <dd>{remote ? 'Remote' : gig.location?.trim() || 'To agree'}</dd>
                </div>
                <div>
                  <dt>Kind of work</dt>
                  <dd>{gig.type === 'skilled' ? 'Skilled' : 'Hands-on'}</dd>
                </div>
                {gig.volunteers_needed && (
                  <div>
                    <dt>People needed</dt>
                    <dd>{gig.volunteers_needed}</dd>
                  </div>
                )}
              </dl>
              {over ? (
                <>
                  <p className="r-have" style={{ marginBottom: 14 }}>This gig has ended.</p>
                  <Link className="r-bt r-mt" to="/volunteer-opportunities/nigeria">
                    See open gigs
                  </Link>
                </>
              ) : (
              <Link className="r-bt r-mt" to={user ? `/dashboard/volunteer/gigs/${gig.id}/apply` : `/signup?role=volunteer&gig=${gig.id}`}>
                Apply
              </Link>
              )}
              {!user && !over && (
                <p className="r-have">
                  Have an account?{' '}
                  <Link className="r-ul" to={`/login?gig=${gig.id}`}>
                    Sign in
                  </Link>
                </p>
              )}
            </div>
            <MoreDates gig={gig} to={(one) => `/gig/${one.slug || one.id}`} />
            <div className="r-share">
              <ShareGigButton gigId={gig.id} slug={gig.slug} title={gig.title} buttonText="Share this gig" variant="outline" text={`Check out this volunteering opportunity on Ralvo: ${gig.title}`} />
            </div>
            {org && (
              <Link className="r-org" to={`/organization/${org.slug || org.user_id}`}>
                {org.logo_url ? <img src={org.logo_url} alt="" /> : <i aria-hidden="true">{org.name?.trim().charAt(0)}</i>}
                <span>
                  <b>{org.name}</b>
                  <small>{org.org_type || 'Organisation'}</small>
                  {verified && (
                    <small className="r-ver">
                      <Tick size={20} /> {org.checked_as === 'group' ? 'Checked with a letter and a call' : 'Verified'}
                    </small>
                  )}
                </span>
              </Link>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
};

export default PublicGigDetail;
