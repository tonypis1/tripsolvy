import { EmailLayout } from "./EmailLayout";

export type WelcomeEmailCopy = {
  preheader: string;
  title: string;
  intro: string;
  how: string;
  button: string;
  fallback: string;
  footer: string;
};

/** Sent once, right after the invite is redeemed (Task 20). */
export function WelcomeEmail(props: {
  lang: string;
  brandName: string;
  copy: WelcomeEmailCopy;
  appUrl: string;
}) {
  const { copy } = props;
  return (
    <EmailLayout
      lang={props.lang}
      brandName={props.brandName}
      preheader={copy.preheader}
      title={copy.title}
      paragraphs={[copy.intro, copy.how]}
      button={{
        label: copy.button,
        url: props.appUrl,
        fallback: copy.fallback,
      }}
      notes={[copy.footer]}
    />
  );
}
