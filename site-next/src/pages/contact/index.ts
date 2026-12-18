import '../../shared/contact-forms';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('contact');
initializeSecondaryNavigation();

// Leave listing claims to the shared handler and use only known email subjects.
const topic = new URLSearchParams(location.search).get('topic');
const topics = document.querySelector<HTMLElement>('.contact-topics')!;
const mail = document.querySelector<HTMLAnchorElement>('#contact-mail')!;
const intro = document.getElementById('contact-intro')!;
const recipient = mail.href;
const options = topics.querySelectorAll<HTMLButtonElement>('button');
function choose(key:string) {
  options.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.topic === key)));
  const [subject, guidance] = key === 'investors'
    ? ['Investor enquiry', 'Tell us which company information you’d like to request and how we can reach you.']
    : key === 'support'
      ? ['Product support', 'For help with Pulse or an accessibility issue, include the page address and what went wrong.']
      : ['Business enquiry', 'Tell us about your business, the decision you need to make and where you could use help.'];
  intro.textContent = guidance;
  mail.href = recipient + '?subject=' + encodeURIComponent(subject);
}
if (topic !== 'claim') {
  topics.hidden = topic === 'investors';
  options.forEach(item => item.onclick = () => choose(item.dataset.topic!));
  if (topic === 'business' || topic === 'support' || topic === 'investors') choose(topic);
}
