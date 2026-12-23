import { supabase } from './supabase';

export const TOPICS = [
  { value: 'volunteer_support', label: 'I’m a volunteer and need help' },
  { value: 'org_support', label: 'I’m an organisation and need help' },
  { value: 'billing', label: 'Billing and plans' },
  { value: 'partnership', label: 'Working together' },
  { value: 'other', label: 'Something else' },
];

interface ContactMessage {
  name: string;
  email: string;
  topic: string;
  message: string;
}

/** Saves the message to the contact_messages table. Throws when it could not be saved. */
export const sendMessage = async ({ name, email, topic, message }: ContactMessage) => {
  const { error } = await supabase
    .from('contact_messages')
    .insert({ name: name.trim(), email: email.trim(), topic, message: message.trim() });
  if (error) throw error;
};
