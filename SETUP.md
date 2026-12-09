# Setting up MailRoom with direct Gmail access

The app in `docs/` signs in with Google and reads Gmail straight from your browser. It uses the read-only Gmail permission, and nothing goes through any server except Google's. To get it working you need two things: a web address where it's hosted, and a Google "OAuth Client ID" that allows that address to ask for Gmail access.

## 1. Host the app

The app is plain files (`docs/index.html`, `docs/app.js` and so on), so any static host works. With GitHub Pages:

1. In the repo, go to **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/docs`, then **Save**.
3. After a minute or so the app is live at `https://felixthepro.github.io/MailRoom/`.

GitHub Pages on a **private** repo needs a paid GitHub plan. On a free plan, the repo has to be public. The code holds no secrets either way: the Client ID isn't a secret, and your mail never ends up in the repo.

## 2. Create the Google Client ID

All of this happens in the [Google Cloud Console](https://console.cloud.google.com/) while you're signed in with the Gmail account you want to read.

1. **Create a project.** Use the project picker at the top, then **New project**, and name it `MailRoom`.
2. **Turn on the Gmail API.** Go to **APIs & Services → Library**, search for "Gmail API", then **Enable**.
3. **Set up the consent screen.** Go to **APIs & Services → OAuth consent screen** (also called **Google Auth Platform → Branding / Audience**).
   - App name `MailRoom`, with your email as the support and developer contact.
   - Audience: **External**. Leave the publishing status on **Testing**.
   - Under **Test users**, add your own Gmail address.
4. **Create the Client ID.** Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Web application**
   - Authorized JavaScript origins: `https://felixthepro.github.io`. If you also want to test it locally, add `http://localhost:8080` as well.
   - No redirect URIs are needed.
   - Click **Create** and copy the **Client ID**. It ends in `.apps.googleusercontent.com`.

## 3. Connect the app

The Client ID for the `mailroom-517219` Google Cloud project is already set in the `CLIENT_ID` line at the top of `docs/app.js`, so every device goes straight to sign-in. If you ever create a new Client ID, replace it there and push. You can also clear that line and paste the ID into the app on each device, where it's saved for that device only.

Then tap **Sign in with Google** and allow read-only Gmail access. Because the app is in Testing mode, Google shows an "app isn't verified" screen. That's expected for your own app: choose **Continue**.

## 4. Put it on your phone and laptop

- **Android (Chrome):** open the app, then use the ⋮ menu → **Add to Home screen / Install app**.
- **iPhone (Safari):** open the app, then use the Share button → **Add to Home Screen**.
- **Laptop (Chrome or Edge):** use the install icon in the address bar, or the menu → **Install MailRoom**.

## Good to know

- Google sign-ins from a browser last about an hour. After that, MailRoom asks you to tap **Sign in with Google** again, which is usually a single tap with no password.
- **Sign out** in the app ends the session and revokes its access.
- To change which emails show up, edit the two searches in `TABS` at the top of `docs/app.js`.
