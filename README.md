<img src="logo-wordmark.svg" alt="MailRoom" width="300">

# MailRoom

A small two-tab mail dashboard that splits one Gmail inbox into two projects:

- **GasSim bugs**: mail you sent yourself whose subject starts with `GasSim <version> bug`. Each report shows its version as a tag and can be filtered by version. The details block at the end of a report (version, project, window, browser, picture) is shown as a table.
- **PlannerMayhem**: everything sent to or from `hello@plannermayhem.eu`. Mail sent from that address is tagged "Sent".

The layout works on both a laptop (list and reader side by side) and a phone (list first, then the email). The look follows Gmail: a pale background, white cards and a blue accent, with dark mode.

## How it runs

`index.html` is a Claude artifact page. It reads Gmail through the viewer's Claude Gmail connector (`search_threads` and `get_thread`, read-only), so it only loads mail when opened inside Claude (claude.ai or the Claude apps). Opened as a plain file, it shows the layout and a note saying it needs Claude.

## Changing the filters

The two Gmail searches are in the `TABS` object near the top of the script in `index.html`:

```js
gassim:  { q: 'from:me subject:(GasSim bug)', ... }
planner: { q: '{to:hello@plannermayhem.eu from:hello@plannermayhem.eu deliveredto:hello@plannermayhem.eu}', ... }
```
