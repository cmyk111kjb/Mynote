# domynotes.org

A school-focused handwriting-note studio. Students can create a Firebase email/password account, choose a handwriting sample style, format key terms, and render a study page on styled paper.

## Run locally

This project now includes a Vite + React + TypeScript + Tailwind CSS 4 setup alongside the existing vanilla-JS studio. Run the Vite server (Firebase Auth requires HTTP, not `file://`):

```sh
npm install
npm run dev
```

Open `http://localhost:8080`. For a production bundle, run `npm run build`; preview it with `npm run preview`.

## UI component setup

The reusable animated subject-links component lives at `components/ui/interactive-hover-links.tsx`, the standard shadcn/ui component location. `components.json` configures shadcn aliases (`@/components`, `@/components/ui`) and the Tailwind entry at `src/tailwind.css`. This keeps generated UI components reusable and gives the shadcn CLI a predictable place to add or update them. The project uses the Vite React plugin, TypeScript, Tailwind CSS 4's Vite plugin, Motion, and lucide-react; it does not require a shadcn CLI migration for this component. To add further shadcn components later, run `npx shadcn@latest add button` (and use the same components.json aliases).

## Firebase setup

The Firebase web app config is in `index.html`. In Firebase Console, enable **Authentication → Email/Password** and add the deployment hostname under **Authentication → Settings → Authorized domains**. The auth UI supports sign-in and account creation.

**Important before public launch:** the current app is a front-end prototype. The free one-set quota is stored in browser local storage and can be reset or bypassed; handwriting profiles are also device-local, not synced to Firebase. Paid plan buttons are intentionally marked “Coming soon” and no billing is configured. To offer real paid tiers or enforce quotas, add a trusted backend (Firebase Functions/Firestore security rules) and a payment provider, then validate subscriptions server-side. Do not use browser-only counters as a billing or access-control system.
