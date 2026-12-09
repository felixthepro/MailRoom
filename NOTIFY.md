# MailRoom notifications

A small Google Apps Script (`notify/`) runs inside your Google account. Every 5 minutes it checks Gmail, read-only, for:

- **new GasSim bug reports**: subject `GasSim <version> bug…`, sent from you
- **new PlannerMayhem emails**: sent to `hello@plannermayhem.eu`. Mail you send yourself doesn't count.

For each new one, it sends a push notification to the free **ntfy** app. Tapping the notification opens MailRoom on the right tab. The script is free, and no server is needed.

## Setup

1. **Pick a private topic name.** Make it long and random, for example `mailroom-` followed by 20 random letters and numbers. Anyone who knows the name can read your notifications, so don't share it or commit it.
2. **Phone:** install **ntfy** (App Store or Google Play), tap **+**, and subscribe to your topic on the default server `ntfy.sh`.
3. **Create the script.** Go to [script.google.com](https://script.google.com), then **New project**, and name it `MailRoom notifier`.
   - In **Project Settings**, tick **Show "appsscript.json" manifest file in editor**.
   - In the editor, replace `appsscript.json` with [`notify/appsscript.json`](notify/appsscript.json), and `Code.gs` with [`notify/Code.gs`](notify/Code.gs).
   - Put your topic name in `NTFY_TOPIC` in `Code.gs` and save.
4. **Run `setup`.** Choose `setup` in the function menu at the top and click **Run**. Google asks for permission:
   - Choose your account, then **Advanced → Go to MailRoom notifier (unsafe)**. It's your own script, so this is expected.
   - Allow it to *view your email messages* (read-only), *connect to an external service* (ntfy) and *run when you're not present* (the 5-minute timer).
5. A **"MailRoom notifications are on"** message should arrive on your phone. Done.

## Changing it

| What | Where |
|---|---|
| How often it checks | `CHECK_EVERY_MINUTES` (1, 5, 10, 15 or 30), then run `setup` again |
| Less detail on the lock screen | `DETAIL: 'short'`, which only says "New GasSim bug report" / "New PlannerMayhem email" |
| Turn it off | run `stop` |
| Test it | run `sendTest` |

## Privacy

- **Your mail:** the script only reads your mail; it can't send, change or delete anything.
- **What leaves your account:** only the notification text goes to ntfy.sh. That's the title, subject and a short preview, or nothing beyond "new email" with `DETAIL: 'short'`.
- **Who can read it:** ntfy.sh topics are public to anyone who knows the name, which is why it has to be long and random.
