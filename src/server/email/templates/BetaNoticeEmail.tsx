import { EmailLayout } from "./EmailLayout";

export type BetaNoticeCopy = {
  preheader: string;
  title: string;
  intro: string;
  round: string;
  changes: string;
  leave: string;
  why: string;
};

/**
 * The one-off notice to every confirmed waitlist address (D45): the beta opens, the
 * legal texts changed, here they are. Plain links only: no button, no images, no
 * tracking (it is not a marketing email).
 */
export function BetaNoticeEmail(props: {
  lang: string;
  brandName: string;
  copy: BetaNoticeCopy;
  links: { label: string; url: string }[];
}) {
  const { copy } = props;
  return (
    <EmailLayout
      lang={props.lang}
      brandName={props.brandName}
      preheader={copy.preheader}
      title={copy.title}
      paragraphs={[copy.intro, copy.round, copy.changes]}
      links={props.links}
      notes={[copy.leave, copy.why]}
    />
  );
}
