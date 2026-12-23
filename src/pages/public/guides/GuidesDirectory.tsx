import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { img } from '../../../redesign/helpers';
import '../../../redesign/pages.css';

const guides = [
  {
    title: 'How to volunteer in Nigeria with no experience',
    description: 'A practical guide to finding and securing your first volunteer role in Nigeria without prior experience. Build your track record from scratch.',
    slug: 'volunteer-in-nigeria-with-no-experience',
    readTime: '5 minutes',
    category: 'Getting started',
    photo: 'proof'
  },
  {
    title: 'How to find legitimate NGO volunteer opportunities',
    description: 'Learn how to verify NGOs, avoid scams, and find legitimate organizations making a real impact in Nigeria.',
    slug: 'verify-ngo',
    readTime: '4 minutes',
    category: 'Staying safe',
    photo: 'health'
  }
];

const GuidesDirectory: React.FC = () => {
  return (
    <div className="rv r-pg">
      <Helmet>
        <title>Practical Guides for Volunteers & NGOs &mdash; Ralvo</title>
        <meta name="description" content="Explore our library of practical guides on volunteering in Nigeria, finding remote gigs, verifying NGOs, and building your professional track record." />
        <link rel="canonical" href="https://www.ralvo.com.ng/guides" />
        <script type="application/ld+json">
          {`
            {
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              "name": "Practical Guides for Volunteers & NGOs",
              "description": "Explore our library of practical guides on volunteering in Nigeria, finding remote gigs, verifying NGOs, and building your professional track record.",
              "mainEntity": {
                "@type": "ItemList",
                "itemListElement": [
                  ${guides.map((g, i) => `{
                    "@type": "ListItem",
                    "position": ${i + 1},
                    "url": "https://www.ralvo.com.ng/guides/${g.slug}"
                  }`).join(',\n                  ')}
                ]
              }
            }
          `}
        </script>
      </Helmet>

      <section className="r-top2">
        <div className="r-in">
          <h1>Guides</h1>
          <p className="r-lead">Short reads to help you start well, stay safe and get noticed.</p>
        </div>
      </section>

      <section className="r-sec">
        <div className="r-in r-two">
          {guides.map((guide) => (
            <Link key={guide.slug} className="r-way r-read" to={`/guides/${guide.slug}`}>
              <img src={img(guide.photo)} alt="" loading="lazy" />
              <span>
                <small>
                  {guide.category}, {guide.readTime}
                </small>
                <b>{guide.title}</b>
                {guide.description}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};

export default GuidesDirectory;
