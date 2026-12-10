# WORLDLY — Setup, Running & Deployment Guide

**WORLDLY** (*"One World. One Platform."*) is a full-stack global social media platform built with React 19, TypeScript, Tailwind CSS v4, Express, Firebase Authentication, Cloud Firestore, Firebase Storage, and Firebase Cloud Functions.

---

## 1. Architecture Overview

- **Frontend (`src/`)**: Responsive mobile-first dark UI (`#000000` canvas, `#0a0b10` surfaces, blue & purple accents) with bottom thumb navigation on mobile and a 3-column workspace on desktop.
- **Backend Proxy (`server.ts`)**: Express server on port `3000` serving Vite/static assets plus `/api/health`, `/api/media/validate` (MIME/size guard), and `/api/views/evaluate` (anti-bot heuristics).
- **Firebase Integration (`firebase-applet-config.json`, `firestore.rules`, `storage.rules`)**:
  - **Firestore Database**: Normalized collections with PII isolation (`/users/{uid}/private/info`), deterministic IDs for idempotent likes/follows/views, and hardened Eight-Pillar security rules.
  - **Cloud Functions (`functions/src/index.ts`)**: Gen 2 functions for scheduled 24-hour story cleanup, server-side anti-bot view auditing, and withdrawal notifications.

---

## 2. Firebase Console Configuration Steps

Your Firebase project (`weighty-yeti-k4cnq`) is already wired in `firebase-applet-config.json` and `firestore.rules` has been deployed. To enable all sign-in methods and media uploads:

1. **Enable Email/Password & Google Authentication**:
   - Open [Firebase Console](https://console.firebase.google.com/) → select project `weighty-yeti-k4cnq`.
   - Go to **Authentication → Sign-in method**.
   - Enable **Google** (already active) and **Email/Password** (click *Add new provider → Email/Password → Enable*).
2. **Initialize Firebase Storage & Deploy `storage.rules`**:
   - Go to **Build → Storage → Get started** and create the default bucket (`weighty-yeti-k4cnq.firebasestorage.app`).
   - Deploy `storage.rules`:
     ```bash
     firebase deploy --only storage
     ```
3. **Grant Additional Administrators (Optional)**:
   - The bootstrap administrator email configured in `firestore.rules` is `davidshaha6@gmail.com` (requires verified email).
   - To authorize additional admins, create a document in Firestore at `/admins/{uid}` with fields `{ uid, email, createdAt }`.

---

## 3. Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start the development server on port 3000
npm run dev
```

---

## 4. Building & Deploying

### Build Production Web Bundle
```bash
npm run build
npm start
```

### Deploy Firestore Rules, Storage Rules, & Cloud Functions
```bash
# Install Firebase CLI if not already installed
npm install -g firebase-tools
firebase login

# Deploy Firestore & Storage security rules
firebase deploy --only firestore:rules,storage

# Install & deploy Cloud Functions (requires Blaze plan on Firebase)
cd functions && npm install && cd ..
firebase deploy --only functions
```
