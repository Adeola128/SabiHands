import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Crumbs } from '../redesign/PageParts';
import { img } from '../redesign/helpers';
import '../redesign/pages.css';

interface GuideLayoutProps {
  title: string;
  description: string;
  slug: string;
  author?: string;
  publishDate?: string;
  children: React.ReactNode;
}

const GuideLayout: React.FC<GuideLayoutProps> = ({ 
  title, 
  description, 
  slug, 
  author = 'Ralvo Editorial Team', 
  publishDate = '2026-08-29',
  children 
}) => {
  const url = `https://www.ralvo.com.ng/guides/${slug}`;
  const isoDate = new Date(publishDate).toISOString();
  
  return (
    <div className="rv r-pg">
      <Helmet>
        <title>{title} &mdash; Ralvo Guides</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={url} />
        
        <script type="application/ld+json">
          {`
            {
              "@context": "https://schema.org",
              "@type": "Article",
              "headline": "${title}",
              "description": "${description}",
              "image": "https://www.ralvo.com.ng/og-image.png",
              "author": {
                "@type": "Organization",
                "name": "${author}"
              },
              "publisher": {
                "@type": "Organization",
                "name": "Ralvo",
                "logo": {
                  "@type": "ImageObject",
                  "url": "https://www.ralvo.com.ng/logo.png"
                }
              },
              "datePublished": "${isoDate}",
              "dateModified": "${isoDate}",
              "mainEntityOfPage": {
                "@type": "WebPage",
                "@id": "${url}"
              }
            }
          `}
        </script>
      </Helmet>

      <section className="r-top2">
        <div className="r-in">
          <Crumbs trail={[['Guides', '/guides']]} here={title} />
          <h1 className="r-long">{title}</h1>
          <p className="r-lead">{description}</p>
        </div>
      </section>

      <article className="r-sec">
        <div className="r-in r-art">
          <div className="r-prose">{children}</div>
          <aside>
            <img src={img('friends')} alt="" loading="lazy" />
            <b>Ready to try it?</b>
            <p>Join free and pick your first gig.</p>
            <Link className="r-bt r-mt" to="/signup?role=volunteer">
              Join free
            </Link>
          </aside>
        </div>
      </article>
    </div>
  );
};

export default GuideLayout;
