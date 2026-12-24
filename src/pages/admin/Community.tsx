import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { act, adminCall, ago, many, useAdmin } from '../../lib/admin';
import { Ask, Card, Empty, Face, Head, Wait } from './ui';

interface Comment { id: string; content: string; created_at: string; author_id: string; author: string }
interface Post extends Comment { image_url: string | null; likes: number; comments: Comment[] }
interface Report { id: string; reason: string; created_at: string; content: string; sender_id: string; sender: string; reporter_id: string; reporter: string }

const Community: React.FC = () => {
  const { data, error, reload } = useAdmin<{ posts: Post[]; reports: Report[] }>('admin_community');
  const [params, setParams] = useSearchParams();
  const [asking, setAsking] = useState<{ id: string; comment: boolean; text: string } | null>(null);
  const reports = params.get('tab') === 'reports';
  if (!data) return <><Head title="Community" /><Wait error={error} retry={reload} /></>;
  return (
    <>
      <Head title="Community" text="Posts people make, and messages they report. You only see a private message if someone reports it." />
      <div className="hq-chips" role="group" aria-label="Show">
        <button aria-pressed={!reports} onClick={() => setParams({}, { replace: true })}>Posts<span>{data.posts.length}</span></button>
        <button aria-pressed={reports} onClick={() => setParams({ tab: 'reports' }, { replace: true })}>Reported messages<span>{data.reports.length}</span></button>
      </div>
      {reports ? (
        data.reports.length ? data.reports.map((one) => (
          <Card key={one.id} title={`Reported for: ${one.reason}`} text={`${one.reporter}, ${ago(one.created_at)}`}>
            <blockquote className="hq-long">{one.content}</blockquote>
            <div className="hq-actions">
              <Link className="hq-btn" to={`/hq/people/${one.sender_id}`}>Open {one.sender}</Link>
              <button className="hq-btn quiet" onClick={async () => (await act(adminCall('admin_close_report', { report: one.id }), 'Report closed')) && reload()}>Close report</button>
            </div>
          </Card>
        )) : <section className="hq-card"><Empty title="No reported messages" /></section>
      ) : data.posts.length ? data.posts.map((post) => (
        <article className="hq-card hq-post" key={post.id}>
          <header><Face name={post.author} /><span><Link to={`/hq/people/${post.author_id}`}><b>{post.author}</b></Link><small>{ago(post.created_at)}, {many(post.likes, 'like')}</small></span>
            <button className="hq-btn quiet" onClick={() => setAsking({ id: post.id, comment: false, text: post.content })}>Delete</button></header>
          <p className="hq-long">{post.content}</p>
          {post.image_url && <img className="hq-photo" src={post.image_url} alt="" loading="lazy" />}
          {post.comments.length > 0 && <ul>{post.comments.map((one) => (
            <li key={one.id}><span><Link to={`/hq/people/${one.author_id}`}><b>{one.author}</b></Link> {one.content}</span><button className="hq-text" onClick={() => setAsking({ id: one.id, comment: true, text: one.content })}>Delete</button></li>
          ))}</ul>}
        </article>
      )) : <section className="hq-card"><Empty title="Nobody has posted yet" /></section>}
      <Ask open={!!asking} title={`Delete this ${asking?.comment ? 'comment' : 'post'}?`} yes="Delete" danger onClose={() => setAsking(null)} onYes={async () => {
        const ok = await act(adminCall('admin_delete_post', { post: asking?.id, comment: asking?.comment }), 'Deleted');
        if (ok) void reload();
        return ok;
      }}><blockquote>{asking?.text.slice(0, 200)}</blockquote><p>You can’t undo this.{asking && !asking.comment && ' Its comments go too.'}</p></Ask>
    </>
  );
};

export default Community;
