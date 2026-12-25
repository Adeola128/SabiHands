import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import { useDraft } from '../../lib/draft';
import { asError, Broke } from '../../lib/plain';
import Wrong from '../help/Wrong';
import { supabase } from '../../lib/supabase';
import { gigClock } from '../../lib/gigs';
import { sayDay } from '../../lib/place';

interface Message { id: string; sender_id: string; content: string; created_at: string; image_url: string | null }

const pair = (a: string, b: string) => `and(user1_id.eq.${a},user2_id.eq.${b}),and(user1_id.eq.${b},user2_id.eq.${a})`;
/** The chat between two people: the one about this gig if there is one, or their latest */
export const findChat = async (me: string, them: string, gigId: string): Promise<string | null> => {
  const { data } = await supabase.from('conversations').select('id, gig_id').or(pair(me, them)).order('updated_at', { ascending: false });
  return (data?.find((one) => one.gig_id === gigId) ?? data?.[0])?.id ?? null;
};
export const sendTo = async (me: string, them: string, gigId: string, content: string, chat?: string | null): Promise<string> => {
  let id = chat ?? (await findChat(me, them, gigId));
  if (!id) {
    const { data, error } = await supabase.from('conversations').insert({ user1_id: me, user2_id: them, gig_id: gigId }).select('id').single();
    if (error?.message.includes('Rate limit')) throw new Error('You’ve started a lot of new chats today. Try again tomorrow.');
    if (error) throw new Broke('We couldn’t start the chat. Check your network and try again.');
    id = data.id as string;
  }
  const { error } = await supabase.from('messages').insert({ conversation_id: id, sender_id: me, content });
  if (error?.message.includes('blocked')) throw new Error('You can’t message them.');
  if (error) throw new Broke('That didn’t send. Check your network and try again.');
  await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', id);
  return id;
};

export const GigChat: React.FC<{ me: string; them: string; name: string; gigId: string; id?: string }> = ({ me, them, name, gigId, id }) => {
  const [chat, setChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  useDraft(`chat:${me}:${them}:${gigId}`, text.trim() ? text : null, setText);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const load = useCallback(async (known?: string | null) => {
    const found = known ?? (await findChat(me, them, gigId));
    setChat(found);
    if (!found) return setMessages([]);
    const { data } = await supabase.from('messages').select('id, sender_id, content, created_at, image_url').eq('conversation_id', found).order('created_at', { ascending: false }).limit(4);
    setMessages(((data ?? []) as Message[]).reverse());
    if (data?.some((one) => one.sender_id !== me)) await supabase.from('messages').update({ is_read: true }).eq('conversation_id', found).neq('sender_id', me).eq('is_read', false);
  }, [me, them, gigId]);
  useEffect(() => { void load(); }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const used = await sendTo(me, them, gigId, text.trim(), chat);
      setText('');
      await load(used);
    } catch (error) {
      setProblem(asError(error));
    }
    setBusy(false);
  };

  return (
    <section className="gp-card o5" id={id}>
      <h2>Messages</h2>
      {messages && messages.length > 0 ? (
        <div className="gp-msgs">
          {messages.map((one) => (
            <div key={one.id} className={`gp-msg${one.sender_id === me ? ' mine' : ''}`}>{one.content || 'Sent a picture'}<small>{one.sender_id === me ? 'You' : name}, {sayDay(one.created_at)}, {gigClock(one.created_at)}</small></div>
          ))}
        </div>
      ) : <p className="gp-soft">{messages ? `Nothing yet. Ask ${name} anything about this gig.` : 'Opening your messages'}</p>}
      <form className="gp-say" onSubmit={send}>
        <textarea aria-label={`Message ${name}`} placeholder="Write a message" rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="gp-btn small" disabled={!text.trim() || busy} aria-label="Send message"><Send size={19} aria-hidden="true" /></button>
      </form>
      <Wrong error={problem} page="Send a message" />
      {chat && <Link className="gp-link" to={`/dashboard/messages?chat=${chat}`}>See the whole chat</Link>}
    </section>
  );
};
