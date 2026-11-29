// The launch radar's model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug on the snapshot's watchlist (the floor, never the ceiling) and adds the
// pre-token protocols below the floor that pass the same wrapped/staked/versioned screen the house
// applied to the watchlist itself: the early rows a radar exists to find. A protocol is pre-token when
// its record carries no token (no market cap, no CoinGecko id, no symbol); protocols whose token already
// trades are never ranked here — the dashboard shows them apart, at the market's own values.
//
// Implied value is priced from the snapshot's own comparables, never from a list of names:
//
//   multiple   the category's own price of TVL. For every category, take the protocols in it whose
//              token already trades, form each one's market cap / TVL, winsorise to [0.005, 6] and
//              take the median; shrink it toward the global median (0.169 on this snapshot) by the
//              peer count, w = n / (n + 5), and clamp the result to [0.03, 1.25]. A category with one
//              traded peer barely moves the price; a category with fifteen sets it.
//   base       = tvl_usd x multiple
//   momentum   = 1 + clamp(change_7d, -50, 100) / 100 x 0.30   (unreported change counts as 0)
//   maturity   = 0.75 + 0.45 x (1 - exp(-age_days / 540))     (age unknown counts as 365 days)
//   breadth    = 1 + 0.015 x min(chains - 1, 8)
//   size       = clamp(1 + 0.06 x (log10(tvl_usd) - 8), 0.82, 1.22): a protocol ten times the
//              $100m reference size prices 6% higher, one a hundred times smaller 12% lower —
//              large, liquid launches clear at a premium, micro-TVL names at a discount.
//   implied    = max(1, round(base x momentum x maturity x breadth x size))
//
// Every row also carries an uncertainty band: the category's interquartile range of traded
// price/TVL ratios (Q1..Q3), shrunk toward the global median by the same peer-count weight and
// repriced through the identical adjustments, so implied_low_usd..implied_high_usd is the range
// the category's own middle half of peers would price this protocol at — wide for categories
// whose peers disagree, narrow where they cluster.
//
// The same function prices every row, watchlist and early alike, and each row carries its own
// breakdown, so a reader can recompute any implied value on the page from the snapshot's figures.
//
// Model comps-3 adds three things the earlier rounds lacked, each computed from the same sealed
// snapshot and stated on the dashboard's method view:
//
//   backtest   the multiple model is checked against the record it prices from: every traded
//              protocol is priced leave-one-out, from its category's other peers alone, and the
//              dashboard reports the median absolute error and how often a peer's own ratio
//              lands inside its category's interquartile band. A model that cannot price the
//              protocols that already launched has no business pricing the ones that have not.
//   base rate  each row carries its category's launch base rate: of the protocols in its
//              category tracked at least as long as it has been, the share that already record
//              a token. A base rate from the record, never a forecast for the row itself.
//   accounting every protocol in the snapshot is accounted for on the page: ranked on the
//              board, already trading, or set aside with the screen's reason named — and each
//              row states its implied value per dollar its farm plan spends, so a reader can
//              compare what a farm costs against what the launch it positions for is priced at.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard's method view states them. */
export const MODEL = {
  version: 'comps-3',
  shrink_peers: 5,
  ratio_floor: 0.005,
  ratio_cap: 6,
  multiple_floor: 0.03,
  multiple_cap: 1.25,
  momentum_weight: 0.3,
  momentum_floor: -50,
  momentum_cap: 100,
  maturity_base: 0.75,
  maturity_gain: 0.45,
  maturity_tau_days: 540,
  unknown_age_days: 365,
  breadth_per_chain: 0.015,
  breadth_max_extra: 8,
  size_per_decade: 0.06,
  size_reference_log10: 8,
  size_floor: 0.82,
  size_cap: 1.22,
} as const;

/** One category's comparable set: its traded peers and the multiple they set. */
export interface CategoryStat {
  category: string;
  peers: number;
  median_ratio: number | null;
  multiple: number;
  /** Interquartile range of the category's traded price/TVL ratios, and the shrunk multiples they imply. */
  q1_ratio: number | null;
  q3_ratio: number | null;
  multiple_low: number;
  multiple_high: number;
}

/** A farm step before it is flattened to a board string: the action, its cost and its time. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
  /** The step's out-of-pocket dollars (gas and fees, never the capital a position returns). */
  cost_usd: number;
}

/** One row of board.json: a ranked pre-token protocol with its model breakdown and farm plan. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  token_status: 'pre-token';
  implied_value_usd: number;
  category_multiple: number;
  category_peers: number;
  base_usd: number;
  momentum_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  size_multiplier: number;
  /** Uncertainty band from the category's interquartile peer range, repriced identically. */
  implied_low_usd: number;
  implied_high_usd: number;
  category_q1_ratio: number | null;
  category_q3_ratio: number | null;
  farm_capital_usd: number;
  farm_cost_usd: number;
  farm_steps: string[];
  /** Launch base rate: of the row's category peers tracked at least as long, the share already tokenised. */
  token_base_rate_pct: number;
  token_base_rate_n: number;
  /** Implied value per dollar the row's farm plan spends out of pocket: the farm's price of positioning. */
  implied_per_farm_dollar: number;
}

/** Why one pre-token protocol was set aside by the launch screen, in the dashboard's words. */
export interface SetAside {
  reason: string;
  count: number;
}

/** The multiple model checked against its own record: leave-one-out over the traded protocols. */
export interface Validation {
  peers_tested: number;
  median_abs_error_pct: number;
  within_band_pct: number;
}

/** A protocol whose token already trades: shown at the market's value, never ranked. */
export interface LiveRow {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  ratio: number | null;
  change_7d: number | null;
}

/** One traded peer of a category, for a detail view's comparable table. */
export interface PeerRow {
  name: string;
  symbol: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

/** The dashboard's compact row: the board row plus its structured farm plan. */
export interface RadarRow extends Omit<BoardRow, 'farm_steps'> {
  steps: FarmStep[];
}

/** Everything the dashboard renders, written beside the page as data.js. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  counts: {
    protocols: number;
    tokenized: number;
    pre_token: number;
    watchlist: number;
    board: number;
    early: number;
    live: number;
  };
  global_multiple: number;
  categories: CategoryStat[];
  rows: RadarRow[];
  live: LiveRow[];
  peers: Record<string, PeerRow[]>;
  /** Every pre-token protocol the screen set aside, grouped by the reason it was set aside. */
  set_aside: SetAside[];
  /** The pricing model leave-one-out backtest over the snapshot's traded protocols. */
  validation: Validation;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function quantile(sortedValues: number[], q: number): number {
  if (sortedValues.length === 1) return sortedValues[0]!;
  const pos = (sortedValues.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedValues[lo]!;
  return sortedValues[lo]! + (sortedValues[hi]! - sortedValues[lo]!) * (pos - lo);
}

/** Whole days from `listedAt` to the snapshot's `asOf`, clamped at zero; null when either is unusable. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORDS = new Set(['wrapped', 'staked', 'staking']);
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_HEADS = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Whether a pre-token protocol is a launch candidate of its own, not a wrapped, staked, bridged or
 * versioned product of one whose token already trades: the watchlist's own screen, applied below the
 * floor as well, so the early rows are held to the same rule as the rows the house kept.
 */
export function isLaunchCandidate(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  const words = p.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 0);
  if (words.some((w) => WRAPPED_WORDS.has(w))) return false;
  if (EXCHANGE_HEADS.some((head) => p.name === head || p.name.startsWith(`${head} `))) return false;
  return true;
}

const categoryOf = (p: SnapshotProtocol): string => p.category ?? 'Uncategorised';

/** Per-chain out-of-pocket gas tiers in USD for one ordinary protocol transaction, by chain family. */
export interface ChainGas { tier: string; perTx: number }
const L2_CHAINS = new Set(['Arbitrum', 'Base', 'Optimism', 'Linea', 'Scroll', 'zkSync Era', 'Unichain', 'Mantle', 'Blast', 'Mode', 'Zora', 'Fraxtal', 'Taiko', 'Starknet']);
const CHEAP_CHAINS = new Set(['Solana', 'Sui', 'Aptos', 'TON', 'Near', 'Sei', 'Sonic', 'Monad', 'Hyperliquid L1', 'Plasma', 'Arc', 'Robinhood Chain']);
const MID_CHAINS = new Set(['Binance', 'Polygon', 'Avalanche', 'Fantom', 'Celo', 'xDai', 'Cronos', 'Berachain', 'Tron', 'Ripple', 'Cardano']);
export function chainGas(chain: string): ChainGas {
  if (chain === 'Ethereum') return { tier: 'Ethereum mainnet (expensive)', perTx: 12 };
  if (L2_CHAINS.has(chain)) return { tier: 'Ethereum L2 (cheap)', perTx: 1 };
  if (CHEAP_CHAINS.has(chain)) return { tier: 'high-throughput chain (very cheap)', perTx: 1 };
  if (chain === 'Bitcoin') return { tier: 'Bitcoin (fee-market)', perTx: 4 };
  if (MID_CHAINS.has(chain)) return { tier: 'mid-cost EVM chain', perTx: 2 };
  return { tier: 'standard chain', perTx: 3 };
}

/** Every category's traded peers, their median ratio and the shrunk multiple that prices the board. */
export function categoryStats(snapshot: Snapshot): { stats: Map<string, CategoryStat>; globalMedian: number } {
  const ratiosByCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, MODEL.ratio_floor, MODEL.ratio_cap);
    all.push(ratio);
    const key = categoryOf(p);
    const list = ratiosByCategory.get(key);
    if (list === undefined) ratiosByCategory.set(key, [ratio]);
    else list.push(ratio);
  }
  const globalMedian = all.length > 0 ? median(all) : 0;
  const sortedAll = [...all].sort((a, b) => a - b);
  const globalQ1 = sortedAll.length > 0 ? quantile(sortedAll, 0.25) : globalMedian;
  const globalQ3 = sortedAll.length > 0 ? quantile(sortedAll, 0.75) : globalMedian;
  const stats = new Map<string, CategoryStat>();
  for (const [category, ratios] of ratiosByCategory) {
    const med = median(ratios);
    const sorted = [...ratios].sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const w = ratios.length / (ratios.length + MODEL.shrink_peers);
    const shrink = (v: number, gv: number): number => round4(clamp(w * v + (1 - w) * gv, MODEL.multiple_floor, MODEL.multiple_cap));
    stats.set(category, {
      category,
      peers: ratios.length,
      median_ratio: round4(med),
      multiple: shrink(med, globalMedian),
      q1_ratio: round4(q1),
      q3_ratio: round4(q3),
      multiple_low: shrink(q1, globalQ1),
      multiple_high: shrink(q3, globalQ3),
    });
  }
  return { stats, globalMedian, globalQ1, globalQ3 };
}

/** The multiple a category prices at: its own shrunk median, or the global median when it has no traded peer. */
function multipleFor(
  category: string,
  stats: Map<string, CategoryStat>,
  globalMedian: number,
  globalQ1 = globalMedian,
  globalQ3 = globalMedian,
): { multiple: number; peers: number; low: number; high: number; q1: number | null; q3: number | null } {
  const stat = stats.get(category);
  if (stat !== undefined) return { multiple: stat.multiple, peers: stat.peers, low: stat.multiple_low, high: stat.multiple_high, q1: stat.q1_ratio, q3: stat.q3_ratio };
  const c = (v: number): number => round4(clamp(v, MODEL.multiple_floor, MODEL.multiple_cap));
  return { multiple: c(globalMedian), peers: 0, low: c(globalQ1), high: c(globalQ3), q1: round4(globalQ1), q3: round4(globalQ3) };
}

/** The size adjustment: log-linear in TVL around the $100m reference, bounded to [0.82, 1.22]. */
export function sizeMultiplier(tvlUsd: number): number {
  if (!(tvlUsd > 0)) return MODEL.size_floor;
  return round4(clamp(1 + MODEL.size_per_decade * (Math.log10(tvlUsd) - MODEL.size_reference_log10), MODEL.size_floor, MODEL.size_cap));
}

/** One protocol's full pricing: the multiple, the base and the three adjustments behind its implied value. */
export function price(
  p: SnapshotProtocol,
  asOf: string,
  stats: Map<string, CategoryStat>,
  globalMedian: number,
  globalQ1 = globalMedian,
  globalQ3 = globalMedian,
): { implied: number; multiple: number; peers: number; base: number; momentum: number; maturity: number; breadth: number; size: number; impliedLow: number; impliedHigh: number; q1: number | null; q3: number | null; age: number | null } {
  const band = multipleFor(categoryOf(p), stats, globalMedian, globalQ1, globalQ3);
  const { multiple, peers } = band;
  const base = p.tvl_usd * multiple;
  const growth = clamp(p.change_7d ?? 0, MODEL.momentum_floor, MODEL.momentum_cap);
  const momentum = 1 + (growth / 100) * MODEL.momentum_weight;
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? MODEL.unknown_age_days;
  const maturity = MODEL.maturity_base + MODEL.maturity_gain * (1 - Math.exp(-ageForModel / MODEL.maturity_tau_days));
  const breadth = 1 + MODEL.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra);
  const size = sizeMultiplier(p.tvl_usd);
  const adjust = momentum * maturity * breadth * size;
  const implied = Math.max(1, Math.round(base * adjust));
  const impliedLow = Math.max(1, Math.round(p.tvl_usd * band.low * adjust));
  const impliedHigh = Math.max(implied, Math.round(p.tvl_usd * band.high * adjust));
  return { implied, multiple, peers, base: Math.round(base), momentum: round4(momentum), maturity: round4(maturity), breadth: round4(breadth), size, impliedLow, impliedHigh: Math.max(impliedLow, impliedHigh), q1: band.q1, q3: band.q3, age };
}

/** How much capital one farm position puts to work, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 25_000_000) return 75;
  return 50;
}

/** How long a position must be held to count, from the protocol's age: younger protocols, longer windows. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase when it names none. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's core farming action, in words a reader can follow, with its gas estimate. */
function coreAction(p: SnapshotProtocol, capital: number, chain: string): { text: string; gas: number } {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('derivative') || c.includes('perp')) return { text: `Trade one small perpetual position in ${name} on ${chain} with $${capital} of margin, hedged or sized so a 20% move cannot liquidate it, and leave margin parked there.`, gas: 9 };
  if (c.includes('option')) return { text: `Buy one small, far-dated option through ${name} on ${chain} for about $${Math.round(capital / 3)} of premium and hold it to expiry.`, gas: 7 };
  if (c.includes('prediction')) return { text: `Take a $${capital} position across two or three markets on ${name} (${chain}) and hold the shares until the markets settle.`, gas: 5 };
  if (c.includes('yield aggregator') || c.includes('liquidity manager')) return { text: `Deposit $${capital} of USDC into ${name}'s flagship auto-compounding vault on ${chain} and keep the vault receipt in the wallet.`, gas: 7 };
  if (c.includes('yield')) return { text: `Deposit $${capital} of USDC into ${name}'s main yield vault on ${chain} and keep the shares while yield accrues.`, gas: 6 };
  if (c.includes('index')) return { text: `Mint $${capital} of ${name}'s headline index token on ${chain} and hold the index position in the wallet.`, gas: 7 };
  if (c.includes('launchpad')) return { text: `Commit $${capital} across one or two launches on ${name} (${chain}) and keep any allocation tokens the wallet receives.`, gas: 6 };
  if (c.includes('privacy')) return { text: `Make one shielded deposit of about $${Math.round(capital / 2)} through ${name} on ${chain} and hold the shielded balance for the hold window.`, gas: 8 };
  if (c.includes('synthetic')) return { text: `Mint about $${Math.round(capital / 2)} of a synthetic asset in ${name} on ${chain} against $${capital} of collateral and keep both sides open.`, gas: 9 };
  if (c.includes('farm')) return { text: `Stake $${capital} of liquidity into ${name}'s longest-running farm on ${chain} and keep the staking position open.`, gas: 7 };
  if (c.includes('locker')) return { text: `Lock a small LP or token position through ${name} on ${chain} for one full lock term.`, gas: 5 };
  if (c.includes('staking pool') || c.includes('staking')) return { text: `Stake $${capital} of the chain's asset in ${name}'s pool on ${chain} and keep the pooled receipt in the wallet.`, gas: 5 };
  if (c.includes('cross chain') || c.includes('bridge')) return { text: `Bridge $${capital} of USDC through ${name} to ${chain} and back once, then leave the balance working on ${chain}.`, gas: 7 };
  if (c.includes('algo') || c.includes('dual-token')) return { text: `Mint $${capital} of ${name}'s algorithmic stablecoin on ${chain} against its collateral asset and hold the minted balance.`, gas: 8 };
  if (c.includes('card')) return { text: `Order ${name}'s card, load it with $${capital} on ${chain} and make one ordinary purchase with it.`, gas: 3 };
  if (c.includes('anchor') || c.includes('decentralized btc') || c.includes('btc')) return { text: `Wrap or deposit about $${capital} of BTC value through ${name} on ${chain} and hold the BTC-backed token it issues.`, gas: 6 };
  if (c.includes('cdp manager')) return { text: `Open a managed $${capital} collateral vault through ${name} on ${chain} and let its manager run the position for the hold window.`, gas: 8 };
  if (c.includes('curator') || c.includes('allocator')) return { text: `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the vault shares in the wallet.`, gas: 6 };
  if (c.includes('lend')) return { text: `Supply $${capital} of USDC to ${name} on ${chain}, then borrow about $${Math.round(capital / 5)} against it and repay within the week, so the wallet shows both sides of the market.`, gas: 8 };
  if (c.includes('cdp')) return { text: `Open a $${capital} collateral position in ${name} on ${chain} and mint a small amount of its stablecoin against it.`, gas: 8 };
  if (c.includes('dex')) return { text: `Provide $${capital} of liquidity to ${name}'s most-used pool on ${chain} and leave the position open.`, gas: 7 };
  if (c.includes('rwa')) return { text: `Complete ${name}'s onboarding on ${chain} and mint $${capital} of its yield-bearing asset.`, gas: 5 };
  if (c.includes('chain')) return { text: `Bridge $${capital} of USDC to ${name}'s chain and make it the wallet's home chain for this farm: hold the balance there and use one native app.`, gas: 6 };
  if (c.includes('payment')) return { text: `Fund the wallet with $${capital} on ${chain} and route one real payment or deposit through ${name}.`, gas: 4 };
  if (c.includes('insurance')) return { text: `Buy about $${capital} of cover from ${name} on ${chain} and keep the policy to its term.`, gas: 5 };
  if (c.includes('staking') || c.includes('restak')) return { text: `Stake $${capital} of the chain's asset through ${name} on ${chain} and keep the staking receipt in the wallet.`, gas: 5 };
  if (c.includes('stable') || c.includes('wrapper')) return { text: `Deposit $${capital} of the underlying stablecoin into ${name} on ${chain} and hold the wrapped balance it returns.`, gas: 5 };
  if (c.includes('leveraged')) return { text: `Open one small leveraged position in ${name} on ${chain} with $${capital} of margin, sized so a 20% move cannot liquidate it.`, gas: 9 };
  if (c.includes('basis') || c.includes('cede')) return { text: `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and keep the shares.`, gas: 6 };
  if (c.includes('collateral')) return { text: `Deposit $${capital} of a collateral asset into ${name} on ${chain} and leave it supplied.`, gas: 6 };
  if (c.includes('governance')) return { text: `Deposit $${capital} into ${name} on ${chain} and take part in one incentive round or vote it runs.`, gas: 5 };
  return { text: `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`, gas: 6 };
}

/** The recurring weekly action for the category: continuing use, not a single deposit. */
function weeklyAction(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('derivative') || c.includes('perp')) return `Place one small trade a week in ${name} on ${chain}, alternating long and short, and keep margin parked there between trades.`;
  if (c.includes('prediction')) return `Add a small position in one new market on ${name} each week and let settled markets close out on ${chain}.`;
  if (c.includes('yield')) return `Compound or top up the ${name} vault by about $10 each week on ${chain}, rather than withdrawing yield.`;
  if (c.includes('launchpad')) return `Take part in one new launch on ${name} each week it runs one, with a small fixed commitment on ${chain}.`;
  if (c.includes('index')) return `Rebalance the ${name} index position once a week — a small mint or redeem on ${chain} — so the holding stays active.`;
  if (c.includes('lend')) return `Add or repay a small amount in ${name} each week — a top-up, a partial borrow or a repayment on ${chain}.`;
  if (c.includes('dex')) return `Make one swap of about $10 through ${name} on ${chain} each week, in alternating directions.`;
  if (c.includes('curator') || c.includes('allocator')) return `Top the ${name} vault up by about $10 each week, or move the shares between two of its vaults on ${chain}.`;
  if (c.includes('chain')) return `Make one transaction a week inside ${name}'s own apps — a swap, a name registration or a small transfer.`;
  return `Make one qualifying action in ${name} each week — a top-up, a claim of accrued yield or a small rebalance on ${chain}.`;
}

/**
 * A protocol's farm plan: six steps, each an action with what it costs and how long it takes, derived
 * from the protocol's own record — its category, its chains, its TVL and its age — never from a
 * hand-written list of names. The plan's out-of-pocket cost is the gas and fees; the capital is a
 * position the farmer still holds, and the row says so.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = chainGas(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.round(hold / 7));
  const core = coreAction(p, capital, chain);
  // Core actions bundle several transactions; price them from this chain's own per-transaction tier.
  const coreGas = Math.max(1, Math.round((core.gas / 6) * gas.perTx));
  const secondGas = p.chains.length > 1 ? chainGas(p.chains[1]!) : null;
  const second = p.chains.length > 1
    ? { text: `Repeat a smaller version of the position on ${p.chains[1]}, the protocol's second chain, with about $${Math.round(capital / 2)}: two chains of activity read as a user, not a tourist. Gas there runs about $${secondGas!.perTx} per transaction (${secondGas!.tier}).`, cost: `about $${Math.round(capital / 2)} of capital and $${Math.max(1, secondGas!.perTx)} of gas`, time: '15 minutes', cost_usd: Math.max(1, secondGas!.perTx) }
    : { text: `Open the protocol's governance forum or vote page and take part once — a vote, a comment with the farm wallet, or a delegation.`, cost: 'about $1 of gas', time: '10 minutes', cost_usd: 1 };
  return [
    {
      text: `Start from a fresh wallet that holds only what this farm needs, its seed phrase written down offline; never farm from a wallet that holds your main funds. Fund it on ${chain}, a ${gas.tier} network where one transaction costs about $${gas.perTx}.`,
      cost: `under $${gas.perTx + 1} of gas to fund it`,
      time: '5 minutes',
      cost_usd: gas.perTx,
    },
    {
      text: core.text,
      cost: `$${capital} of capital (still yours, in the position) and about $${coreGas} of gas on ${chain} (${gas.tier}, about $${gas.perTx} per transaction)`,
      time: '15 minutes to set up',
      cost_usd: coreGas,
    },
    {
      text: weeklyAction(p, chain),
      cost: `about $${gas.perTx} of gas a week on ${chain}`,
      time: '10 minutes a week',
      cost_usd: gas.perTx * weeks,
    },
    {
      text: `Hold the position for at least ${hold} days without withdrawing, so the activity appears in more than one weekly snapshot of the protocol.`,
      cost: `the $${capital} stays in the position; nothing further to pay`,
      time: `${hold} days`,
      cost_usd: 0,
    },
    second,
    {
      text: `Check the protocol's own announcements page before claiming anything, claim only from a link it publishes, and log the wallet, dates and transactions in a farm diary.`,
      cost: 'nothing to check; never pay a fee to claim',
      time: '10 minutes',
      cost_usd: 0,
    },
  ];
}

/** A step as one board string: its action, then its cost and time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and re-check the protocol's own page each week.`;
  return s;
}

/**
 * Why the launch screen set a pre-token protocol aside, or null when it is a candidate: the same
 * tests isLaunchCandidate applies, named one by one so the dashboard can account for every
 * protocol the snapshot holds instead of letting the unranked remainder go unexplained.
 */
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return null;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return 'a bridge, staking or restaking category';
  if (VERSIONED.test(p.name)) return 'a versioned product of another protocol';
  const words = p.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 0);
  if (words.some((w) => WRAPPED_WORDS.has(w))) return 'a name carrying wrapped, staked or staking';
  if (EXCHANGE_HEADS.some((head) => p.name === head || p.name.startsWith(`${head} `))) return "an exchange's own product";
  return null;
}

/**
 * A row's launch base rate: of the protocols in its category that DefiLlama has tracked at
 * least as long as this one, the share that already record a token. A category with fewer
 * than five such protocols falls back to the whole snapshot's rate at the same age. The
 * figure is the record's base rate for launches at this age, not a forecast for this row.
 */
export function tokenBaseRate(snapshot: Snapshot, p: SnapshotProtocol, age: number | null): { pct: number; n: number } {
  const cat = categoryOf(p);
  const atLeastAsOld = (q: SnapshotProtocol): boolean => {
    if (age === null) return true;
    const qa = ageDays(snapshot.as_of, q.listed_at);
    return qa !== null && qa >= age;
  };
  let sample = snapshot.protocols.filter((q) => categoryOf(q) === cat && atLeastAsOld(q));
  if (sample.length < 5) sample = snapshot.protocols.filter(atLeastAsOld);
  if (sample.length === 0) return { pct: 0, n: 0 };
  const tokenised = sample.filter((q) => !isPreToken(q)).length;
  return { pct: Math.round((100 * tokenised) / sample.length), n: sample.length };
}

/**
 * The pricing model, checked against the record it prices from. Every traded protocol with at
 * least one traded category peer is priced leave-one-out: its category's multiple is rebuilt
 * from the other peers alone (same winsorising, shrinkage and clamps as the board's), and the
 * predicted cap is compared with the market cap the snapshot records. The dashboard reports
 * the median absolute error and how often a peer's own ratio falls inside the interquartile
 * band its category's other peers set — the band every board row carries.
 */
export function backtestMultiples(snapshot: Snapshot): Validation {
  const traded = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.tvl_usd > 0);
  const ratioOf = (p: SnapshotProtocol): number => clamp(p.mcap_usd! / p.tvl_usd, MODEL.ratio_floor, MODEL.ratio_cap);
  const all = traded.map(ratioOf);
  const globalMedian = all.length > 0 ? median(all) : 0;
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of traded) {
    const key = categoryOf(p);
    const list = byCategory.get(key);
    if (list === undefined) byCategory.set(key, [p]);
    else list.push(p);
  }
  const errors: number[] = [];
  let within = 0;
  let tested = 0;
  for (const p of traded) {
    const own = ratioOf(p);
    const peers = (byCategory.get(categoryOf(p)) ?? []).filter((q) => q !== p).map(ratioOf);
    if (peers.length === 0) continue;
    const w = peers.length / (peers.length + MODEL.shrink_peers);
    const multiple = clamp(w * median(peers) + (1 - w) * globalMedian, MODEL.multiple_floor, MODEL.multiple_cap);
    const predicted = p.tvl_usd * multiple;
    errors.push(Math.abs(predicted - p.mcap_usd!) / p.mcap_usd!);
    const sorted = [...peers].sort((a, b) => a - b);
    if (own >= quantile(sorted, 0.25) && own <= quantile(sorted, 0.75)) within += 1;
    tested += 1;
  }
  if (tested === 0) return { peers_tested: 0, median_abs_error_pct: 0, within_band_pct: 0 };
  return {
    peers_tested: tested,
    median_abs_error_pct: Math.round(1000 * median(errors)) / 10,
    within_band_pct: Math.round(1000 * (within / tested)) / 10,
  };
}

/** The ranked board: every watchlist slug, plus every launch candidate below the floor, priced and ranked. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const { stats, globalMedian, globalQ1, globalQ3 } = categoryStats(snapshot);
  const onWatchlist = new Set(snapshot.watchlist);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isLaunchCandidate(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, priced: price(p, snapshot.as_of, stats, globalMedian, globalQ1, globalQ3) }));
  scored.sort((a, b) => b.priced.implied - a.priced.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  return scored.map((s, i) => {
    const steps = farmSteps(s.p, s.priced.age);
    const farmCost = steps.reduce((n, step) => n + step.cost_usd, 0);
    const baseRate = tokenBaseRate(snapshot, s.p, s.priced.age);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      listed_at: s.p.listed_at,
      age_days: s.priced.age,
      watchlist: onWatchlist.has(s.p.slug),
      token_status: 'pre-token' as const,
      implied_value_usd: s.priced.implied,
      category_multiple: s.priced.multiple,
      category_peers: s.priced.peers,
      base_usd: s.priced.base,
      momentum_multiplier: s.priced.momentum,
      maturity_multiplier: s.priced.maturity,
      breadth_multiplier: s.priced.breadth,
      size_multiplier: s.priced.size,
      implied_low_usd: s.priced.impliedLow,
      implied_high_usd: s.priced.impliedHigh,
      category_q1_ratio: s.priced.q1,
      category_q3_ratio: s.priced.q3,
      farm_capital_usd: capitalFor(s.p),
      farm_cost_usd: farmCost,
      farm_steps: steps.map(stepText),
      token_base_rate_pct: baseRate.pct,
      token_base_rate_n: baseRate.n,
      implied_per_farm_dollar: Math.round(s.priced.implied / Math.max(1, farmCost)),
    };
  });
}

/** The traded set, by market cap, for the dashboard's already-trading view. */
export function liveRows(snapshot: Snapshot, cap = 48): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || (a.slug < b.slug ? -1 : 1))
    .slice(0, cap)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      ratio: p.tvl_usd > 0 ? round4(clamp(p.mcap_usd! / p.tvl_usd, MODEL.ratio_floor, MODEL.ratio_cap)) : null,
      change_7d: p.change_7d,
    }));
}

/** The top traded peers of each category that prices a board row, for the detail views. */
export function peersByCategory(snapshot: Snapshot): Record<string, PeerRow[]> {
  const byCategory = new Map<string, PeerRow[]>();
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const key = categoryOf(p);
    const row: PeerRow = { name: p.name, symbol: p.symbol, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, ratio: round4(clamp(p.mcap_usd / p.tvl_usd, MODEL.ratio_floor, MODEL.ratio_cap)) };
    const list = byCategory.get(key);
    if (list === undefined) byCategory.set(key, [row]);
    else list.push(row);
  }
  const out: Record<string, PeerRow[]> = {};
  for (const [key, list] of byCategory) {
    list.sort((a, b) => b.mcap_usd - a.mcap_usd);
    out[key] = list.slice(0, 5);
  }
  return out;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const { stats, globalMedian } = categoryStats(snapshot);
  const live = liveRows(snapshot);
  const boardSlugs = new Set(board.map((r) => r.slug));
  const stepMap = new Map<string, FarmStep[]>();
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) stepMap.set(p.slug, farmSteps(p, ageDays(snapshot.as_of, p.listed_at)));
  }
  const rows: RadarRow[] = board.map((row) => {
    const { farm_steps, ...rest } = row;
    void farm_steps;
    return { ...rest, steps: stepMap.get(row.slug)! };
  });
  const asideCounts = new Map<string, number>();
  for (const p of snapshot.protocols) {
    if (!isPreToken(p) || boardSlugs.has(p.slug)) continue;
    const reason = setAsideReason(p) ?? 'outside the launch screen';
    asideCounts.set(reason, (asideCounts.get(reason) ?? 0) + 1);
  }
  const set_aside: SetAside[] = [...asideCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL.version,
    counts: {
      protocols: snapshot.protocols.length,
      tokenized: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      pre_token: snapshot.protocols.filter((p) => isPreToken(p)).length,
      watchlist: snapshot.watchlist.length,
      board: board.length,
      early: board.filter((r) => !r.watchlist).length,
      live: live.length,
    },
    global_multiple: round4(clamp(globalMedian, MODEL.multiple_floor, MODEL.multiple_cap)),
    categories: [...stats.values()].sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1)),
    rows,
    live,
    peers: peersByCategory(snapshot),
    set_aside,
    validation: backtestMultiples(snapshot),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not an object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, values and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board names a slug twice';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `row ${byRank[i]!.slug} outranks ${byRank[i - 1]!.slug} on implied value`;
  if (board.length >= 2 && byRank[0]!.implied_value_usd === byRank[byRank.length - 1]!.implied_value_usd) return 'every row shares one implied value: not a ranking';
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has no name`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const trimmed = s.trim();
      if (trimmed.length < 20 || trimmed.length > 600) return `${r.slug} has a farm step of ${trimmed.length} characters`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
