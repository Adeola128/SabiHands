import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import GigRow, { gigPlace } from '../../components/gig/GigRow';
import { useAuth } from '../../contexts/AuthContext';
import { plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import '../../redesign/gigpage.css';
import './org.css';

type Tab = ReturnType<typeof gigPlace>;
const TABS: [Tab, string][] = [['next', 'Coming up'], ['draft', 'Drafts'], ['past', 'Past']];
const EMPTY: Record<Tab, [string, string]> = {
  next: ['Nothing coming up', 'Say what you need and when. People near you will see it.'],
  draft: ['No drafts', 'If you stop halfway through a gig, save it and it waits here.'],
  past: ['Nothing here yet', 'When a gig is over it moves here. You can post it again in a few taps.'],
};

const ManageGigs: React.FC = () => {
  const { user } = useAuth();
  const [gigs, setGigs] = useState<any[] | null>(null);
  const [tab, setTab] = useState<Tab>('next');
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [asking, setAsking] = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    let old = false;
    setFailed(false);
    void (async () => {
      const { data: org, error: orgError } = await supabase.from('organizations').select('id').eq('user_id', user.id).maybeSingle();
      const { data, error } = org ? await supabase.from('gigs').select('*, applications(id, status, attendance(attended)), certificates(id)').eq('organization_id', org.id) : { data: [], error: orgError };
      if (old) return;
      if (error || !data) return setFailed(true);
      // What's next is on top. Past gigs start with the latest.
      const when = (gig: any) => (gig.date_start ? Date.parse(gig.date_start) : Infinity);
      const sorted = [...data].sort((a, b) => (gigPlace(a) === 'past' && gigPlace(b) === 'past' ? when(b) - when(a) : when(a) - when(b)));
      setGigs(sorted);
      setTab(TABS.map(([one]) => one).find((one) => sorted.some((gig) => gigPlace(gig) === one)) ?? 'next');
    })();
    return () => { old = true; };
  }, [user, tries]);

  if (failed) return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (!gigs) return <LoadingScreen message="Loading your gigs" fullScreen={false} />;

  const remove = async (gig: any) => {
    setAsking(null);
    const { error } = await supabase.from('gigs').delete().eq('id', gig.id);
    if (error) return void toast.error(plain(error, 'We couldn’t delete it. Try again.'));
    setGigs((was) => was!.filter((one) => one.id !== gig.id));
    toast.success('Draft deleted');
  };
  const shown = gigs.filter((gig) => gigPlace(gig) === tab);

  return (
    <div className="gp og">
      <header className="og-top"><h1>Your gigs</h1><Link className="gp-btn mint" to="/dashboard/org/gigs/new"><Plus size={20} strokeWidth={2.8} aria-hidden="true" />Post a gig</Link></header>
      {gigs.length > 0 && <div className="og-tabs" role="group" aria-label="Which gigs?">{TABS.map(([one, label]) => <button key={one} type="button" aria-pressed={tab === one} onClick={() => setTab(one)}>{label}<span>{gigs.filter((gig) => gigPlace(gig) === one).length}</span></button>)}</div>}
      {shown.length ? (
        <div className="og-list">{shown.map((gig) => <GigRow key={gig.id} gig={gig} also={gig.status === 'draft' && <button type="button" className="gp-btn small light" aria-label={`Delete ${gig.title || 'this draft'}`} onClick={() => setAsking(gig)}><Trash2 size={18} aria-hidden="true" />Delete</button>} />)}</div>
      ) : (
        <section className="og-empty"><h2>{gigs.length ? EMPTY[tab][0] : 'Post your first gig'}</h2><p>{gigs.length ? EMPTY[tab][1] : EMPTY.next[1]}</p>{tab === 'next' && <Link className="gp-btn" to="/dashboard/org/gigs/new">Post a gig</Link>}</section>
      )}
      <ConfirmModal isOpen={!!asking} title="Delete this draft?" message="You can’t get it back." confirmText="Delete it" onCancel={() => setAsking(null)} onConfirm={() => void remove(asking)} />
    </div>
  );
};

export default ManageGigs;
