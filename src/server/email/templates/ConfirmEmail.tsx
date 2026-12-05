import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";

export type ConfirmEmailCopy = {
  preheader: string;
  title: string;
  intro: string;
  button: string;
  expiry: string;
  fallback: string;
  why: string;
  promise: string;
  unsubscribe: string;
};

type Props = {
  lang: string;
  brandName: string;
  copy: ConfirmEmailCopy;
  confirmUrl: string;
  unsubscribeUrl: string;
};

// Inline styles only (email clients), system fonts, no images. Colors keep WCAG AA:
// #0F1420 on #F2F4F8 (~16:1), #FFFFFF on #B8430F (~5.5:1), #4A5568 on #F2F4F8 (~6.6:1).
const ink = "#0F1420";
const muted = "#4A5568";
const ground = "#F2F4F8";
const accent = "#B8430F";
const font = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function ConfirmEmail({
  lang,
  brandName,
  copy,
  confirmUrl,
  unsubscribeUrl,
}: Props) {
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{copy.preheader}</Preview>
      <Body
        style={{
          backgroundColor: ground,
          color: ink,
          fontFamily: font,
          margin: 0,
          padding: "24px 12px",
        }}
      >
        <Container style={{ maxWidth: "520px", margin: "0 auto" }}>
          <Text
            style={{ fontSize: "18px", fontWeight: 800, margin: "0 0 24px" }}
          >
            {brandName}
          </Text>
          <Heading
            as="h1"
            style={{ fontSize: "26px", lineHeight: "1.25", margin: "0 0 16px" }}
          >
            {copy.title}
          </Heading>
          <Text
            style={{ fontSize: "16px", lineHeight: "1.5", margin: "0 0 24px" }}
          >
            {copy.intro}
          </Text>
          <Section style={{ margin: "0 0 24px" }}>
            <Button
              href={confirmUrl}
              style={{
                backgroundColor: accent,
                color: "#FFFFFF",
                fontSize: "16px",
                fontWeight: 700,
                padding: "14px 28px",
                borderRadius: "999px",
                textDecoration: "none",
                display: "inline-block",
              }}
            >
              {copy.button}
            </Button>
          </Section>
          <Text
            style={{
              fontSize: "14px",
              lineHeight: "1.5",
              color: muted,
              margin: "0 0 8px",
            }}
          >
            {copy.expiry}
          </Text>
          <Text
            style={{
              fontSize: "14px",
              lineHeight: "1.5",
              color: muted,
              margin: "0 0 24px",
            }}
          >
            {copy.fallback}{" "}
            <Link href={confirmUrl} style={{ color: accent }}>
              {confirmUrl}
            </Link>
          </Text>
          <Text
            style={{
              fontSize: "14px",
              lineHeight: "1.5",
              color: muted,
              margin: "0 0 8px",
            }}
          >
            {copy.why}
          </Text>
          <Text
            style={{
              fontSize: "14px",
              lineHeight: "1.5",
              color: muted,
              margin: "0 0 16px",
            }}
          >
            {copy.promise}
          </Text>
          <Text style={{ fontSize: "14px", lineHeight: "1.5", margin: 0 }}>
            <Link href={unsubscribeUrl} style={{ color: accent }}>
              {copy.unsubscribe}
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
