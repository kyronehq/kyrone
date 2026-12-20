// Looping feature demos. Pure illustrations: every value here is made up for the animation
// and each card is labelled "Demo". Live data is only ever on the status board.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function cursorTo(card, el, dx = 0.5, dy = 0.5) {
  const c = card.querySelector('.cursor'), s = card.querySelector('.demo-screen').getBoundingClientRect(), r = el.getBoundingClientRect();
  c.style.left = `${r.left - s.left + r.width * dx}px`; c.style.top = `${r.top - s.top + r.height * dy}px`;
}
async function press(card, el) { cursorTo(card, el); await sleep(750); el.classList.add('press'); await sleep(220); el.classList.remove('press'); }
async function type(el, text, speed = 28) { el.textContent = ''; for (const ch of text) { el.textContent += ch; await sleep(speed); } }
const show = (el, on = true) => el.classList.toggle('on', on);

const SCENES = {
  async scan(card) {
    const q = s => card.querySelector(s);
    const connect = q('.js-c'), scan = q('.js-s'), sig = q('.sig'), sign = q('.js-sign'), bar = q('.prog b'), out = q('.js-out'), log = q('.js-log');
    connect.textContent = 'Connect wallet'; scan.style.opacity = .4; bar.style.width = '0'; out.textContent = ''; log.textContent = ''; show(sig, false);
    await sleep(500); await press(card, connect); connect.textContent = '0x4a1f…9c2e'; await sleep(400);
    scan.style.opacity = 1; await press(card, scan); show(sig); await sleep(500);
    await press(card, sign); show(sig, false); await sleep(300);
    for (let i = 1; i <= 5; i++) { log.textContent = `probe ${i}/5 · provider + official ×2`; bar.style.width = `${i * 20}%`; await sleep(520); }
    out.innerHTML = '<span class="ok-c">✓ 5/5 probes counted</span> · epoch 1'; await sleep(2600);
  },
  async compare(card) {
    const q = s => card.querySelector(s);
    const p = q('.js-p'), a = q('.js-a'), b = q('.js-b'), g = q('.js-g');
    const pairs = [
      ['Compute 4817 × 2963', '14272771', '14272771', '<span class="ok-c">same answer · gap 0.00</span>'],
      ['Next: 3, 7, 15, 31, ?', '63', '62', '<span class="bad-c">different · gap 0.41</span>'],
    ];
    for (const [prompt, x, y, verdict] of pairs) {
      a.textContent = ''; b.textContent = ''; g.innerHTML = '';
      await type(p, prompt, 24); await sleep(300);
      await Promise.all([type(a, x, 70), type(b, y, 90)]); await sleep(400);
      g.innerHTML = verdict; await sleep(2200);
    }
  },
  async board(card) {
    const rows = [...card.querySelectorAll('.row-m')], chips = rows.map(r => r.querySelector('.chipm')), n = card.querySelector('.js-n');
    rows.forEach(r => show(r, false)); chips.forEach(c => { c.className = 'chipm'; c.textContent = 'In progress'; });
    for (const r of rows) { show(r); await sleep(280); }
    for (let i = 0; i <= 240; i += 12) { n.textContent = i; await sleep(40); }
    const final = [['ok', 'Match'], ['ok', 'Match'], ['warn', 'Inconclusive'], ['bad', 'Mismatch']];
    for (let i = 0; i < chips.length; i++) { await sleep(450); chips[i].className = `chipm ${final[i][0]}`; chips[i].textContent = final[i][1]; }
    await sleep(2600);
  },
  async stake(card) {
    const q = s => card.querySelector(s);
    const amt = q('.js-amt'), btn = q('.js-st'), st = q('.js-status'), stake = q('.js-stake'), flag = q('.js-flag'), split = q('.split');
    amt.textContent = ''; st.className = 'chipm'; st.textContent = 'Not listed'; stake.textContent = '—'; show(flag, false); show(split, false);
    await sleep(400); await type(amt, '500 USDG', 60); await press(card, btn);
    st.textContent = 'Confirming…'; await sleep(900);
    st.className = 'chipm ok'; st.textContent = 'Passing'; stake.textContent = '500 USDG'; await sleep(1600);
    show(flag); st.className = 'chipm bad'; st.textContent = 'Flagged'; await sleep(1400);
    show(split); st.textContent = 'Slashed 20%'; stake.textContent = '400 USDG'; await sleep(2800);
  },
};

function start(card) {
  const scene = SCENES[card.dataset.demo];
  let running = false, visible = false;
  const loop = async () => { if (running) return; running = true; while (visible) { try { await scene(card); } catch { await sleep(1000); } } running = false; };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !reduced) loop(); }, { threshold: .35 }).observe(card);
}
document.querySelectorAll('.demo[data-demo]').forEach(start);
