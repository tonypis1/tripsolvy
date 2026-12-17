# Privacy notice

Last updated: {lastUpdated}

This notice explains what personal data {brand} collects, why, for how long and who helps us process it. It covers this website, the waitlist and the app, which is in a closed beta: invite-only, free and with test payments only.

In short:

- your position is used for one search and is not stored;
- your Check photos are deleted after the verdict, unless you choose to let us keep one;
- photos and choices are analysed by an AI provider, Anthropic, that does not use them to train its models;
- you can download or delete your data yourself from the Account page.

## Who is responsible for your data

{brand} is a service run by {controllerName}, who is the data controller for the processing described here. You can reach the controller about anything in this notice at {contactEmail}.

{brand} is not a company yet. When the company is incorporated, it will take over as data controller: this notice will be updated and everyone on the waitlist or with an account will be told by email.

## What we collect on the website and why

### When you join the waitlist

- **What:** your email address; the language of the page you signed up from; optionally, the next city you plan to visit and who you travel with (only if you pick them); the version of the consent text you accepted; the dates of sign-up, confirmation and of the emails we sent you (with a counter that limits how many we send); a fingerprint (hash) of the code in the links we email you: the confirmation link stops working after 48 hours, while the link to leave the list keeps working for as long as you are on it.
- **Why:** to confirm the address is really yours (double opt-in), to invite you to the beta and to tell you when the app launches. The two optional answers help us invite a varied group of beta testers. We use your data for nothing else, and we never sell it.
- **Legal basis:** your consent (Article 6(1)(a) GDPR), given by ticking the box on the form. You can withdraw it at any time with the link in every waitlist email or by writing to {contactEmail}.

### To protect the service from abuse

- **What:** while your waitlist sign-up is waiting for confirmation, we keep a keyed hash (HMAC) of your IP address, never the IP address itself; it is deleted as soon as you confirm. To limit repeated attempts and the number of AI requests we also keep short-lived counters. They are keyed by a hash of your IP address, of your email address or of your account identifier. Most expire after about 20 minutes; the one that limits use without an account expires within 48 hours.
- **Why:** to stop automated or repeated requests and to keep the service secure and its costs under control.
- **Legal basis:** our legitimate interest in keeping the service secure and sustainable (Article 6(1)(f) GDPR).

### Hosting and technical logs

- **What:** like every website, our hosting provider processes your IP address, the page requested, the date and time and your browser type in order to deliver the page, and keeps technical logs for a short period.
- **Why:** to show you the website and the app, keep them running and investigate errors or attacks.
- **Legal basis:** our legitimate interest in running a secure, working service (Article 6(1)(f) GDPR).

### Error reports

- **What:** when something breaks on our servers, a report can be sent to Sentry, our error monitoring provider. It holds the type of error, the point in our code where it happened, the page or function involved and technical versions. Before it leaves our servers we remove cookies, email addresses, identifiers, invite codes, IP addresses and anything you typed. Nothing is sent from your browser.
- **Why:** to find and fix faults.
- **Legal basis:** our legitimate interest in a service that works (Article 6(1)(f) GDPR).

### Usage statistics, only if you accept

- **What:** only if you accept analytics in the cookie banner, we count visits and a few actions with PostHog. On the website: home page viewed, waitlist form sent, waitlist confirmed, buttons clicked, language switched, pricing viewed, FAQ question opened. In the app: account created, a search or a Check requested, a result shown, another proposal asked for, a place chosen, a verdict shared, the paywall shown, a test checkout started or completed, a pass expired, an error shown. With these we send only general details, such as the city, the colour of the verdict or the pass chosen. PostHog assigns your browser a random identifier and receives the page address, your browser and device type and, as with any web request, your IP address, from which it can work out an approximate location. We never send your email, your position, your photos or anything you type: automatic click tracking and session recording are switched off, and the confirmation-link token is removed from page addresses before anything is sent.
- **Why:** to understand what helps people and improve the service.
- **Legal basis:** your consent (Article 6(1)(a) GDPR and Article 122 of the Italian Privacy Code). Without it, the analytics tool is not even loaded. You can change your choice at any time from "Cookie settings" at the bottom of the website pages.

### When you write to us

- **What:** your email address, the content of your message and our reply.
- **Why:** to answer you.
- **Legal basis:** our legitimate interest in replying to the people who contact us (Article 6(1)(f) GDPR).

## What we collect in the beta app and why

Unless a section says otherwise, the legal basis in the app is the performance of our agreement with you, the [terms of use](/en/terms) (Article 6(1)(b) GDPR): we need this data to give you the service you ask for.

### Invites and first use without an account

- **What:** a fingerprint (hash) of your invite code, whether and when it was used, and the waitlist entry it was sent to, if any. If you try the app before creating an account, we create a random session identifier, kept in a signed cookie. It is linked to your invite, not to your device.
- **Why:** to let in only invited people and to give you your first free uses. If you then create an account, what you did before is moved into it.

### Your account

- **What:** your email address and the technical data of your sign-ins, such as IP address, browser and device type, dates and active sessions. These are held by Clerk, our sign-in provider, which also runs checks against bots. You sign in with a code sent by email: there is no password. Our own database holds only an internal identifier from Clerk, your language, your choice about reminders and the dates.
- **Why:** to create your account, let you in and protect it from unauthorised access.

### Now: where to go

- **What:** your position, only if you allow it, or the area you pick from the list; your choices (what you feel like, budget, energy, who you are with, stroller, free time); the language.
- **How your position is used:** it reaches our server for that search only. We do not store it or write it in our logs. In the launch cities we look for places in our own copy of OpenStreetMap, so your position goes to nobody else for that. Elsewhere we ask public OpenStreetMap servers, sending the position rounded to about 100 metres. For the weather we ask MET Norway, the Norwegian Meteorological Institute, sending the position rounded to about 1 kilometre. These requests leave from our server: they do not carry your IP address or anything about who you are.
- **What the AI receives:** Anthropic receives your choices, the local time, the weather and a list of nearby places with the walking time to each. It does not receive your coordinates, your name or your email.
- **What we keep:** the city, your choices, the weather, the places proposed and the one you chose. We also remember your latest choices for the current trip, so that the next search is quicker.
- **Why:** to propose an open place near you and to show you your history.

If you open the directions, your browser goes to Google Maps with the place as destination. From then on Google processes your data as an independent controller, under its own privacy policy.

### Check: is the price fair?

- **What:** the photo you take or choose, made smaller on your phone before it is sent; the city; the language; an optional note. If you use your position to pick the city, that happens on your device and the position is not sent to us.
- **What the AI receives:** the photo, the city, the language, the note and our reference prices go to Anthropic, which reads the photo and prepares the answer.
- **What we keep:** the result (verdict, items and prices read, typical prices, advice), the city, the type and size of the photo, whether there was a note, and whether you found the answer useful. We do not keep the text of the note.
- **What happens to the photo:** we do not keep it. It is dropped as soon as the verdict is ready.
- **Why:** to tell you whether a price is fair, show you your history and estimate what you may have saved.

Please frame only the prices. Avoid faces, names, payment cards and other people's data.

### Photos you let us keep, only if you choose

- **What:** if the optional box is shown under the photo and you tick it, we keep that one photo in private storage. The box is never ticked in advance.
- **Why:** to improve Check.
- **Legal basis:** your consent (Article 6(1)(a) GDPR). You can withdraw it at any time by deleting that Check from your history: the photo is deleted with it.

### History, limits and costs

- **What:** your searches and Checks grouped by trip, the free uses left, the passes you have, and the technical data of each AI request (model, length, cost, response time).
- **Why:** to show you your history and your savings, apply the usage limits and keep AI spending under control.
- **Legal basis:** our agreement with you and, for the technical and cost data and your "useful or not" answers, our legitimate interest in running and improving the service (Article 6(1)(f) GDPR).

### Verdicts you share

- **What:** if you choose to share a Check, we create a page that anyone with the link can open. It shows the verdict, how sure we are, the city, the names of the items with their typical prices, hidden costs and advice. It never shows your name, the photo, the prices you were asked or your savings. We ask search engines not to list it.
- **Why:** to let you share it. You can stop sharing at any time, and the page stops working.

### Test purchases

- **What:** in the beta, payments are tests: no money is taken and no real card is needed. The checkout page belongs to Stripe, which receives what you enter there, such as an email address and the test card, and the technical data of your device. We store the product, the listed price, the status, the dates, your acceptance of the terms and the Stripe identifiers. We never see card numbers.
- **Why:** to turn on the pass you chose and to understand whether people would buy it.
- **Legal basis:** our agreement with you and, for measuring interest in the passes, our legitimate interest in planning the launch (Article 6(1)(f) GDPR).

Please use only the test card given in the [terms of use](/en/terms), never a real one. Stripe also processes some data as an independent controller, for example to prevent fraud.

### Emails about your account

- **What:** your email address, to send you the sign-in codes, the welcome message, the receipt of a test purchase and one reminder about 6 hours before a Trip Pass ends.
- **Why:** to run your account. You can switch the reminder off from the Account page or from the link in the email.

You do not have to give us any personal data to browse the website. Without an email address we cannot add you to the waitlist or create an account. Without a photo, Check cannot work. Now also works without your position, if you pick an area.

## How long we keep it

- **Waitlist sign-ups not confirmed:** deleted automatically 7 days after sign-up, together with the IP address hash.
- **Confirmed waitlist sign-ups:** kept until you leave the list or until beta recruitment ends, whichever comes first.
- **When you leave the list:** your email address and answers are deleted. We keep only a non-reversible fingerprint (SHA-256 hash) of the address, so that we do not write to it again unless it is signed up again. If you sign up again and confirm, the fingerprint is removed.
- **Your position:** not stored.
- **Check photos:** not stored by us. If you chose to let us keep one, until you delete that Check, your history or your account.
- **Photos and requests at Anthropic:** up to 30 days. If its safety systems flag content as a breach of its usage policy, Anthropic can keep it for up to 2 years, and the related safety scores for up to 7 years.
- **Account, history, trips, passes and test purchases:** until you delete them. You can delete a single item, the whole history or the account.
- **Use without an account:** until you delete it from the History page, and in any case no later than 7 days after the end of the beta.
- **Shared verdicts:** the page works until you stop sharing it; the data is deleted with the Check it comes from.
- **Records held by Stripe in test mode:** they are not deleted automatically with your account. Write to us and we will delete them.
- **Emails sent to you:** the logs at our email provider last about 30 days.
- **Abuse-prevention counters:** from about 20 minutes to 48 hours.
- **Error reports:** up to 90 days.
- **Usage statistics:** about 12 months.
- **Technical logs:** for the short period set by our hosting provider.
- **Emails you send us:** as long as needed to handle your request.

## Who processes your data for us

We use these providers, each under its own data processing terms:

| Provider                           | What it does for us                                                  | Where the data is                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Vercel Inc.                        | Hosts the website and the app, and stores the photos you let us keep | Server code and photos in Frankfurt (Germany); Vercel is a US company and may process data, such as logs, in the US |
| Neon (Databricks, Inc.)            | Database of the waitlist and of the app                              | Frankfurt (Germany, AWS eu-central-1)                                                                               |
| Clerk, Inc.                        | Accounts, sign-in codes and protection from bots                     | United States and other countries where Clerk or its suppliers operate                                              |
| Anthropic Ireland, Limited         | AI that reads the Check photos and prepares the answers              | United States and other countries where Anthropic or its suppliers operate                                          |
| Stripe Payments Europe, Limited    | Test checkout and management of test purchases                       | European Union and United States                                                                                    |
| Resend (Plus Five Five, Inc.)      | Sends our emails                                                     | Emails are sent from Ireland (eu-west-1); Resend stores account data and email logs in the United States            |
| Upstash, Inc.                      | Stores the short-lived abuse-prevention counters                     | EU region                                                                                                           |
| Sentry (Functional Software, Inc.) | Receives the error reports from our servers                          | Error reports in Frankfurt (Germany); Sentry is a US company and may process data in the US                         |
| PostHog, Inc.                      | Usage statistics, only after your consent                            | PostHog EU Cloud, Frankfurt (Germany)                                                                               |
| Hostinger International Ltd.       | Hosts our mailbox {contactEmail}                                     | EU data centres (France or Germany)                                                                                 |

These services do not work on our behalf, and receive only what is described above:

- **OpenStreetMap public servers (Overpass):** a rounded position, without knowing who you are, only outside the launch cities;
- **MET Norway (Norway):** a rounded position, without knowing who you are;
- **Google (Google Maps):** only if you open the directions.

We do not sell your data or give it to advertisers.

## Transfers outside the European Union

Some of your data is processed in the United States or in other countries outside the European Economic Area:

- **Anthropic:** the photo, the note and your choices can be processed outside the EU, because the service does not offer processing in the EU only. Our contract is with its Irish company.
- **Clerk:** your email address and sign-in data are held in the United States.
- **Stripe:** the data of the test checkout can reach the United States.
- **Vercel and Resend:** technical logs, account data and email logs.

Neon, Upstash, Sentry and PostHog keep your data in EU regions but, as US companies, they may access it from outside the EU, for example for support or maintenance.

These transfers and any such access are covered by the European Commission's Standard Contractual Clauses and, where the provider is certified, by the EU-U.S. Data Privacy Framework. You can ask us for more information on these safeguards at {contactEmail}.

## Your rights

You have the right to:

- access your data and receive a copy;
- correct inaccurate data;
- have your data erased;
- restrict how we use it;
- receive it in a portable format;
- object to processing based on our legitimate interest;
- withdraw your consent at any time, without affecting what was done before.

If you have an account, you can do the main things yourself from the Account page: download your data in a file, and delete your account together with your history, photos, shared links, passes and test purchases. Every waitlist email also has a link that lets you delete your waitlist data.

For anything else, write to {contactEmail}. We will reply within one month.

If you believe we are handling your data unlawfully, you can lodge a complaint with the Italian data protection authority, the Garante per la protezione dei dati personali ([www.garanteprivacy.it](https://www.garanteprivacy.it)), or with the authority of the EU country where you live or work.

## AI and automated decisions

Now and Check use artificial intelligence to propose places and to estimate prices. Their answers are suggestions about places and prices, not decisions about you: they have no legal or similar effect on you, and you are free to ignore them. We make no decisions about you based solely on automated processing that have such effects, and we build no advertising profiles.

## Changes to this notice

If this notice changes, we will update the date at the top. If the change is important, for example a new controller or a new use of your data, we will also tell everyone on the waitlist or with an account by email.
