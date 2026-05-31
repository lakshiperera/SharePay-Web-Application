# 🍽️ SplitEasy — Bill Splitting App

> A Splitwise-like web app built with React + Firebase. Mobile-first design.

---

## 📋 TABLE OF CONTENTS
1. [Firebase Setup](#1-firebase-setup)
2. [Download & Install](#2-download--install)
3. [Configure Environment](#3-configure-environment)
4. [Run the App](#4-run-the-app)
5. [Database Structure](#5-database-structure)
6. [Deploy to Internet](#6-deploy-to-internet)

---

## 1. Firebase Setup

### Step 1 — Create a Firebase Project
1. Go to https://console.firebase.google.com
2. Click **"Add project"**
3. Enter a project name (e.g. `spliteasy`)
4. Disable Google Analytics (optional) → Click **Create project**

### Step 2 — Enable Authentication
1. In the left sidebar click **Authentication** → **Get started**
2. Click **Sign-in method** tab
3. Enable **Email/Password** → Toggle ON → Save
4. Enable **Phone** → Toggle ON → Save

### Step 3 — Create Firestore Database
1. In the left sidebar click **Firestore Database** → **Create database**
2. Select **"Start in production mode"**
3. Choose a server location closest to Sri Lanka: `asia-south1 (Mumbai)` → Click **Enable**

### Step 4 — Apply Security Rules
1. In Firestore → click **Rules** tab
2. Copy the entire contents of `firestore.rules` file (from the project)
3. Paste it into the rules editor → Click **Publish**

### Step 5 — Get Your Config Keys
1. Go to **Project Settings** (gear icon ⚙️ at top left)
2. Scroll down to **"Your apps"** → Click **Web icon (</>)**
3. Enter an app nickname → Click **Register app**
4. You will see a config object like this — SAVE IT:
```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "your-app.firebaseapp.com",
  projectId: "your-app",
  storageBucket: "your-app.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123:web:abc"
};
```

### Step 6 — Create Firestore Indexes (Required for queries)
Go to Firestore → **Indexes** tab → Click **Add index** for each:

| Collection  | Fields                                      | Query scope |
|-------------|---------------------------------------------|-------------|
| `expenses`  | `participantIds` ASC, `isDeleted` ASC, `createdAt` DESC | Collection |
| `expenses`  | `groupId` ASC, `isDeleted` ASC, `createdAt` DESC | Collection |
| `groups`    | `memberIds` ASC, `isArchived` ASC           | Collection |
| `balances`  | `creditorId` ASC, `isSettled` ASC           | Collection |
| `balances`  | `debtorId` ASC, `isSettled` ASC             | Collection |

> 💡 **Tip:** When you run the app and see an error about "requires an index", Firebase will give you a direct link in the browser console to create the index automatically. Just click the link!

---

## 2. Download & Install

### Requirements
- Node.js version 18 or higher — download at https://nodejs.org
- npm (comes with Node.js)

### Check your Node version
```bash
node --version
# Should show v18.x.x or higher
```

### Extract the project
```bash
# If you downloaded a zip, extract it first
# Then open terminal/command prompt in the project folder

cd spliteasy   # go into the project folder
```

### Install dependencies
```bash
npm install
```
This will download all required packages. Takes 1-2 minutes.

---

## 3. Configure Environment

1. In the project folder, find the file named `.env.example`
2. Create a copy named `.env` (no `.example`):
   - Windows: `copy .env.example .env`
   - Mac/Linux: `cp .env.example .env`
3. Open `.env` in any text editor (Notepad, VS Code, etc.)
4. Replace the placeholder values with your Firebase config from Step 5:

```
REACT_APP_FIREBASE_API_KEY=AIza...your-real-key...
REACT_APP_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
REACT_APP_FIREBASE_PROJECT_ID=your-project-id
REACT_APP_FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
REACT_APP_FIREBASE_MESSAGING_SENDER_ID=123456789
REACT_APP_FIREBASE_APP_ID=1:123456:web:abcdef
```

5. Save the file.

---

## 4. Run the App

```bash
npm start
```

The app will open automatically at http://localhost:3000

> On mobile: Open your computer's local IP address on your phone's browser.
> Find your IP with: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
> Then open: `http://192.168.x.x:3000`

---

## 5. Database Structure

### Collection: `users`
```
users/{uid}
├── uid: string
├── name: string
├── email: string | null
├── phone: string | null
├── avatarColor: string         # HEX color for avatar
├── createdAt: timestamp
└── updatedAt: timestamp
```

### Collection: `groups`
```
groups/{groupId}
├── name: string
├── description: string
├── type: 'trip' | 'home' | 'food' | 'couple' | 'other'
├── memberIds: string[]         # array of user UIDs
├── createdBy: string           # UID of creator
├── totalExpenses: number       # running total
├── isArchived: boolean
├── createdAt: timestamp
└── updatedAt: timestamp
```

### Collection: `expenses`
```
expenses/{expenseId}
├── description: string
├── amount: number              # total amount
├── paidBy: string              # UID of person who paid
├── splitType: 'equal' | 'exact' | 'percentage'
├── splits: { [uid]: number }   # amount each person owes
├── participantIds: string[]    # all participant UIDs
├── groupId: string | null      # null if personal split
├── category: string            # 'food', 'transport', etc.
├── date: string                # ISO date string
├── notes: string
├── isDeleted: boolean
├── isSettled: boolean
├── createdAt: timestamp
└── updatedAt: timestamp
```

### Collection: `balances`
```
balances/{balanceId}
├── debtorId: string            # who owes money
├── creditorId: string          # who is owed money
├── amount: number              # amount owed
├── expenseId: string           # source expense
├── groupId: string | null
├── isSettled: boolean
├── settledAt: timestamp | null
├── settlementId: string | null # reference to settlement
└── createdAt: timestamp
```

### Collection: `settlements`
```
settlements/{settlementId}
├── payerId: string             # who paid
├── receiverId: string          # who received
├── amount: number
├── groupId: string | null
├── note: string
└── createdAt: timestamp
```

---

## 6. Deploy to Internet (Optional)

### Install Firebase CLI
```bash
npm install -g firebase-tools
```

### Login & Init
```bash
firebase login
firebase init hosting
# Select your project
# Public directory: build
# Single page app: Yes
# Overwrite index.html: No
```

### Build & Deploy
```bash
npm run build
firebase deploy
```

Your app will be live at: `https://your-project-id.web.app`

---

## 🔧 Troubleshooting

| Problem | Solution |
|---------|----------|
| `npm install` fails | Delete `node_modules` folder, run `npm install` again |
| Firebase errors | Double-check `.env` values match Firebase console exactly |
| "Missing index" error | Click the link in browser console to auto-create the index |
| Phone OTP not working | Enable Phone Auth in Firebase Console. Also add your domain to authorized domains in Auth settings |
| Blank screen | Open browser developer tools (F12), check Console tab for errors |

---

## 📱 Features
- ✅ Login with Email/Password or Phone OTP
- ✅ Create groups (trips, home, food, etc.)
- ✅ Add expenses with equal, exact, or percentage splits
- ✅ Track who owes what to whom
- ✅ Smart debt simplification
- ✅ Record settlements
- ✅ Activity history
- ✅ Mobile-first dark theme UI
