// Persist the delivery marker only after SMTP accepts the message.
export function createWizardEmailQueue({ store, send, persist, onError = console.error }) {
  let running = false;
  return async function flush() {
    if (running) return;
    running = true;
    try {
      for (const session of store.values()) {
        const contact = session.lead?.contact;
        if (!contact) continue;
        const fingerprint = `${contact.channel}:${contact.value}`;
        if (session.lead.emailedFor === fingerprint) continue;
        // A new contact can arrive while SMTP is awaiting a response.
        const snapshot = { ...session, lead: { ...session.lead, contact: { ...contact } } };
        try {
          if (await send(snapshot)) {
            session.lead.emailedFor = fingerprint;
            persist();
          }
        } catch (error) {
          onError('Wizard lead email failed:', error instanceof Error ? error.message : 'delivery failed');
        }
      }
    } finally {
      running = false;
    }
  };
}
