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

// Same look as ConfirmEmail: inline styles, system fonts, no images, WCAG AA colours
// (#0F1420 on #F2F4F8 ~16:1, #FFFFFF on #B8430F ~5.5:1, #4A5568 on #F2F4F8 ~6.6:1).
const ink = "#0F1420";
const muted = "#4A5568";
const ground = "#F2F4F8";
const accent = "#B8430F";
const font = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export type EmailLayoutProps = {
  lang: string;
  brandName: string;
  preheader: string;
  title: string;
  /** Body paragraphs, in order. */
  paragraphs: string[];
  /** Plain links listed under the paragraphs, as "label: url" (the beta notice). */
  links?: { label: string; url: string }[];
  button?: { label: string; url: string; fallback: string };
  /** Small print under the button (why you got it, a closing line). */
  notes?: string[];
  /** A small link at the bottom (the reminders opt-out). */
  link?: { label: string; url: string };
};

/** The frame of the product emails (welcome, receipt, pass expiring, invite). */
export function EmailLayout({
  lang,
  brandName,
  preheader,
  title,
  paragraphs,
  links = [],
  button,
  notes = [],
  link,
}: EmailLayoutProps) {
  const small = {
    color: muted,
    fontSize: "13px",
    lineHeight: "1.5",
    margin: "0 0 12px",
  };
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{preheader}</Preview>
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
            {title}
          </Heading>
          {paragraphs.map((paragraph) => (
            <Text
              key={paragraph}
              style={{
                fontSize: "16px",
                lineHeight: "1.5",
                margin: "0 0 16px",
              }}
            >
              {paragraph}
            </Text>
          ))}
          {links.map((item) => (
            <Text
              key={item.url}
              style={{ fontSize: "16px", lineHeight: "1.5", margin: "0 0 8px" }}
            >
              {`${item.label}: `}
              <Link
                href={item.url}
                style={{ color: accent, wordBreak: "break-all" }}
              >
                {item.url}
              </Link>
            </Text>
          ))}
          {button ? (
            <Section style={{ margin: "8px 0 24px" }}>
              <Button
                href={button.url}
                style={{
                  backgroundColor: accent,
                  borderRadius: "999px",
                  color: "#FFFFFF",
                  fontSize: "16px",
                  fontWeight: 700,
                  padding: "14px 28px",
                }}
              >
                {button.label}
              </Button>
              <Text style={{ ...small, margin: "16px 0 4px" }}>
                {button.fallback}
              </Text>
              <Link
                href={button.url}
                style={{
                  color: accent,
                  fontSize: "13px",
                  wordBreak: "break-all",
                }}
              >
                {button.url}
              </Link>
            </Section>
          ) : null}
          {notes.map((note) => (
            <Text key={note} style={small}>
              {note}
            </Text>
          ))}
          {link ? (
            <Text style={small}>
              <Link href={link.url} style={{ color: muted }}>
                {link.label}
              </Link>
              {": "}
              {link.url}
            </Text>
          ) : null}
        </Container>
      </Body>
    </Html>
  );
}
