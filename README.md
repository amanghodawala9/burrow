# Burrow

Burrow is a responsive, static Lemmy client built with React, Vite, TypeScript, and shadcn/ui. It opens on Lemmy.World and can connect to another Lemmy instance from Settings.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Run `npm run build` to check TypeScript and generate the static site in `dist/`. Use `npm run preview` to try that build locally.

## Publish on GitHub Pages

1. Push the project to a GitHub repository.
2. In **Settings → Pages**, select **GitHub Actions** as the publishing source.
3. Push to the default branch or run **Deploy to GitHub Pages** from the **Actions** tab on that branch.

The build uses relative asset paths and hash routes, so direct links work on a project site or a custom domain.

## Lemmy and browser storage

Burrow uses [Lemmy API v3](https://join-lemmy.org/docs/contributors/04-api.html), including on newer servers that expose v3 compatibility. The selected instance must allow cross-origin requests from the site serving Burrow. Instance policies control account creation, moderation, voting, and uploads.

GitHub Pages serves the app files. The browser connects directly to the selected Lemmy instance for feeds, sign-in, and actions. Passwords are sent for sign-in and are never saved by Burrow. The session, preferences, and unfinished post drafts are kept in the browser. Submitted posts, votes, bookmarks, subscriptions, and messages are stored by Lemmy. External media can load directly from its original host and can be disabled in Settings.
