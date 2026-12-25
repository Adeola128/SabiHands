import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { TOPICS, sendMessage } from '../lib/contact';
import { Field, Problem, Send } from '../redesign/fields';
import { focusFirstProblem } from '../redesign/helpers';
import { Doorway } from '../redesign/PageParts';
import { checkEmail, checkName } from '../redesign/validation';
import '../redesign/auth.css';
import '../redesign/pages.css';

const LINKEDIN = 'https://www.linkedin.com/company/ralvo1/';

const Contact: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const { user } = useAuth();

  const problems = {
    name: checkName(name),
    email: checkEmail(email),
    topic: topic ? '' : 'Choose what it’s about.',
    message: message.trim() ? '' : 'Write your message.',
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTried(true);
    setFailed(false);
    if (busy || focusFirstProblem(event.currentTarget, problems)) return;
    setBusy(true);
    try {
      await sendMessage({ name, email, topic, message });
      setDone(true);
    } catch (error) {
      console.error('Could not send the message', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const wrong = (key: 'topic' | 'message') =>
    tried && problems[key] ? (
      <p className="r-er" id={`${key}-problem`}>
        {problems[key]}
      </p>
    ) : null;

  return (
    <div className="rv r-pg">
      <Helmet>
        <title>Contact Us | Ralvo</title>
        <meta name="description" content="Write to Ralvo about volunteering, your organisation, billing or working together." />
        <link rel="canonical" href="https://www.ralvo.com.ng/contact" />
      </Helmet>
      <section className="r-talk">
        <div className="r-say3">
          <h1>
            Knock.
            <br />
            We’ll answer.
          </h1>
          <Doorway photo="pair" alt="Two friends back to back with their phones, one giving a thumbs up" />
        </div>
        <div className="ac r-form">
          {done ? (
            <div role="status">
              <h2>Message sent</h2>
              <p>
                Thank you, {name.trim().split(' ')[0]}. We’ll reply to <b>{email.trim()}</b>.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <h2>Write to us</h2>
              {user && <p>You’re signed in, so <Link to="/dashboard/help">ask in Help</Link> and the answer comes back there.</p>}
              {failed && (
                <Problem>
                  Your message didn’t send. It’s still here, so you can try again, or write to us on{' '}
                  <a href={LINKEDIN} target="_blank" rel="noreferrer">
                    LinkedIn
                  </a>
                  .
                </Problem>
              )}
              <Field id="name" label="Full name" autoComplete="name" maxLength={120} value={name} onChange={setName} check={checkName} sent={tried} />
              <Field
                id="email"
                type="email"
                label="Email address"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={200}
                value={email}
                onChange={setEmail}
                check={checkEmail}
                sent={tried}
              />
              <div className="r-fd2">
                <label htmlFor="topic">What’s it about?</label>
                <select
                  id="topic"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  aria-invalid={tried && !!problems.topic}
                  aria-describedby="topic-problem"
                >
                  <option value="">Choose one</option>
                  {TOPICS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {wrong('topic')}
              </div>
              <div className="r-fd2">
                <label htmlFor="message">Message</label>
                <textarea
                  id="message"
                  rows={5}
                  maxLength={4000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  aria-invalid={tried && !!problems.message}
                  aria-describedby="message-problem"
                />
                {wrong('message')}
              </div>
              <Send busy={busy} busyLabel="Sending">
                Send message
              </Send>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};

export default Contact;
