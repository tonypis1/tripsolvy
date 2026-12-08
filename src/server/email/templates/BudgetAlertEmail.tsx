import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from "react-email";

export type BudgetAlertCopy = {
  preheader: string;
  title: string;
  /** "Speso: 75,00 € su 150,00 € (50%)" */
  figures: string;
  next: string;
};

type Props = { brandName: string; copy: BudgetAlertCopy };

// Operator email to the founder, Italian only, no user data. Inline styles, system fonts.
const ink = "#0F1420";
const muted = "#4A5568";
const ground = "#F2F4F8";
const font = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function BudgetAlertEmail({ brandName, copy }: Props) {
  return (
    <Html lang="it">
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
            style={{ fontSize: "24px", lineHeight: "1.25", margin: "0 0 16px" }}
          >
            {copy.title}
          </Heading>
          <Text
            style={{ fontSize: "16px", lineHeight: "1.5", margin: "0 0 16px" }}
          >
            {copy.figures}
          </Text>
          <Text
            style={{
              fontSize: "15px",
              lineHeight: "1.5",
              color: muted,
              margin: 0,
            }}
          >
            {copy.next}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
