import { EmailLayout } from "./EmailLayout";

export type InviteEmailCopy = {
  preheader: string;
  title: string;
  intro: string;
  button: string;
  fallback: string;
  personal: string;
  why: string;
};

/** The beta invite, in the waitlist row's language. Sent only by Task 25's script. */
export function InviteEmail(props: {
  lang: string;
  brandName: string;
  copy: InviteEmailCopy;
  inviteUrl: string;
}) {
  const { copy } = props;
  return (
    <EmailLayout
      lang={props.lang}
      brandName={props.brandName}
      preheader={copy.preheader}
      title={copy.title}
      paragraphs={[copy.intro]}
      button={{
        label: copy.button,
        url: props.inviteUrl,
        fallback: copy.fallback,
      }}
      notes={[copy.personal, copy.why]}
    />
  );
}
