// Launch Radar — the page's whole behaviour. Vanilla JS over window.RADAR (data.js, written by
// main.ts from the same board the gate reads): a sortable, filterable board, a detail view per
// protocol with its pricing breakdown and farm plan, the already-trading set kept apart, and the
// method stated in full. Views are hash routes, so a filtered board or a protocol can be linked —
// and screenshotted — directly: #/board, #/board?category=Lending, #/protocol/<slug>, #/live, #/method.
'use strict';

const R = window.RADAR;
const app = document.getElementById('app');

/* ---------- formatting ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const commas = (n) => Math.round(n).toLocaleString('en-US');
function fmtUsd(v) {
  if (v === null || v === undefined) return '—';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${commas(v)}`;
}
const fmtFull = (v) => (v === null || v === undefined ? '—' : `$${commas(v)}`);
function fmtPct(v) {
  if (v === null || v === undefined) return '<span class="flat">—</span>';
  const cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
  return `<span class="${cls}">${v > 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
}
function fmtAge(days) {
  if (days === null || days === undefined) return 'unknown';
  if (days >= 730) return `${(days / 365).toFixed(1)} yr`;
  if (days >= 60) return `${Math.round(days / 30.44)} mo`;
  return `${days} d`;
}
const fmtMult = (m) => `${Number(m).toFixed(3)}×`;
const catName = (r) => r.category ?? 'Uncategorised';

/* ---------- routing ---------- */
function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [path, query] = hash.split('?');
  const params = new URLSearchParams(query ?? '');
  const parts = path.split('/').filter((p) => p.length > 0);
  return { parts, params };
}
function boardHash(f) {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.category) p.set('category', f.category);
  if (f.chain) p.set('chain', f.chain);
  if (f.watch) p.set('watch', '1');
  if (f.sort && f.sort !== 'rank') p.set('sort', f.sort);
  if (f.dir && f.dir !== 'asc') p.set('dir', f.dir);
  const s = p.toString();
  return `#/board${s ? `?${s}` : ''}`;
}
function setTab(name) {
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
}

/* ---------- masthead + footer ---------- */
function chrome() {
  const c = R.counts;
  document.getElementById('mast-stats').innerHTML = [
    [commas(c.protocols), 'protocols scanned'],
    [commas(c.board), 'pre-token ranked'],
    [commas(c.watchlist), 'on the watchlist'],
    [fmtUsd(R.rows.reduce((n, r) => n + r.implied_value_usd, 0)), 'total implied value'],
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  document.getElementById('foot').textContent =
    `Model ${R.model_version}: every implied value is priced from the snapshot's own figures — no protocol is named or special-cased. ` +
    `Data: ${R.source}. A protocol here "records no token" in that data; that is not proof it has none. ` +
    `An implied value is this radar's claim about what a launch would be worth if the protocol's record stayed as it is — not a prediction that a token will be issued.`;
}

/* ---------- board ---------- */
const SORTS = {
  rank: (r) => r.rank, name: (r) => r.name.toLowerCase(), tvl: (r) => r.tvl_usd,
  change: (r) => r.change_7d ?? -Infinity, age: (r) => r.age_days ?? -1,
  multiple: (r) => r.category_multiple, implied: (r) => r.implied_value_usd, cost: (r) => r.farm_cost_usd,
  baserate: (r) => r.token_base_rate_pct, perfarm: (r) => r.implied_per_farm_dollar,
};
function boardFilters(params) {
  return {
    q: params.get('q') ?? '', category: params.get('category') ?? '', chain: params.get('chain') ?? '',
    watch: params.get('watch') === '1', sort: params.get('sort') ?? 'rank', dir: params.get('dir') ?? 'asc',
  };
}
function applyFilters(f) {
  let rows = R.rows;
  if (f.watch) rows = rows.filter((r) => r.watchlist);
  if (f.category) rows = rows.filter((r) => catName(r) === f.category);
  if (f.chain) rows = rows.filter((r) => r.chains.includes(f.chain));
  if (f.q) {
    const q = f.q.toLowerCase();
    rows = rows.filter((r) => r.name.toLowerCase().includes(q) || catName(r).toLowerCase().includes(q) || r.slug.includes(q));
  }
  const key = SORTS[f.sort] ?? SORTS.rank;
  const sign = f.dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => sign * (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.rank - b.rank));
}
function renderBoard(params) {
  setTab('board');
  const f = boardFilters(params);
  const rows = applyFilters(f);
  const categories = [...new Set(R.rows.map(catName))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  const top = [...R.rows].sort((a, b) => a.rank - b.rank).slice(0, 5);
  const maxImplied = top.length > 0 ? top[0].implied_value_usd : 1;
  const th = (label, key, cls) => {
    const arrow = f.sort === key ? (f.dir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="${cls ?? ''}" data-sort="${key}">${label}${arrow}</th>`;
  };
  app.innerHTML = `
    <p class="lede">The snapshot holds <b>${commas(R.counts.protocols)} protocols</b>. <b>${commas(R.counts.tokenized)} already have a token</b> and are
    kept apart, on the Already trading tab. Of the rest, <b>${commas(R.counts.board)} pass the launch screen</b> — no token recorded, and not a wrapped,
    staked or versioned product of one that trades — and are ranked here by implied value. Every one of the <b>${R.counts.watchlist} watchlist</b>
    protocols (TVL at or above ${fmtUsd(R.floor_usd)}) is on the board; the other ${R.counts.early} are early finds below that floor.</p>
    <section class="panel top-strip"><h2>Every protocol accounted for</h2>
      <p class="note">The snapshot's ${commas(R.counts.protocols)} protocols divide without remainder: <b>${commas(R.counts.board)} ranked</b> here,
      <b>${commas(R.counts.tokenized)} already record a token</b> (the ${commas(R.counts.live)} largest trade on the next tab), and
      <b>${commas(R.set_aside.reduce((n, s) => n + s.count, 0))} set aside</b> by the launch screen —
      ${R.set_aside.map((s) => `${commas(s.count)} ${esc(s.reason)}`).join(' · ')}.
      And the pricing is checked against the record it prices from: leave-one-out, the category multiples predict
      ${commas(R.validation.peers_tested)} traded protocols' market caps with a median error of ${R.validation.median_abs_error_pct}%.</p>
    </section>
    <section class="panel top-strip"><h2>Top of the board — implied value</h2>
      ${top.map((r) => `<div class="bar-row" data-slug="${esc(r.slug)}"><span class="bar-name">#${r.rank} ${esc(r.name)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(2, (r.implied_value_usd / maxImplied) * 100).toFixed(1)}%"></span></span><span class="bar-val">${fmtUsd(r.implied_value_usd)}</span></div>`).join('')}
    </section>
    <form class="panel controls" id="controls">
      <input type="search" id="f-q" placeholder="Search name or category" value="${esc(f.q)}">
      <select id="f-category"><option value="">All categories</option>${categories.map((c) => `<option ${c === f.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="f-chain"><option value="">All chains</option>${chains.map((c) => `<option ${c === f.chain ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" id="f-watch" ${f.watch ? 'checked' : ''}> Watchlist only</label>
      <span class="count-note">${rows.length} of ${R.counts.board} shown</span>
    </form>
    <table class="board"><thead><tr>
      ${th('#', 'rank', 'num')}${th('Protocol', 'name')}${th('Chains', '')}${th('TVL', 'tvl', 'num')}
      ${th('7d', 'change', 'num')}${th('Age', 'age', 'num')}${th('Multiple', 'multiple', 'num')}
      ${th('Implied value', 'implied', 'num')}${th('Base rate', 'baserate', 'num')}${th('Value / farm $', 'perfarm', 'num')}${th('Farm cost', 'cost', 'num')}
    </tr></thead><tbody>
    ${rows.map((r) => `<tr data-slug="${esc(r.slug)}" class="${r.rank <= 3 ? 'top' : ''}">
      <td class="rank">${r.rank}</td>
      <td><span class="pname">${esc(r.name)}</span>${r.watchlist ? '<span class="badge wl">Watchlist</span>' : '<span class="badge early">Early</span>'}<span class="pcat">${esc(catName(r))}</span></td>
      <td class="chains">${esc(r.chains.slice(0, 2).join(', '))}${r.chains.length > 2 ? ` +${r.chains.length - 2}` : ''}</td>
      <td class="num">${fmtUsd(r.tvl_usd)}</td><td class="num">${fmtPct(r.change_7d)}</td>
      <td class="num">${fmtAge(r.age_days)}</td><td class="num">${fmtMult(r.category_multiple)}</td>
      <td class="num implied">${fmtUsd(r.implied_value_usd)}</td><td class="num">${r.token_base_rate_pct}%</td>
      <td class="num">${fmtUsd(r.implied_per_farm_dollar)}</td><td class="num">≈$${r.farm_cost_usd}</td>
    </tr>`).join('')}
    </tbody></table>
    ${rows.length === 0 ? '<div class="panel empty">No protocol matches that filter. Loosen it — the radar holds more than the watchlist.</div>' : ''}`;
  const go = () => {
    location.hash = boardHash({
      q: document.getElementById('f-q').value.trim(),
      category: document.getElementById('f-category').value,
      chain: document.getElementById('f-chain').value,
      watch: document.getElementById('f-watch').checked,
      sort: f.sort, dir: f.dir,
    });
  };
  document.getElementById('controls').addEventListener('change', go);
  document.querySelectorAll('th[data-sort]').forEach((el) => el.addEventListener('click', () => {
    const key = el.dataset.sort;
    if (!key) return;
    const dir = f.sort === key && f.dir === 'asc' ? 'desc' : 'asc';
    location.hash = boardHash({ ...f, sort: key, dir });
  }));
  app.querySelectorAll('[data-slug]').forEach((el) => el.addEventListener('click', () => { location.hash = `#/protocol/${el.dataset.slug}`; }));
}

/* ---------- detail ---------- */
function renderDetail(slug) {
  setTab('board');
  const r = R.rows.find((row) => row.slug === slug);
  if (r === undefined) { renderBoard(new URLSearchParams()); return; }
  const peers = R.peers[catName(r)] ?? [];
  const stat = R.categories.find((c) => c.category === catName(r));
  app.innerHTML = `
    <a class="back" href="#/board">← Back to the board</a>
    <div class="detail-head">
      <div><h2>${esc(r.name)}</h2>
        <div class="sub">${esc(catName(r))} · rank #${r.rank} of ${R.counts.board} · ${r.watchlist ? 'on the house watchlist' : 'early find, below the watchlist floor'} · records no token</div></div>
      <div class="big-value"><span>Implied launch value</span><b>${fmtFull(r.implied_value_usd)}</b></div>
    </div>
    <div class="tiles">
      <div class="tile"><span>TVL</span><b>${fmtFull(r.tvl_usd)}</b></div>
      <div class="tile"><span>TVL change, 7d</span><b>${r.change_7d === null ? '—' : `${r.change_7d > 0 ? '+' : ''}${r.change_7d.toFixed(1)}%`}</b></div>
      <div class="tile"><span>Tokenless for</span><b>${r.age_days === null ? 'unknown' : `${commas(r.age_days)} days`}</b></div>
      <div class="tile"><span>Tracked since</span><b>${esc(r.listed_at ?? 'not reported')}</b></div>
      <div class="tile"><span>Chains</span><b>${r.chains.length}</b></div>
      <div class="tile"><span>Category multiple</span><b>${fmtMult(r.category_multiple)}</b></div>
      <div class="tile"><span>Launch base rate</span><b>${r.token_base_rate_pct}% of ${commas(r.token_base_rate_n)}</b></div>
      <div class="tile"><span>Implied per farm $</span><b>${fmtUsd(r.implied_per_farm_dollar)}</b></div>
    </div>
    <div class="cols">
      <section class="panel card"><h3>How this price is built <small>— recompute it from the snapshot</small></h3>
        <table class="kv">
          <tr><td class="k">TVL</td><td class="v">${fmtFull(r.tvl_usd)}</td></tr>
          <tr><td class="k">× category multiple (${r.category_peers} traded peer${r.category_peers === 1 ? '' : 's'}${stat ? `, median cap/TVL ${stat.median_ratio}` : ''})</td><td class="v">${fmtMult(r.category_multiple)}</td></tr>
          <tr><td class="k">= base value</td><td class="v">${fmtFull(r.base_usd)}</td></tr>
          <tr><td class="k">× momentum (7d TVL ${r.change_7d === null ? 'unreported' : `${r.change_7d.toFixed(1)}%`})</td><td class="v">${fmtMult(r.momentum_multiplier)}</td></tr>
          <tr><td class="k">× maturity (${r.age_days === null ? 'age unknown, counted as 365d' : `${commas(r.age_days)} days tokenless`})</td><td class="v">${fmtMult(r.maturity_multiplier)}</td></tr>
          <tr><td class="k">× breadth (${r.chains.length} chain${r.chains.length === 1 ? '' : 's'}: ${esc(r.chains.join(', '))})</td><td class="v">${fmtMult(r.breadth_multiplier)}</td></tr>
          <tr><td class="k">× size (TVL ${fmtUsd(r.tvl_usd)} vs the $100M reference)</td><td class="v">${fmtMult(r.size_multiplier)}</td></tr>
          <tr class="total"><td>Implied value</td><td class="v">${fmtFull(r.implied_value_usd)}</td></tr>
          <tr><td class="k">Uncertainty band (category peers' interquartile range)</td><td class="v">${fmtFull(r.implied_low_usd)} – ${fmtFull(r.implied_high_usd)}</td></tr>
        </table>
        <p class="note">${peers.length === 0
          ? `No protocol in ${esc(catName(r))} has a traded token in the snapshot, so this row is priced at the global median multiple (${fmtMult(R.global_multiple)}) until the category sets its own price.`
          : `The multiple comes from ${esc(catName(r))}'s own traded protocols, shrunk toward the global median by how few of them there are — it is the market's price for a dollar of TVL in this category, not a number picked for ${esc(r.name)}.`}</p>
        ${peers.length > 0 ? `<h3>Traded peers in ${esc(catName(r))}</h3>
        <table class="kv">${peers.map((p) => `<tr><td class="k">${esc(p.name)}${p.symbol ? ` (${esc(p.symbol)})` : ''}</td><td class="v">${fmtUsd(p.mcap_usd)} cap · ${fmtMult(p.ratio)}</td></tr>`).join('')}</table>` : ''}
      </section>
      <section class="panel card"><h3>The farm plan <small>— before any launch</small></h3>
        <ol class="steps">${r.steps.map((s) => `<li><p>${esc(s.text)}</p><span class="chips"><span class="chip">Cost <b>${esc(s.cost)}</b></span><span class="chip">Time <b>${esc(s.time)}</b></span></span></li>`).join('')}</ol>
        <p class="plan-total">Out of pocket ≈ <b>$${r.farm_cost_usd}</b> in gas and fees · <b>$${r.farm_capital_usd}</b> of capital at work in the position (still yours) · one wallet, about ten minutes a week.</p>
        <p class="note">Set against the price above, that is <b>${fmtUsd(r.implied_per_farm_dollar)} of implied launch value per $1</b> the plan spends — the cheapest positioning on the board is not always the dearest launch, and this row's ratio is on the board for every protocol. The base rate counts, among ${esc(catName(r))} protocols tracked at least as long as this one, the share that already record a token: the record's frequency, not a forecast for ${esc(r.name)}.</p>
        <p class="note">Farming is positioning, not a promise: the protocol may never issue a token, and nothing here says it will. The plan only puts the wallet where a launch, if one comes, would find it.</p>
      </section>
    </div>`;
}

/* ---------- already trading ---------- */
function renderLive() {
  setTab('live');
  app.innerHTML = `
    <p class="lede">These protocols' tokens <b>already trade</b>, so the radar never ranks them: it shows the market's own
    value for them. They matter to the board twice over — their market cap per dollar of TVL is what prices each category
    on the board, and a wrapped or staked product of one of them is not a launch still to come.</p>
    <table class="board"><thead><tr><th>Protocol</th><th>Symbol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Cap / TVL</th><th class="num">7d</th></tr></thead><tbody>
    ${R.live.map((p) => `<tr><td><span class="pname">${esc(p.name)}</span></td><td class="chains">${esc(p.symbol ?? '—')}</td><td class="chains">${esc(p.category ?? '—')}</td>
      <td class="num">${fmtUsd(p.tvl_usd)}</td><td class="num">${fmtUsd(p.mcap_usd)}</td><td class="num">${p.ratio === null ? '—' : fmtMult(p.ratio)}</td><td class="num">${fmtPct(p.change_7d)}</td></tr>`).join('')}
    </tbody></table>`;
}

/* ---------- method ---------- */
function renderMethod() {
  setTab('method');
  app.innerHTML = `
    <div class="method">
    <h2>How the pricing works</h2>
    <p>The radar reads one sealed snapshot of every protocol DefiLlama tracks at or above $5M of TVL — ${commas(R.counts.protocols)} protocols,
    fetched ${esc(R.as_of)} — and answers one question: <b>if this protocol issued its token at the value its own record supports, what would
    that launch be worth, and what should a reader do to be positioned for it?</b> It does not predict whether or when a token is issued.</p>
    <h3>Who gets ranked</h3>
    <p>A protocol is ranked when it <b>records no token</b> (no market cap, no CoinGecko id, no symbol in its record) and is <b>not a product of
    one that trades</b>: not a bridge, liquid staking or restaking wrapper, not a versioned pool of another protocol, not an exchange's own
    product, and carrying no whole word wrapped, staked or staking in its name. That screen is the house watchlist's own rule, applied to the
    whole snapshot — so the board holds all ${R.counts.watchlist} watchlist protocols and ${R.counts.early} early finds below the ${fmtUsd(R.floor_usd)} floor.
    Protocols whose token already trades are shown apart, at market value.</p>
    <h3>The price of a launch</h3>
    <div class="formula">multiple = shrink(category median of market cap / TVL) toward the global median ${fmtMult(R.global_multiple)},
         by peer count w = n / (n + 5), clamped to [0.03×, 1.25×]
implied  = TVL × multiple × momentum × maturity × breadth × size
momentum = 1 + clamp(7d TVL change, −50%, +100%) × 0.30
maturity = 0.75 + 0.45 × (1 − e^(−age in days / 540))   (age unknown counts as 365 days)
breadth  = 1 + 0.015 × min(chains − 1, 8)
size     = clamp(1 + 0.06 × (log10(TVL) − 8), 0.82, 1.22)
band     = the same price with the category multiple set at its peers' Q1 and Q3 ratios</div>
    <ul>
      <li><b>TVL</b> is the protocol's size today — the thing a launch price is built on.</li>
      <li><b>The category multiple</b> is the market's own price for a dollar of TVL in that line of business, read off the protocols in the
      same category whose tokens already trade. A category with one traded peer barely moves off the global median; one with fifteen sets its own price.</li>
      <li><b>Momentum</b> pays up to +30% for a protocol growing into its launch, and takes up to 15% off one shrinking away from it.</li>
      <li><b>Maturity</b> pays for time served tokenless: a protocol that has run for years with no token has a product worth pricing; the curve
      saturates, so age alone never carries a row.</li>
      <li><b>Breadth</b> pays a little for each chain a protocol already runs on — a launch lands on every one of them at once.</li>
      <li><b>Size</b> pays a bounded premium for scale: each tenfold of TVL over the $100M reference adds 6%, and small protocols are
      discounted symmetrically, because large liquid launches clear at prices micro-TVL names cannot.</li>
      <li><b>The uncertainty band</b> on every row reprices it with the category multiple at its traded peers' first and third quartile
      ratios — wide where a category's peers disagree about what TVL is worth, narrow where they cluster.</li>
      <li><b>The launch base rate</b> on every row counts, among the protocols in its category tracked at least as long as it has been,
      the share that already record a token — the record's own frequency of launches at that age, shown so a reader can weigh a high
      implied value against how often launches in that line of business actually arrive. It never enters the price.</li>
    </ul>
    <p>No protocol's name appears anywhere in the model. The same function prices rank 1 and rank ${R.counts.board}, and every detail view shows
    its row's arithmetic in full, so any implied value on the board can be recomputed from the snapshot by hand.</p>
    <h3>Checked against the record</h3>
    <p>A pricing model earns its board by pricing what already happened. Priced leave-one-out — each traded protocol valued from its
    category's other peers alone, with the same winsorising, shrinkage and clamps the board uses — the multiples predict the market caps
    of ${commas(R.validation.peers_tested)} traded protocols with a median absolute error of ${R.validation.median_abs_error_pct}%, and a
    protocol's own cap/TVL lands inside the interquartile band its category's other peers set ${R.validation.within_band_pct}% of the
    time. The band on each board row is that same interquartile range, so a row's band is exactly as honest as its category's peers
    are consistent — no wider, and no narrower.</p>
    <h3>Every protocol accounted for</h3>
    <p>The snapshot's ${commas(R.counts.protocols)} protocols divide without remainder: ${commas(R.counts.tokenized)} already record a token
    and are never ranked; of the ${commas(R.counts.pre_token)} that record none, ${commas(R.counts.board)} pass the launch screen and are
    ranked, and ${commas(R.set_aside.reduce((n, s) => n + s.count, 0))} are set aside —
    ${R.set_aside.map((s) => `${commas(s.count)} as ${esc(s.reason)}`).join('; ')}. Nothing is dropped silently: a protocol a reader
    cannot find on the board is on the Already trading tab, or named here with the reason it was set aside.</p>
    <h3>Category multiples in force</h3>
    <table class="cats"><thead><tr><th>Category</th><th class="num">Traded peers</th><th class="num">Median cap / TVL</th><th class="num">Q1 – Q3 cap / TVL</th><th class="num">Multiple used</th></tr></thead><tbody>
    ${R.categories.map((c) => `<tr><td>${esc(c.category)}</td><td class="num">${c.peers}</td><td class="num">${c.median_ratio === null ? '—' : fmtMult(c.median_ratio)}</td><td class="num">${c.q1_ratio === null ? '—' : `${fmtMult(c.q1_ratio)} – ${fmtMult(c.q3_ratio)}`}</td><td class="num">${fmtMult(c.multiple)}</td></tr>`).join('')}
    </tbody></table>
    <p class="note">Categories with no traded peer in the snapshot price at the global median, ${fmtMult(R.global_multiple)}.</p>
    <h3>The farm plans</h3>
    <p>Each row's plan is generated from its own record — the action its category calls for, on the first chain it names, with capital sized to
    its TVL, a weekly qualifying action, a hold window set by its age, a second surface where it has one, and the claim-safety step every farm
    needs. Every step states what it costs and how long it takes; the capital in a position is the reader's own money at work, and the plan
    says so, separately from the gas it actually spends. Gas is priced per chain, not as one flat number: a transaction on Ethereum mainnet
    is budgeted at about $12, on an Ethereum L2 or a high-throughput chain at about $1, on a mid-cost EVM chain at about $2 — so the same
    plan costs far more to run on mainnet than on an L2, and each step names the tier it assumes.</p>
    </div>`;
}

/* ---------- go ---------- */
function render() {
  const { parts, params } = route();
  if (parts[0] === 'protocol' && parts[1]) renderDetail(decodeURIComponent(parts[1]));
  else if (parts[0] === 'live') renderLive();
  else if (parts[0] === 'method') renderMethod();
  else renderBoard(params);
  window.scrollTo(0, 0);
}
chrome();
window.addEventListener('hashchange', render);
render();
