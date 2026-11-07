import { PAGE_INTRO, type IntroKey } from '../content';
import { Rich } from './Rich';

/** "Why this page?" box shown on arrival, with a link to the matching Help section. */
export function PageIntro({ page }: { page: IntroKey }) {
  const intro = PAGE_INTRO[page];
  return (
    <aside className="intro">
      <h2>{intro.title}</h2>
      <Rich lines={intro.why} />
      <a className="intro-link" href={`#/help/${intro.help.id}`}>{intro.help.label} in Help →</a>
    </aside>
  );
}
