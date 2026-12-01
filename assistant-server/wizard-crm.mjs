export function wizardContactPayload(session) {
  const { contact } = session.lead;
  const reply = contact.replyContact || contact.value;
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reply) ? reply : undefined;
  const phone = !email && /^\+?[\d\s()-]{10,25}$/.test(reply) ? reply : undefined;
  return {
    name: session.brief.companyName || session.brief.niche,
    phone, email, source: '/create', topicLabel: 'Конструктор сайта',
    message: [`Контакт ${contact.channel}: ${contact.value}`, JSON.stringify(session.brief)].join('\n'),
    builderDraft: session.draft,
  };
}

const fingerprint = contact => JSON.stringify([contact.channel, contact.value, contact.replyContact || '']);

// Persist each successful channel independently so another channel's failure cannot duplicate it.
export function createWizardCrmQueue({ store, senders, persist, onError = console.error }) {
  let running = false;
  return async function flush() {
    if (running || !Object.keys(senders).length) return;
    running = true;
    try {
      for (const session of store.values()) {
        const contact = session.lead?.contact;
        if (!contact) continue;
        const key = fingerprint(contact);
        const snapshot = { ...session, lead: { ...session.lead, contact: { ...contact } } };
        const delivered = session.lead.crmDeliveredFor ??= {};
        for (const [channel, send] of Object.entries(senders)) {
          if (delivered[channel] === key) continue;
          try {
            if (!await send(snapshot)) throw new Error('delivery not confirmed');
            delivered[channel] = key;
            persist();
          } catch (error) {
            session.lead.attempts = (session.lead.attempts || 0) + 1;
            onError(`Wizard CRM ${channel} failed:`, error instanceof Error ? error.message : 'delivery failed');
          }
        }
        session.lead.status = fingerprint(session.lead.contact) === key
          && Object.keys(senders).every(channel => delivered[channel] === key) ? 'synced' : 'pending';
        persist();
      }
    } finally { running = false; }
  };
}
