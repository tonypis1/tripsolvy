import { EmailLayout } from "./EmailLayout";

export type PassExpiringEmailCopy = {
  preheader: string;
  title: string;
  body: string;
  button: string;
  fallback: string;
  optOut: string;
  footer: string;
};

/** Scheduled at Trip Pass activation for 6 hours before it ends (Task 20). */
export function PassExpiringEmail(props: {
  lang: string;
  brandName: string;
  copy: PassExpiringEmailCopy;
  appUrl: string;
  optOutUrl: string;
}) {
  const { copy } = props;
  return (
    <EmailLayout
      lang={props.lang}
      brandName={props.brandName}
      preheader={copy.preheader}
      title={copy.title}
      paragraphs={[copy.body]}
      button={{
        label: copy.button,
        url: props.appUrl,
        fallback: copy.fallback,
      }}
      notes={[copy.footer]}
      link={{ label: copy.optOut, url: props.optOutUrl }}
    />
  );
}
