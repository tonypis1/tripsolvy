# Privacy notice

Last updated: {lastUpdated}

This notice explains what personal data {brand} collects on this website, why, for how long and who helps us process it. Today the website only presents the app and runs a waitlist for the beta: there are no accounts, payments or app features yet. When those arrive, this notice will be updated before they go live.

## Who is responsible for your data

{brand} is a service run by {controllerName}, who is the data controller for the processing described here. You can reach the controller about anything in this notice at {contactEmail}.

{brand} is not a company yet. When the company is incorporated, it will take over as data controller: this notice will be updated and everyone on the waitlist will be told by email.

## What we collect and why

### When you join the waitlist

- **What:** your email address; the language of the page you signed up from; optionally, the next city you plan to visit and who you travel with (only if you pick them); the version of the consent text you accepted; the dates of sign-up, confirmation and of the emails we sent you (with a counter that limits how many we send); a fingerprint (hash) of the code in the links we email you: the confirmation link stops working after 48 hours, while the link to leave the list keeps working for as long as you are on it.
- **Why:** to confirm the address is really yours (double opt-in), to invite you to the beta and to tell you when the app launches. The two optional answers help us invite a varied group of beta testers. We use your data for nothing else, and we never sell it.
- **Legal basis:** your consent (Article 6(1)(a) GDPR), given by ticking the box on the form. You can withdraw it at any time with the link in every email or by writing to {contactEmail}.

### To protect the form from abuse

- **What:** while your sign-up is waiting for confirmation, we keep a keyed hash (HMAC) of your IP address, never the IP address itself; it is deleted as soon as you confirm. To limit repeated attempts we also keep short-lived counters keyed by a hash of your IP address and of your email address, which expire after about 20 minutes.
- **Why:** to stop automated or repeated sign-ups and to keep the service secure.
- **Legal basis:** our legitimate interest in keeping the website and the waitlist secure (Article 6(1)(f) GDPR).

### Hosting and technical logs

- **What:** like every website, our hosting provider processes your IP address, the page requested, the date and time and your browser type in order to deliver the page, and keeps technical logs for a short period.
- **Why:** to show you the website, keep it running and investigate errors or attacks.
- **Legal basis:** our legitimate interest in running a secure, working website (Article 6(1)(f) GDPR).

### Usage statistics, only if you accept

- **What:** only if you accept analytics in the cookie banner, we count visits and a few actions with PostHog: home page viewed, waitlist form sent, waitlist confirmed, buttons clicked, language switched, pricing viewed, FAQ question opened. PostHog assigns your browser a random identifier and receives the page address, your browser and device type and, as with any web request, your IP address, from which it can work out an approximate location. We never send your email or anything you type into a form: automatic click tracking and session recording are switched off, and the confirmation-link token is removed from page addresses before anything is sent.
- **Why:** to understand which pages help visitors and improve the website.
- **Legal basis:** your consent (Article 6(1)(a) GDPR and Article 122 of the Italian Privacy Code). Without it, the analytics tool is not even loaded. You can change your choice at any time from "Cookie settings" at the bottom of every page.

### When you write to us

- **What:** your email address, the content of your message and our reply.
- **Why:** to answer you.
- **Legal basis:** our legitimate interest in replying to the people who contact us (Article 6(1)(f) GDPR).

You do not have to give us any personal data to browse the website. Without an email address, though, we cannot add you to the waitlist.

## How long we keep it

- **Sign-ups not confirmed:** deleted automatically 7 days after sign-up.
- **IP address hash:** deleted when you confirm, or with the unconfirmed sign-up after 7 days.
- **Confirmed sign-ups:** kept until you leave the list or until beta recruitment ends, whichever comes first.
- **When you leave the list:** your email address and answers are deleted. We keep only a non-reversible fingerprint (SHA-256 hash) of the address, so that we do not write to it again unless it is signed up again. If you sign up again and confirm, the fingerprint is removed.
- **Abuse-prevention counters:** about 20 minutes.
- **Usage statistics:** up to 12 months.
- **Technical logs:** for the short period set by our hosting provider.
- **Emails you send us:** as long as needed to handle your request.

## Who processes your data for us

We use these providers (data processors), each bound by a data processing agreement:

| Provider                      | What it does for us                              | Where the data is                                                                                                        |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Vercel Inc.                   | Hosts the website and runs its server code       | Server code runs in Frankfurt (Germany); Vercel is a US company and may process data, such as logs, in the United States |
| Neon (Databricks, Inc.)       | Database that stores the waitlist                | Frankfurt (Germany, AWS eu-central-1)                                                                                    |
| Resend (Plus Five Five, Inc.) | Sends the confirmation and waitlist emails       | Emails are sent from Ireland (eu-west-1); Resend stores account data and email logs in the United States                 |
| Upstash, Inc.                 | Stores the short-lived abuse-prevention counters | EU region                                                                                                                |
| PostHog, Inc.                 | Usage statistics, only after your consent        | PostHog EU Cloud, Frankfurt (Germany)                                                                                    |
| Hostinger International Ltd.  | Hosts our mailbox {contactEmail}                 | EU data centres (France or Germany)                                                                                      |

## Transfers outside the European Union

Several of our providers are US companies: Vercel, Resend, Neon (Databricks), Upstash and PostHog. Two of them store some of your data in the United States: Vercel (for example technical logs) and Resend (account data and email logs). The others keep your data in EU regions, but as US companies they may access it from outside the EU, for example for support or maintenance. These transfers and any such access are covered by the European Commission's Standard Contractual Clauses and, where the provider is certified, by the EU-U.S. Data Privacy Framework. You can ask us for more information on these safeguards at {contactEmail}.

## Your rights

You have the right to:

- access your data and receive a copy;
- correct inaccurate data;
- have your data erased;
- restrict how we use it;
- receive it in a portable format;
- object to processing based on our legitimate interest;
- withdraw your consent at any time, without affecting what was done before.

To use any of these rights, write to {contactEmail}. We will reply within one month. Every waitlist email also has a link that lets you delete your data.

If you believe we are handling your data unlawfully, you can lodge a complaint with the Italian data protection authority, the Garante per la protezione dei dati personali ([www.garanteprivacy.it](https://www.garanteprivacy.it)), or with the authority of the EU country where you live or work.

## No automated decisions

We make no decisions about you based solely on automated processing, and we do no profiling.

## Changes to this notice

If this notice changes, we will update the date at the top. If the change is important, for example a new controller or a new use of your data, we will also tell everyone on the waitlist by email.
