# Pressure

Co-op deep-sea submarine salvage game (Three.js). Up to 4 crew per crew code.

## Run locally
```
npm install
npm start
```
Open http://localhost:3000

## Deploy on Render
New → Web Service → connect this repo.
- Build command: `npm install`
- Start command: `npm start`
- Instance type: Free

Friends open the same URL and type the same crew code to board your sub.

## Google sign-in + cloud saves (Firebase)
1. Create a Firebase project, enable Authentication → Google.
2. Add your Render domain under Authentication → Settings → Authorized domains.
3. Create a Firestore database and paste `firestore.rules` into its Rules tab.
4. Register a Web app and paste its config into `public/js/firebase-config.js`.
Without a config the game still works; progress then saves per device.
