export {};

function initializeContact(): void {
  // The HTML mailto link also works without JavaScript. The provider handles sending.
  const mail = document.querySelector<HTMLAnchorElement>('#contact-mail');
  const address = document.querySelector<HTMLElement>('#contact-address');
  const copy = document.querySelector<HTMLButtonElement>('#contact-copy');
  const feedback = document.querySelector<HTMLElement>('#contact-feedback');
  const intro = document.querySelector<HTMLElement>('#contact-intro');
  if (!mail || !address || !copy || !feedback || !intro) return;
  const recipient = new URL(mail.href).pathname;
  address.textContent = recipient;
  address.hidden = copy.hidden = false;

  // Only the public listing identifier can enter a claim draft. Never copy a query
  // string into the subject, recipient or headers.
  const query = new URLSearchParams(location.search);
  if (location.pathname.startsWith('/contact/') && query.get('topic') === 'claim') {
    const id = query.get('listing') ?? '';
    const reference = /^[a-zA-Z0-9._:-]{1,80}$/.test(id) ? ' (' + id + ')' : '';
    const draft = 'I would like to claim or correct a Pulse listing' + reference + '.\r\n\r\nBusiness name and location: ';
    mail.href = 'mailto:' + recipient + '?subject=Pulse%20listing%20claim&body=' + encodeURIComponent(draft);
    intro.textContent =
      'To claim a Pulse listing, include your business name, location and the details you want to update.';
  }

  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(recipient);
      feedback.textContent = 'Email address copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(address);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      feedback.textContent = 'Copy the selected email address using your device’s Copy command.';
    }
  };
}

initializeContact();
