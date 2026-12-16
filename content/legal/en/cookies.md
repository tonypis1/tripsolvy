# Cookie policy

Last updated: {lastUpdated}

This page lists every cookie and every item of browser storage that {brand} uses on this website and in the app, what each one is for and how long it lasts. It complements the [privacy notice](/en/privacy).

## Two kinds, and you choose

- **Necessary:** needed for the website and the app to work, to keep them secure and to remember your choices. They are always on and do not require consent.
- **Analytics:** count visits and a few actions so we can improve the service. They are set only if you accept analytics in the cookie banner, and the analytics tool is not even loaded before that.

Refusing is as easy as accepting, and you can change your mind at any time from "Cookie settings" at the bottom of the website pages. We use no advertising or profiling cookies and no third-party social media cookies.

## Necessary

| Name          | Type   | What it does                                                                                                                                               | Duration |
| ------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `NEXT_LOCALE` | Cookie | Remembers the language you chose (English or Italian). It is set when you switch language, or when you open a page in a language other than your browser's | 1 year   |
| `ts_consent`  | Cookie | Remembers your cookie choice (analytics yes or no) and when you made it, so we do not ask again on every page                                              | 6 months |

## Necessary in the beta app

Set only if you open an invite or use the app.

| Name                            | Type          | What it does                                                                                                                                                                                           | Duration                                            |
| ------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `ts_invite`                     | Cookie        | Remembers the invite you opened, so it can be linked to your account when you sign up. It is signed, so it cannot be altered                                                                           | 30 days                                             |
| `ts_anon`                       | Cookie        | Recognises your session when you try the app without an account. It holds a random, signed identifier                                                                                                  | 30 days                                             |
| `ts-offline-v1`, `ts-static-v1` | Browser cache | Keep a copy of the "you are offline" pages and of the app's fixed files (code, icons, images), so it opens faster and tells you when there is no connection. They never hold your data or your results | Until a new version replaces them or you clear them |

## Necessary to sign in and for security

Set by Clerk, our sign-in provider, and by its supplier Cloudflare, only when you open the sign-in and sign-up pages or the app. `<id>` stands for a code that identifies our app.

| Name                                                 | Type                             | What it does                                                                     | Duration                                                                |
| ---------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `__client`                                           | Cookie, on our sign-in subdomain | Recognises your browser and keeps you signed in                                  | Up to 400 days                                                          |
| `__client_uat`, `__client_uat_<id>`                  | Cookie                           | Tell the app when your sign-in status last changed                               | Up to 400 days                                                          |
| `__session`, `__session_<id>`                        | Cookie                           | Prove that you are signed in. Set only after you sign in                         | The pass inside lasts 60 seconds and is renewed while you are signed in |
| `__refresh_<id>`                                     | Cookie                           | Renews the sign-in without asking you for a new code. Set only after you sign in | Until you sign out or the sign-in expires                               |
| `__clerk_environment`                                | Local storage                    | Keeps a copy of the sign-in settings, so the page loads faster                   | Until you clear it                                                      |
| `__clerk_protect_pid`, `__clerk_protect_st:<domain>` | Local storage                    | Help tell people from bots and protect accounts from abuse                       | Until you clear them                                                    |
| `__cf_bm`                                            | Cookie, on our sign-in subdomain | Set by Cloudflare to recognise automated traffic                                 | 30 minutes                                                              |
| `_cfuvid`                                            | Cookie, on our sign-in subdomain | Set by Cloudflare to apply limits on the number of requests                      | Until you close the browser                                             |

The test checkout opens on a page of Stripe, which uses its own cookies under its own [cookie policy](https://stripe.com/cookies-policy/legal).

## Preferences

| Name              | Type          | What it does                                                                                                                                                                                                                                                                        | Duration                                                     |
| ----------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `ts_theme`        | Local storage | Remembers whether you chose the light or dark theme. It is saved only if you pick a theme, stays in your browser and is never sent to us                                                                                                                                            | Until you clear it or switch back to the system theme        |
| `ts_now_defaults` | Local storage | In the beta app, remembers your last Now choices (what you feel like, budget, energy, group, free time, and whether you search from your location or from a city centre) so the next search is one tap. Used only when you try Now without an account; it never holds your position | Until you clear it (ignored after 72 hours without a search) |

## Analytics, only with your consent

Set by PostHog (PostHog EU Cloud, Frankfurt) on our own domain after you accept analytics. `<key>` stands for our PostHog project key.

| Name                                                   | Type                     | What it does                                                                                                                     | Duration                              |
| ------------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `ph_<key>_posthog`                                     | Cookie and local storage | A random identifier for your browser and the current visit, so visits can be counted without knowing who you are                 | 1 year, or until you withdraw consent |
| `ph_<key>_window_id`, `ph_<key>_primary_window_exists` | Session storage          | Tell apart visits in different browser tabs                                                                                      | Until you close the tab               |
| `__ph_opt_in_out_<key>`                                | Local storage            | Records your latest analytics choice in the analytics tool (withdrawn, or accepted again), so nothing is sent after a withdrawal | Until you clear it                    |

If you withdraw consent, analytics stops immediately, nothing more is sent and the PostHog cookie and storage entries above are deleted from your browser, except the one that records your choice and the session storage entries, which go when you close the tab. You can also delete cookies and site data at any time from your browser settings.

## Questions

Write to {contactEmail}.
