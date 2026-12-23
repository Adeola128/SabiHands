import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Closing } from '../redesign/PageParts';
import { img } from '../redesign/helpers';
import '../redesign/pages.css';

const About: React.FC = () => (
  <div className="rv r-pg">
    <Helmet>
      <title>About Us &mdash; Built for the Nigerian Hustle | Ralvo</title>
      <meta name="description" content="Ralvo is Nigeria's volunteer matching and verification platform. We turn real gigs into verifiable proof to help young Nigerians build a track record employers trust." />
      <link rel="canonical" href="https://www.ralvo.com.ng/about" />
      <script type="application/ld+json">
        {`
          {
            "@context": "https://schema.org",
            "@type": "AboutPage",
            "name": "About Ralvo",
            "description": "Ralvo is Nigeria's volunteer matching and verification platform.",
            "url": "https://www.ralvo.com.ng/about"
          }
        `}
      </script>
    </Helmet>

    <section className="r-say2">
      <div className="r-in">
        <h1>Showing up should count for something.</h1>
      </div>
      <img src={img('selfie')} alt="Five friends sitting on a wall, posing for a selfie" />
    </section>

    <section className="r-sec">
      <div className="r-in r-qa">
        <h2>Why Ralvo exists</h2>
        <div className="r-prose">
          <p>
            Every young graduate in Nigeria hears it. You can’t get hired without experience, and you can’t get experience
            without being hired.
          </p>
          <p>
            At the same time, NGOs, community projects and growing companies need good people for short pieces of work. Most of
            them look for help in WhatsApp groups.
          </p>
          <p>
            Ralvo brings the two together. An organisation posts a gig. A volunteer comes and does the work. Then the volunteer
            leaves with a certificate that proves it, with no need to chase anyone for a signature.
          </p>
        </div>
      </div>
    </section>

    <section className="r-big">
      <div className="r-in">
        <p>We’re building a track record for a generation of young Nigerians.</p>
      </div>
    </section>

    <section className="r-sec">
      <div className="r-in r-duo2">
        <img src={img('women')} alt="Three young women laughing and dancing" loading="lazy" />
        <div>
          <h2>Made for here</h2>
          <p>
            Many volunteering platforms were built for other countries, and for office skills only. Ralvo was built for Nigeria.
            It has work you do with your hands on a Saturday, and work you do from your laptop.
          </p>
          <p>We check the organisations, so you know who you’re going to meet.</p>
        </div>
      </div>
    </section>

    <Closing title="There’s room for you." text="Join as a volunteer, or bring your organisation." to="/signup" label="Join Ralvo" />
  </div>
);

export default About;
