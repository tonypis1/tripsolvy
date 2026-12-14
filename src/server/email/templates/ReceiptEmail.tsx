import { EmailLayout } from "./EmailLayout";

export type ReceiptEmailCopy = {
  preheader: string;
  title: string;
  testLine: string;
  product: string;
  price: string;
  button: string;
  fallback: string;
  footer: string;
};

/** Sent on a paid (test) Checkout Session: always labelled "test purchase — no charge". */
export function ReceiptEmail(props: {
  lang: string;
  brandName: string;
  copy: ReceiptEmailCopy;
  appUrl: string;
}) {
  const { copy } = props;
  return (
    <EmailLayout
      lang={props.lang}
      brandName={props.brandName}
      preheader={copy.preheader}
      title={copy.title}
      paragraphs={[copy.testLine, copy.product, copy.price]}
      button={{
        label: copy.button,
        url: props.appUrl,
        fallback: copy.fallback,
      }}
      notes={[copy.footer]}
    />
  );
}
