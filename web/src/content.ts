// All user-facing text. Markup: **bold**, $inline latex$, lines starting "- " are bullets,
// lines wrapped in $$...$$ are display formulas. String.raw keeps the LaTeX backslashes as written.
import type { WindowKey } from './types';

const R = String.raw;

export type HelpId =
  | 'how-to-read' | 'units' | 'implied' | 'vix' | 'realized' | 'term-structure' | 'premium'
  | 'percentile' | 'spot-vol-correlation' | 'surface' | 'skew' | 'vvix' | 'examples' | 'conventions' | 'limits';
/** Ids that have a "?" popover (all of them are also Help sections). */
export type InfoId = 'vix' | 'term-structure' | 'skew' | 'vvix' | 'premium' | 'percentile' | 'conventions' | 'units';

export const WINDOW_PHRASE: Record<WindowKey, string> = { '1y': 'the last year', '5y': 'the last 5 years' };

/** Short explanations shown in the "?" popovers. {low}/{high} = verdict thresholds. */
export const POPOVER: Record<InfoId, string> = {
  vix: 'The options market\'s price for 30-day S&P 500 variance, quoted as an annualised volatility. It is not an average of implied volatilities and not a crash probability.',
  'term-structure': 'Implied volatility across maturities, from 9 days to 6 months. Upward slope = contango (calm). Inverted = backwardation (near-term stress).',
  skew: 'How much crash protection costs: about 100 when the priced distribution is symmetric, higher when out-of-the-money puts are expensive relative to at-the-money options.',
  vvix: 'The implied volatility of options on the VIX: how much the market expects the VIX itself to move.',
  premium: 'Implied volatility (VIX) minus realized volatility, in volatility points. Positive on average: investors pay more for protection than the index ends up delivering.',
  percentile: 'Share of days over the window on which the metric was at or below today\'s value. The 50th percentile is the median day.',
  conventions: 'Verdicts use the percentile over the selected window: below the {low}th = low (cheap for the premium), above the {high}th = high (expensive).',
  units: 'A volatility point is one percentage point of annualised volatility: from 17% to 18% is +1 point.',
};

// ---------------------------------------------------------------------------------------------
// Page introductions ("Why this page?")
// ---------------------------------------------------------------------------------------------
export type IntroKey = 'indicators' | 'regime' | 'premium' | 'context';

export const PAGE_INTRO: Record<IntroKey, { title: string; why: string[]; help: { id: HelpId; label: string } }> = {
  indicators: {
    title: 'Why these four indicators?',
    why: [
      'Option prices are driven by volatility. These four readings describe the S&P 500 options market from four angles: the **level** of implied volatility (VIX), its **shape across maturities** (spread VIX3M − VIX), the **price of crash protection** (SKEW) and the **uncertainty about volatility itself** (VVIX).',
      'This page reports each reading and whether it is high or low compared with its own past. What it implies is analysed on the next pages.',
    ],
    help: { id: 'how-to-read', label: 'How to read this dashboard' },
  },
  regime: {
    title: 'Why know the regime?',
    why: [
      'The term structure shows at which horizon the market prices uncertainty. In **contango**, longer maturities carry more volatility than shorter ones: the usual, calm shape. In **backwardation**, the near term is priced above the longer term: fear is concentrated now.',
      'The same protection, or the same option-based product, is priced differently in the two regimes. The regime is read from today\'s prices alone, with no historical window.',
    ],
    help: { id: 'term-structure', label: 'Term structure and regime' },
  },
  premium: {
    title: 'Why compare implied and realized volatility?',
    why: [
      'Options are priced with implied volatility (here the VIX, for the next 30 days). What the index actually does is realized volatility. The **premium** is the gap: how much more the market charges than the index has recently delivered.',
      'The premium is positive on average, so the useful question is not its sign but whether it is high or low compared with its usual range.',
    ],
    help: { id: 'premium', label: 'The volatility premium' },
  },
  context: {
    title: 'Why rank every metric against its history?',
    why: [
      'A level means little alone: a VIX of 15 is high in some years and low in others. This page ranks each metric against its own past with percentiles and z-scores, over 1 year and 5 years.',
    ],
    help: { id: 'percentile', label: 'Percentile and z-score' },
  },
};

// ---------------------------------------------------------------------------------------------
// Key indicator cards: what it is, why it is on the page, where to read more. No conclusion here.
// ---------------------------------------------------------------------------------------------
export type CardKey = 'VIX' | 'spread_3m_1m' | 'SKEW' | 'VVIX';

export const CARD_INFO: Record<CardKey, { what: string; why: string; link: { label: string; to: string } }> = {
  VIX: {
    what: 'Implied volatility of the S&P 500 over the next 30 days, annualised, in %.',
    why: 'The level of option prices. It is the implied leg of the premium.',
    link: { label: 'Compare it with realized volatility', to: '/premium' },
  },
  spread_3m_1m: {
    what: '3-month minus 1-month implied volatility, in volatility points. Positive = contango, negative = backwardation.',
    why: 'Shows where uncertainty is priced across maturities.',
    link: { label: 'Read the regime', to: '/regime' },
  },
  SKEW: {
    what: 'Cboe index of the price of crash protection: about 100 for a symmetric distribution, higher when out-of-the-money puts are expensive.',
    why: 'Tracks the cost of downside protection, which the VIX alone does not show. It is ranked against its own history on the Context page.',
    link: { label: 'See it in context', to: '/context/SKEW' },
  },
  VVIX: {
    what: 'Implied volatility of options on the VIX.',
    why: 'Measures how uncertain volatility itself is. It is ranked against its own history on the Context page.',
    link: { label: 'See it in context', to: '/context/VVIX' },
  },
};

// ---------------------------------------------------------------------------------------------
// Regime page
// ---------------------------------------------------------------------------------------------
export const REGIME_READING: Record<'contango' | 'backwardation', string[]> = {
  contango: [
    '**In plain terms**: the market prices more volatility for the next 3 months than for the next month. This is the usual, calm shape.',
    '**What it implies**: protection costs more the longer the maturity, so the maturity chosen changes the price of the same protection.',
    '**Why**: each maturity is priced separately from its own options.',
  ],
  backwardation: [
    '**In plain terms**: the market prices more volatility for the next month than for the next 3 months: fear is concentrated in the near term.',
    '**What it implies**: near-term protection is the most expensive point of the curve, so the choice of maturity matters more than usual.',
    '**Why**: three-month options are priced at a lower volatility than one-month options.',
  ],
};

// ---------------------------------------------------------------------------------------------
// Help page
// ---------------------------------------------------------------------------------------------
export interface HelpSection { id: HelpId; title: string; body: string[] }

export const HELP: HelpSection[] = [
  {
    id: 'how-to-read', title: 'How to read this dashboard',
    body: [
      'The dashboard has six pages, meant to be read in order, and this Help page.',
      '- **Overview**: a one-screen summary of the latest levels, historical readings and spot/vol correlation.',
      '- **Key indicators**: four readings of the S&P 500 options market, each placed in its own history.',
      '- **Regime**: where the market prices uncertainty across maturities (contango or backwardation).',
      '- **Premium**: whether protection is expensive relative to what the index actually did.',
      '- **Context**: every metric ranked against its own history (percentiles and z-scores).',
      '- **Surface**: a single-day option-chain snapshot plotted across tenor and strike/spot (K/S).',
      '- **Spot/vol correlation** on Overview: how SPX returns and VIX changes have moved together over recent windows.',
      'Readings are descriptive. Nothing here forecasts volatility or prices a product. Examples of use are illustrative.',
    ],
  },
  {
    id: 'units', title: 'Volatility: percent and points',
    body: [
      'Volatility is the **annualised standard deviation of returns**, so it is quoted in percent. A VIX of 15 means the options market prices S&P 500 moves of about 15% per year, to one standard deviation.',
      'To convert it to a daily move, divide by the square root of the number of trading days in a year:',
      R`$$\text{expected daily move} \approx \dfrac{\text{VIX}}{\sqrt{252}}$$`,
      R`A VIX of 15 implies about $15/\sqrt{252} \approx 0.95\%$ per day.`,
      'A **volatility point** is one percentage point of annualised volatility: moving from 17% to 18% is +1 point. When the premium is +8.4 points, implied volatility is 8.4 percentage points above realized volatility (for example 17.3% against 8.9%).',
    ],
  },
  {
    id: 'implied', title: 'Implied volatility',
    body: [
      R`In the Black–Scholes model, a European call on an index with spot $S$, strike $K$, maturity $T$ and risk-free rate $r$ is worth`,
      R`$$C = S\,N(d_1) - K e^{-rT} N(d_2), \qquad d_1 = \dfrac{\ln(S/K) + (r + \sigma^2/2)\,T}{\sigma\sqrt{T}}, \qquad d_2 = d_1 - \sigma\sqrt{T}$$`,
      R`where $N$ is the standard normal distribution function. Every input is observable except the volatility $\sigma$. The **implied volatility** $\sigma_{\text{imp}}$ is the value that reproduces the market price:`,
      R`$$C_{BS}(S, K, T, r, \sigma_{\text{imp}}) = C_{\text{mkt}}$$`,
      'It is unique because the option price increases with volatility. The sensitivity, called vega, is positive:',
      R`$$\mathcal{V} = \dfrac{\partial C}{\partial \sigma} = S\,\varphi(d_1)\sqrt{T} > 0$$`,
      R`where $\varphi$ is the standard normal density. This is why a higher implied volatility means a higher option price: buying an option is buying volatility. Each option has its own implied volatility (it depends on the strike); the VIX aggregates a whole strip of options.`,
    ],
  },
  {
    id: 'vix', title: 'The VIX',
    body: [
      'The VIX is not an average of implied volatilities. Cboe computes it from a strip of S&P 500 option prices; it estimates the 30-day expected variance under the risk-neutral measure, a price rather than a forecast. For one expiry:',
      R`$$\sigma^2 = \dfrac{2}{T}\sum_i \dfrac{\Delta K_i}{K_i^2}\,e^{RT}\,Q(K_i) \;-\; \dfrac{1}{T}\left(\dfrac{F}{K_0} - 1\right)^2, \qquad \text{VIX} = 100\,\sigma$$`,
      R`- $T$: time to expiration in years; $R$: risk-free rate.`,
      R`- $F$: forward index level implied by option prices; $K_0$: first strike at or below $F$.`,
      R`- $K_i$: strike of the $i$-th out-of-the-money option (puts below $K_0$, calls above); $Q(K_i)$: its mid-quote.`,
      R`- $\Delta K_i$: half the distance between the strikes on each side of $K_i$.`,
      'Cboe computes this for a near-term and a next-term expiry and interpolates linearly to exactly 30 days:',
      R`$$\text{VIX} = 100\sqrt{\left[\,T_1\sigma_1^2\,\dfrac{N_{T_2} - N_{30}}{N_{T_2} - N_{T_1}} + T_2\sigma_2^2\,\dfrac{N_{30} - N_{T_1}}{N_{T_2} - N_{T_1}}\right]\dfrac{N_{365}}{N_{30}}}$$`,
      R`where $N_{T_1}$ and $N_{T_2}$ are the minutes to the two expiries, and $N_{30}$ and $N_{365}$ the minutes in 30 and 365 days.`,
      'It is not a probability of a crash: a VIX of 20 means the options market prices a volatility of 20% per year over the next 30 days.',
    ],
  },
  {
    id: 'realized', title: 'Realized volatility',
    body: [
      R`Realized volatility measures what the index actually did. From the daily closes $S_t$, compute log returns`,
      R`$$r_t = \ln\dfrac{S_t}{S_{t-1}}$$`,
      R`then the annualised sample standard deviation over a window of $W$ trading days ($W=21$ is about one month):`,
      R`$$\text{RV}_{W,t} = \sqrt{\dfrac{1}{W-1}\sum_{i=0}^{W-1}\left(r_{t-i} - \bar r\right)^2}\;\times\sqrt{252}\times 100$$`,
      R`The factor $\sqrt{252}$ annualises (variance grows with time, so volatility grows with its square root); $\times 100$ expresses it in percent, directly comparable with the VIX. The window is a choice: a short one reacts fast but is noisy, a long one is stable but slow.`,
    ],
  },
  {
    id: 'term-structure', title: 'Term structure and regime',
    body: [
      'The VIX family measures implied volatility at several horizons: VIX9D (9 days), VIX (30 days), VIX3M (3 months) and VIX6M (6 months). Plotted together they give the **term structure**.',
      'Each index exists only where there are enough options at that maturity, so histories differ: VIX6M starts in 2008, VIX3M in 2009 and VIX9D in 2011.',
      'The shape is summarised by the spread:',
      R`$$\text{Spread}_t = \text{VIX3M}_t - \text{VIX}_t$$`,
      R`- **Contango** ($\text{Spread} > 0$): the usual shape; uncertainty rises with the horizon.`,
      R`- **Backwardation** ($\text{Spread} < 0$): fear is concentrated in the near term; it is usually brief.`,
      'Each point is the volatility priced today for that horizon, not a forecast and not a futures price. The curve uses only prices available today, so it reacts the same day, unlike realized volatility, which needs a window of past data.',
    ],
  },
  {
    id: 'premium', title: 'The volatility premium',
    body: [
      'The **premium** compares what options charge with what the index actually did:',
      R`$$\text{Premium}_t = \text{VIX}_t - \text{RV}_{21,t}$$`,
      'in volatility points. On average it is positive: investors pay more for protection than the index ends up delivering. This is the variance risk premium.',
      'The academic version compares the VIX with the volatility realized over the **following** 21 trading days, the horizon the VIX is pricing:',
      R`$$\text{Realized premium}_t = \text{VIX}_t - \text{RV}_{21,\,t+21}$$`,
      'It is only known a month later, so the latest month is blank. The verdict on the Premium page uses the first version, the only one known today.',
      'Selling volatility earns the premium most of the time, but losses are rare and large: the premium compensates for tail risk. The academic definition works in variance rather than volatility points:',
      R`$$\text{VIX}_t^{2} - \text{RV}_{21,\,t+21}^{2}$$`,
    ],
  },
  {
    id: 'percentile', title: 'Percentile and z-score',
    body: [
      R`For a metric $x_t$ and a window of $W$ trading days (252 for 1 year, 1260 for 5 years):`,
      R`$$P_{W,t} = \dfrac{100}{W}\sum_{i=0}^{W-1}\mathbf{1}\{x_{t-i} \le x_t\}, \qquad Z_{W,t} = \dfrac{x_t - \mu_{W,t}}{\sigma_{W,t}}$$`,
      R`The **percentile** $P$ is the share of days in the window on which the metric was at or below today's value; it assumes no distribution, which is why desks favour it. The **z-score** $Z$ is the distance from the window mean $\mu$ in standard deviations $\sigma$; it is sensitive to crisis spikes because volatility is not normally distributed.`,
      R`Under a normal distribution, $Z=-1$ would match about the 16th percentile; a lower percentile means a right-skewed distribution. The same level can look calm over 1 year and ordinary over 5 years, hence the two windows.`,
      'A low percentile means low relative to history, not cheap in a tradable sense.',
    ],
  },
  {
    id: 'spot-vol-correlation', title: 'Spot/vol correlation',
    body: [
      'The Overview reports the rolling Pearson correlation between daily S&P 500 log returns and daily VIX percentage changes, using the last 20 or 60 valid paired observations:',
      R`$$r_t^{SPX} = \ln\left(\dfrac{SPX_t}{SPX_{t-1}}\right), \qquad g_t^{VIX} = \dfrac{VIX_t}{VIX_{t-1}} - 1$$`,
      R`$$\rho_{W,t} = \operatorname{Corr}\left(r_{t-W+1:t}^{SPX},\,g_{t-W+1:t}^{VIX}\right), \qquad W \in \{20,60\}$$`,
      'A value near −1 means the two series have tended to move in opposite directions; near +1 means they have tended to move in the same direction. Near 0 means little linear co-movement over that window. The magnitude describes the strength of the linear relationship, not its cause.',
      'This is descriptive, not a forecast or a causal measure. It is separate from the premium shown elsewhere: that premium is VIX minus realized volatility over the preceding 21 days.',
      'Only dates with both daily returns are used. A value is unavailable until the selected window has enough valid paired observations.',
    ],
  },
  {
    id: 'surface', title: 'Single-day volatility surface',
    body: [
      'Surface uses the current SPY option chain from Yahoo Finance. Expirations are matched to nine distinct target tenors (1w, 2w, 3w, 1m, 6w, 2m, 3m, 4m and 6m); the displayed DTE is the actual calendar-day distance to the chosen expiration.',
      R`$$\text{Moneyness} = K/S$$`,
      'The unified smile uses OTM puts for K/S below 0.99, OTM calls above 1.01, and a volume/bid-ask-spread-weighted blend of valid puts and calls in the 0.99–1.01 ATM band, tapered to the corresponding OTM side at each edge. Quotes on the wrong side of the underlying are excluded.',
      'Quotes need open interest of at least 10 or daily volume of at least 5, a positive bid, a non-crossed market, and a relative bid/ask spread no wider than 25% of the midpoint. Trades older than 5 calendar days are rejected as a stale-quote proxy; Yahoo does not provide a separate bid-update timestamp here. Implied volatility must be between 5% and 90%.',
      'A shape-preserving PCHIP fit is sampled on 61 K/S points from 0.85 to 1.15 (step 0.005), with local median filtering for isolated spikes. Quotes within half a grid step snap to the nearest node; wide gaps and more distant values remain blank rather than being extrapolated. The 2D smile overlays this fitted curve with the cleaned OTM strike quotes; the 3D Plotly WebGL surface uses the same dense grid.',
      'This is one captured snapshot, not a history. There are no historical surface percentiles, and the dashboard does not infer rich/cheap trades or option structures from it.',
    ],
  },
  {
    id: 'skew', title: 'SKEW',
    body: [
      'On equity indices, out-of-the-money puts almost always trade at a higher implied volatility than equivalent calls, because investors structurally buy crash protection. The SKEW index summarises how much left-tail risk is priced:',
      R`$$\text{SKEW}_t = 100 - 10\,S_t$$`,
      R`where $S_t$ is the skewness (third standardised moment) of the risk-neutral distribution of 30-day S&P 500 log returns, estimated from option prices. A symmetric distribution has $S=0$ and SKEW $=100$; a heavy left tail makes $S$ negative and pushes SKEW above 100.`,
      'It is an aggregate measure computed by Cboe, not the smile of a single maturity, and a high reading has not been a reliable crash-timing signal. Compare it with its own history (percentile), not with 100.',
    ],
  },
  {
    id: 'vvix', title: 'VVIX',
    body: [
      'The VVIX applies the VIX methodology to options on the VIX itself: it is the implied volatility of the VIX over the next 30 days.',
      R`$$\text{VVIX} = 100\,\sigma_{\text{VIX options}}$$`,
      R`where $\sigma^2$ is computed with the formula of the section "The VIX", using VIX option prices. A high VVIX means options traders pay up for protection against sudden volatility spikes.`,
    ],
  },
  {
    id: 'examples', title: 'Examples of use (illustrative)',
    body: [
      'These examples show how a reading can matter for hedging or product design. They are illustrations, not recommendations: real pricing also depends on rates, dividends, maturity, barriers and funding.',
      R`**1. Protecting a client with a put spread.** A put pays $\max(K - S_T, 0)$ at maturity. When SKEW is high, out-of-the-money puts are expensive relative to at-the-money options. A put spread buys a put at strike $K_1$ and sells a put at a lower strike $K_2 < K_1$:`,
      R`$$\text{Payoff} = \max(K_1 - S_T,\,0) - \max(K_2 - S_T,\,0)$$`,
      'The premium received for the $K_2$ put reduces the cost. Why it works: the put sold is the one the skew prices at the highest implied volatility, so it brings in the most premium. The trade-off: protection stops below $K_2$.',
      '**2. Autocallable note.** The investor is effectively selling a put on the index to the bank: if the index ends below a barrier, the investor bears the loss. The bank pays for that put through a higher coupon. A put is worth more when implied volatility or skew is higher (vega is positive), so, all else equal, a higher VIX or SKEW lets the bank pay a higher coupon.',
      '**3. Capital-protected note.** The investor buys a zero-coupon bond, which restores the capital at maturity, and a call option on the index with the rest of the budget:',
      R`$$\text{Number of options} = \dfrac{\text{Notional} - \text{Bond price}}{\text{Call price}}$$`,
      'The call price rises with volatility, so, all else equal, a lower VIX buys more options, i.e. a higher participation.',
    ],
  },
  {
    id: 'conventions', title: 'Conventions used here',
    body: [
      '- **Verdict**: percentile of the metric over the reference window (1 year by default, switch it in the top bar). Below the {low}th = low (cheap for the premium), above the {high}th = high (expensive).',
      '- **Shaded range on charts**: the {low}th to {high}th percentile of the metric over the same trailing window.',
      '- **Premium verdict**: based on VIX − realized volatility over the last 21 days, the only version known today.',
      '- **Regime**: sign of VIX3M − VIX. Contango if positive, backwardation otherwise.',
      '- **Stress episodes**: the deepest inversions of VIX3M − VIX (at least 60 trading days apart) among dates where VIX9D, VIX, VIX3M and VIX6M exist (from 2011). They are picked from the data; no event names are assumed.',
      '- **Surface**: a single SPY snapshot from Yahoo Finance; K/S is strike ÷ spot and tenor labels map to the nearest distinct expiration.',
      '- **Examples of use** are illustrative: they explain how a reading can matter, not what to trade.',
    ],
  },
  {
    id: 'limits', title: 'Data and limits',
    body: [
      '- Source: Cboe public historical index files. History differs by series: VIX and SKEW from 1990, VVIX from 2006, VIX6M from 2008, VIX3M from 2009, VIX9D from 2011. Spreads exist only where both legs exist.',
      '- The Surface page uses a current Yahoo Finance SPY option-chain snapshot. There is no archived chain or historical strike/delta surface; SKEW remains an aggregate index measure.',
      '- No historical surface percentiles or rich/cheap option structures are inferred.',
      '- Overlapping windows: consecutive observations of the realized premium share 20 of their 21 days, so statistics such as the share of positive days rest on fewer independent observations than they appear to.',
      '- Educational tool, not investment advice.',
    ],
  },
];
