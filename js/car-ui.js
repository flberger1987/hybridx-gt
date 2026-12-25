// The car link on the diagnostics page: connect button, status line, notice and packets per second. The app shows it in
// its list of cars (car-list.js).
// Safety stays in the page: it gets onLinkEvent('lost' | 'restored' | 'closed' | 'user') and decides what to stop.
//   'lost' comes before the button or status change, so the page can arm the gas lock first.
//   'user' fires when the user presses Disconnect or Cancel, before the session sends its last packet.
// els: {connect, status, notice, rate}. Returns unbind().

export function setNotice(el, msg) { el.textContent = msg; el.classList.toggle('show', !!msg); }

const LABEL = { connected: 'Trennen', reconnecting: 'Abbrechen' };

export function bindCarUi({ session, els, onLinkEvent = () => {}, rateUnit = 'Pakete/s' }) {
  const label = els.connect.querySelector('span');
  const say = (text) => { els.status.textContent = text; els.status.classList.toggle('reconnecting', session.state === 'reconnecting'); };
  const rate = (text) => { els.rate.textContent = text; };
  rate('nicht verbunden');

  const offs = [
    session.on('state', ({ state, name, attempt }) => {
      label.textContent = LABEL[state] ?? 'Verbinden';
      if (state === 'connecting') { if (name) say(`verbinde mit ${name}…`); }
      else if (state === 'connected') say(name);
      else if (state === 'reconnecting') say(`verbinde neu… (Versuch ${attempt})`);
      else say('nicht verbunden');
      if (state !== 'connected') rate('nicht verbunden');
    }),
    session.on('lost', () => onLinkEvent('lost')),
    session.on('restored', () => onLinkEvent('restored')),
    session.on('closed', () => { say('getrennt'); onLinkEvent('closed'); }),
    session.on('error', (msg) => setNotice(els.notice, msg)),
    session.on('writeFailed', (msg) => say(`Sendefehler: ${msg}`)),
    session.on('rate', ({ sent, recv }) => rate(`${sent}↑ ${recv}↓ ${rateUnit}`)),
  ];

  els.connect.onclick = () => {
    const s = session.state;
    if (s === 'connected' || s === 'reconnecting') { onLinkEvent('user'); return session.disconnect(); }
    if (s === 'idle') { setNotice(els.notice, ''); return session.connect(); }
  };

  session.available().then(({ ok, reason }) => {
    if (reason) setNotice(els.notice, reason);
    if (!ok) { say('Bluetooth nicht verfügbar'); els.connect.disabled = true; }
  });

  return () => { for (const off of offs) off(); els.connect.onclick = null; };
}
