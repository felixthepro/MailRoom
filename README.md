<img src="logo-wordmark.svg" alt="MailRoom" width="300">

# MailRoom

A small two-tab mail dashboard that splits one Gmail inbox into two projects:

- **GasSim bugs**: mail you sent yourself whose subject starts with `GasSim <version> bug`. Each report shows its version as a tag and can be filtered by version. The details block at the end of a report (version, project, window, browser, picture) is shown as a table, and in the standalone app the attached screenshot appears right there too.
- **PlannerMayhem**: everything sent to or from `hello@plannermayhem.eu`. Mail sent from that address is tagged "Sent".

The layout works on both a laptop (list and reader side by side) and a phone (list first, then the email). The look follows Gmail: a pale background, white cards and a blue accent, with dark mode.

## What's in the repo

| | Where | What it does |
|---|---|---|
| **Standalone app** | `docs/` | Signs in with Google itself (read-only) and calls the Gmail API from your browser. It can be installed on a phone or laptop like an app. See **[SETUP.md](SETUP.md)**. |
| **Notifications** | `notify/` | A Google Apps Script that checks Gmail every 5 minutes and pushes new GasSim bugs and PlannerMayhem emails to the ntfy app. See **[NOTIFY.md](NOTIFY.md)**. |
| **Claude artifact** | `index.html` | Runs inside Claude and reads Gmail through your Claude Gmail connector. |

## Changing the filters

The apps use the same two Gmail searches, in the `TABS` object (`docs/app.js` and `index.html`). The notifier has its own copy in `RULES` in `notify/Code.gs`.

```js
gassim:  { q: 'from:me subject:(GasSim bug)', ... }
planner: { q: '{to:hello@plannermayhem.eu from:hello@plannermayhem.eu deliveredto:hello@plannermayhem.eu}', ... }
```
