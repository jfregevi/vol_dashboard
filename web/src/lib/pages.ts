// The analysis pages, in reading order. Used by the navigation and the "next / previous" links.
export interface PageDef { path: string; label: string; question: string }

export const PAGES: PageDef[] = [
  { path: '/', label: 'Overview', question: 'What is the market pricing today?' },
  { path: '/indicators', label: 'Key indicators', question: 'Where does the options market stand today?' },
  { path: '/regime', label: 'Regime', question: 'Where is uncertainty priced?' },
  { path: '/premium', label: 'Premium', question: 'Is protection expensive?' },
  { path: '/context', label: 'Context', question: 'Is today unusual?' },
  { path: '/surface', label: 'Surface', question: 'How is implied volatility shaped by tenor and moneyness?' },
];
