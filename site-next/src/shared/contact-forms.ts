/** Original j1/Ofe validation. No request, storage, or backend submission. */
const notSent = 'Not sent. This form is not connected to a service yet.';
const clean = (value: FormDataEntryValue | null, limit: number): string =>
  (typeof value === 'string' ? value : '').replace(/[<>]/g, '').trim().slice(0, limit);
const dispose: (() => void)[] = [];

/** Pulse "Claim it" links: /contact/?topic=claim&listing=…&name=…&comune=… prefill the form (values set as text, never HTML). */
const query = new URLSearchParams(location.search);
if (query.get('topic') === 'claim') {
  const form = document.querySelector('form');
  const set = (name: string, value: string) => { const el = form?.querySelector<HTMLInputElement>(`[name="${name}"]`); if (el && value) el.value = value; };
  const business = clean(query.get('name'), 120), comune = clean(query.get('comune'), 80);
  set('service', 'Claim a Pulse listing');
  set('listing', clean(query.get('listing'), 80));
  set('company', business);
  set('message', `I own or manage ${business}${comune ? ` in ${comune}` : ''}. Please verify my listing. Corrections (address, phone, website, email): `);
}
for (const form of document.querySelectorAll<HTMLFormElement>('form')) {
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const status = form.querySelector<HTMLElement>('[role="status"]');
  const handleSubmit = (event: SubmitEvent): void => {
    event.preventDefault();
    const data = new FormData(form);
    const values = {
      name: clean(data.get('name'), 120),
      email: clean(data.get('email'), 200),
      company: clean(data.get('company'), 120),
      service: clean(data.get('service'), 80),
      message: clean(data.get('message'), 4000),
      listing: clean(data.get('listing'), 80),
      updates: data.get('updates') === 'yes', // separate, unticked opt-in: required for marketing emails
    };
    const errors: Partial<Record<'name' | 'email' | 'message', string>> = {};
    if (!values.name) errors.name = 'Please add your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) errors.email = 'Please add a valid work email.';
    if (values.message.length < 10) errors.message = 'Please add a message.';
    for (const key of ['name', 'email', 'message'] as const) {
      const field = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${key}"]`);
      if (!field) continue;
      const id = `${field.id}-error`;
      form.querySelector(`[id="${id}"]`)?.remove();
      field.setAttribute('aria-invalid', String(Boolean(errors[key])));
      field.removeAttribute('aria-describedby');
      if (errors[key]) {
        const feedback = document.createElement('p');
        feedback.id = id;
        feedback.className = 'mt-2 font-mono text-xs text-signal';
        feedback.textContent = errors[key]!;
        field.insertAdjacentElement('afterend', feedback);
        field.setAttribute('aria-describedby', id);
      }
    }
    const first = (['name', 'email', 'message'] as const).find(key => errors[key]);
    if (status) status.textContent = first ? '' : notSent;
    if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };
  form.addEventListener('submit', handleSubmit);
  if (submit) submit.disabled = false;
  dispose.push(() => { form.removeEventListener('submit', handleSubmit); if (submit) submit.disabled = true; });
}
if (import.meta.hot) import.meta.hot.dispose(() => dispose.forEach(cleanup => cleanup()));
