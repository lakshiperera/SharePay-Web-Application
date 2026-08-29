# 📊 SharePay / Splitwise Clone — Comprehensive Codebase & Schema Analysis

> **Date:** August 14, 2026  
> **Status:** Codebase Audit & Architectural Review (No changes applied)  
> **Repository Target:** `lakshiperera/SharePay-Web-Application` (`E:\splitwise-clone`)

---

## 1. Full File & Component Structure

### 1.1 Complete Project Hierarchy

```
E:\splitwise-clone/
├── .env                              # Firebase configuration environment variables
├── .firebaserc                       # Firebase project target (`spliteasy-b8db2`)
├── firebase.json                     # Firebase Hosting configuration (build directory rewrites)
├── firestore.rules                   # Cloud Firestore security rules
├── package.json                      # npm manifest (React 18, React Router v6, Firebase v10.8)
├── README.md                         # Setup & project documentation
├── FUNCTIONS_SUMMARY.md              # Documentation of core business logic
├── UI_REDESIGN_SUMMARY.md            # Summary of responsive & visual redesign
├── SEARCH_FIX_DOCUMENTATION.js       # Search function documentation & test script
├── temp_fix.js / temp_patch.js       # Local utility scripts
├── public/
│   ├── index.html                    # Root HTML document
│   └── img/
│       └── logo.png                  # SharePay logo asset
├── src/
│   ├── index.js                      # Application entry point
│   ├── App.js                        # Root routing and layout orchestration
│   ├── context/
│   │   └── AuthContext.js            # Authentication state provider & profile context
│   ├── hooks/
│   │   └── useIsMobile.js            # Responsive breakpoint hook (<= 768px)
│   ├── styles/
│   │   ├── variables.css             # CSS design tokens (colors, spacing, shadows)
│   │   └── globals.css               # Global styling, CSS reset, font definitions
│   ├── utils/
│   │   └── balanceCalculator.js      # Debt simplification, balance netting, currency formatters
│   ├── services/
│   │   ├── firebase.js               # Firebase App, Auth, & Firestore initialization
│   │   ├── authService.js            # Auth providers (Email, Phone, Google, Apple) & user doc creation
│   │   ├── userService.js            # User retrieval, prefix/normalized search, profile updates
│   │   ├── expenseService.js         # Expense CRUD, split calculation, balance recalculation
│   │   ├── settlementService.js      # Settle-up recording, partial payment handling, auto-settlement
│   │   ├── remainingBalanceService.js # Credit/overpayment ledger & auto-netting engine
│   │   ├── groupService.js           # Group creation, member management, group expense queries
│   │   └── inviteService.js          # Group invite token generation & invitation link processing
│   ├── components/
│   │   ├── common/
│   │   │   ├── UI.jsx                # Reusable primitives (Button, Input, Card, Avatar, Modal, etc.)
│   │   │   ├── UserSearch.jsx        # Debounced user search autocomplete
│   │   │   └── BottomNav.jsx         # Standalone bottom navigation bar
│   │   ├── layout/
│   │   │   ├── DesktopLayout.jsx     # Desktop shell with fixed 240px sidebar & header
│   │   │   ├── MobileLayout.jsx      # Mobile shell with top logo bar & bottom FAB navigation
│   │   │   └── # Code Citations.md   # Third-party attribution
│   │   ├── auth/
│   │   │   ├── AuthPage.jsx          # Tabbed Login / Register landing component
│   │   │   ├── Login.jsx             # Dedicated Login page (responsive 2-col desktop / mobile card)
│   │   │   ├── Register.jsx          # Dedicated Register page with invite token handling
│   │   │   ├── OnboardingPage.jsx    # OAuth first-time profile completion page
│   │   │   ├── ProfilePage.jsx       # Profile inspection, inline update, & logout
│   │   │   ├── ProfileCompletionModal.jsx # Modal variant for profile completion
│   │   │   └── ResetPasswordPage.jsx # Password reset submission form
│   │   ├── dashboard/
│   │   │   ├── Dashboard.jsx         # Main dashboard: balance summary, payment/settle splits, recent feed
│   │   │   └── ActivityPage.jsx      # Unified activity timeline (expenses & settlements) with filtering
│   │   ├── expenses/
│   │   │   ├── AddExpense.jsx        # Expense creation form (Equal, Exact, Percentage splits)
│   │   │   ├── ExpenseDetail.jsx     # Detailed expense breakdown, split ledger, & history
│   │   │   └── EditExpenseModal.jsx  # Expense editor modal with split re-calculation
│   │   ├── groups/
│   │   │   ├── GroupsPage.jsx        # Groups index, weekly spending totals, create group modal
│   │   │   ├── GroupDetail.jsx       # Group hub (Expenses, Balances, & Settlement tabs)
│   │   │   └── InviteLinkModal.jsx   # Post-creation invite link sharing modal
│   │   └── friends/
│   │       └── FriendsPage.jsx       # Friends ledger index with net balances & auto-settle status
│   └── pages/
│       ├── FriendDetailPage.jsx      # Friend-to-friend ledger & bilateral settlement modal
│       └── InvitePage.jsx            # Public join page for tokenized group invitation links
└── src/{components/                  # ⚠️ Accidental shell-expansion artifact directory
```

---

### 1.2 Component & Module Dependency Graph

```mermaid
graph TD
    App[App.js] --> AuthContext[AuthContext.js]
    App --> DesktopLayout[DesktopLayout.jsx]
    App --> MobileLayout[MobileLayout.jsx]
    App --> AuthPage[AuthPage.jsx]
    App --> Login[Login.jsx]
    App --> Register[Register.jsx]
    App --> Dashboard[Dashboard.jsx]
    App --> GroupsPage[GroupsPage.jsx]
    App --> GroupDetail[GroupDetail.jsx]
    App --> AddExpense[AddExpense.jsx]
    App --> ExpenseDetail[ExpenseDetail.jsx]
    App --> FriendsPage[FriendsPage.jsx]
    App --> FriendDetailPage[FriendDetailPage.jsx]
    App --> ActivityPage[ActivityPage.jsx]
    App --> ProfilePage[ProfilePage.jsx]
    App --> InvitePage[InvitePage.jsx]

    Dashboard --> expenseService[expenseService.js]
    Dashboard --> settlementService[settlementService.js]
    Dashboard --> remainingBalanceService[remainingBalanceService.js]
    Dashboard --> userService[userService.js]
    Dashboard --> balanceCalc[balanceCalculator.js]

    AddExpense --> expenseService
    AddExpense --> groupService[groupService.js]
    AddExpense --> UserSearch[UserSearch.jsx]

    ExpenseDetail --> expenseService
    ExpenseDetail --> EditExpenseModal[EditExpenseModal.jsx]

    GroupDetail --> groupService
    GroupDetail --> settlementService
    GroupDetail --> inviteService[inviteService.js]
    GroupDetail --> balanceCalc

    FriendsPage --> expenseService
    FriendsPage --> settlementService
    FriendsPage --> remainingBalanceService
    
    InvitePage --> inviteService
    InvitePage --> userService

    expenseService --> remainingBalanceService
    expenseService --> balanceCalc
    expenseService --> firebase[firebase.js]
    settlementService --> remainingBalanceService
    settlementService --> firebase
    groupService --> firebase
    inviteService --> firebase
    userService --> firebase
    authService[authService.js] --> firebase
```

---

## 2. Detailed Firestore Schema & Collection Mapping

### 2.1 Collection: `users`
*Represents registered user accounts and their search-optimized metadata.*

- **Document ID:** Firebase Auth `uid`
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `uid` | `string` | Unique Firebase Auth ID |
  | `name` | `string` | User display name |
  | `nameLower` | `string` | Lowercase name for prefix queries (`>=`, `<= \uf8ff`) |
  | `email` | `string \| null` | User email address |
  | `emailLower` | `string \| null` | Lowercase email for case-insensitive exact matching |
  | `phone` | `string \| null` | Raw phone number string |
  | `phoneNormalized` | `string \| null` | Phone number stripped of non-digits (keeps `+`) |
  | `photoURL` | `string \| null` | Profile picture URL |
  | `avatarColor` | `string` | HEX color for generated avatar |
  | `profileComplete`| `boolean` | Onboarding completion flag |
  | `totalOwed` | `number` | Initialized to 0 (Unused/Dead field) |
  | `totalOwes` | `number` | Initialized to 0 (Unused/Dead field) |
  | `createdAt` | `Timestamp` | Document creation timestamp |
  | `updatedAt` | `Timestamp` | Document last modified timestamp |

- **Readers:**
  - `userService.js`: `getUserById(uid)`, `getUsersByIds(uids)`, `searchUsersByEmail()`, `searchUsersByPhone()`, `searchUsersByName()`, `searchUsersByQuery()`
  - `authService.js`: `verifyOtp()`, `signInWithGoogle()`, `signInWithApple()`, `createUserDocument()`
  - `AuthContext.js`: `onAuthStateChanged()` (populates `userProfile`)
  - `ExpenseDetail.jsx`, `Dashboard.jsx`, `GroupDetail.jsx`, `ActivityPage.jsx`, `InvitePage.jsx`
- **Writers:**
  - `authService.js`: `createUserDocument()` (`setDoc`)
  - `userService.js`: `updateUserProfile()` (`updateDoc`)
  - `OnboardingPage.jsx` & `ProfileCompletionModal.jsx`: `updateDoc` (marks `profileComplete: true`)

---

### 2.2 Collection: `groups`
*Groups created for collaborative multi-user bill splitting.*

- **Document ID:** Auto-generated Firestore ID
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `name` | `string` | Name of the group |
  | `description` | `string` | Optional group description |
  | `type` | `string` | Category (`trip`, `home`, `apartment`, `work`, etc.) |
  | `avatarColor` | `string` | HEX color for group avatar |
  | `memberIds` | `string[]` | Array of member user UIDs (includes creator) |
  | `createdBy` | `string` | UID of group creator |
  | `totalExpenses` | `number` | Aggregated total amount spent in group |
  | `isArchived` | `boolean` | Soft-delete flag |
  | `createdAt` | `Timestamp` | Group creation timestamp |
  | `updatedAt` | `Timestamp` | Group last modified timestamp |

- **Readers:**
  - `groupService.js`: `getGroup(groupId)`, `getUserGroups(uid)` (`where('memberIds', 'array-contains', uid), where('isArchived', '==', false)`)
  - `GroupsPage.jsx`, `GroupDetail.jsx`, `AddExpense.jsx`
- **Writers:**
  - `groupService.js`: `createGroup()` (`addDoc`), `updateGroup()`, `addMemberToGroup()`, `removeMemberFromGroup()`, `archiveGroup()`
  - `expenseService.js`: `addExpense()` (`increment(amount)`), `deleteExpense()` (`increment(-amount)`), `editExpense()` (`increment(diff)`)
  - `inviteService.js`: `joinGroupViaInvite()` (`arrayUnion(uid)`)

---

### 2.3 Collection: `expenses`
*Primary ledger records for single or multi-user expenses.*

- **Document ID:** Auto-generated Firestore ID
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `description` | `string` | Title or purpose of expense |
  | `amount` | `number` | Total monetary expense amount |
  | `paidBy` | `string` | UID of user who paid the bill |
  | `splitType` | `string` | Split strategy: `equal`, `exact`, `percentage` |
  | `splits` | `map<string, number>` | Map of `{ [uid]: owedAmount }` |
  | `participantIds` | `string[]` | UIDs of all participants involved in split |
  | `groupId` | `string \| null` | Associated group ID (or `null` if personal) |
  | `category` | `string` | Category key (`food`, `transport`, etc.) |
  | `date` | `string` (ISO) | ISO date string representing expense date |
  | `notes` | `string` | Optional user notes |
  | `isDeleted` | `boolean` | Soft-deletion flag |
  | `isSettled` | `boolean` | Settlement flag |
  | `createdBy` | `string` | UID of user who recorded the expense |
  | `editHistory` | `object[]` | Audit trail of edits `[{ editedBy, editedByUid, editedAt }]` |
  | `createdAt` | `Timestamp` | Creation timestamp |
  | `updatedAt` | `Timestamp` | Last modification timestamp |

- **Readers:**
  - `expenseService.js`: `getExpense(expenseId)`, `getUserExpenses(uid)` (`where('participantIds', 'array-contains', uid), where('isDeleted', '==', false), orderBy('createdAt', 'desc')`), `getUserBalances(uid)`
  - `groupService.js`: `getGroupExpenses(groupId)` (`where('groupId', '==', groupId), where('isDeleted', '==', false), orderBy('createdAt', 'desc')`)
  - `GroupsPage.jsx`: `calculateWeeklyTotals()` (`where('groupId', '==', id), where('isDeleted', '==', false)`)
  - `FriendDetailPage.jsx`, `ActivityPage.jsx`, `Dashboard.jsx`, `ExpenseDetail.jsx`
- **Writers:**
  - `expenseService.js`: `addExpense()` (`batch.set`), `deleteExpense()` (`batch.update isDeleted: true`), `editExpense()` (`batch.update`)

---

### 2.4 Collection: `balances`
*Bilateral debt ledger entries generated per non-payer participant per expense.*

- **Document ID:** Auto-generated Firestore ID
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `debtorId` | `string` | UID of user owing the debt |
  | `creditorId` | `string` | UID of user owed the debt |
  | `amount` | `number` | Outstanding balance amount |
  | `expenseId` | `string` | Originating expense document ID |
  | `groupId` | `string \| null` | Group ID if associated with a group |
  | `isSettled` | `boolean` | True if fully paid or auto-settled |
  | `autoSettled` | `boolean` | True if settled via credit netting |
  | `partiallyPaid` | `boolean` | True if partial settlement reduced amount |
  | `lastPartialAt` | `Timestamp` | Timestamp of last partial payment |
  | `lastPartialSettlementId` | `string` | Settlement ID of partial payment |
  | `settledAt` | `Timestamp \| null` | Timestamp when fully settled |
  | `settlementId` | `string \| null` | Associated settlement doc ID |
  | `createdAt` | `Timestamp` | Creation timestamp |

- **Readers:**
  - `expenseService.js`: `getUserBalances(uid)` (`where('creditorId', '==', uid), where('isSettled', '==', false)` and `where('debtorId', '==', uid), where('isSettled', '==', false)`), `deleteExpense()`, `editExpense()`
  - `settlementService.js`: `recordSettlement()`, `recordAutoSettlement()`
  - `GroupDetail.jsx`: (`where('groupId', '==', groupId), where('isSettled', '==', false)`)
- **Writers:**
  - `expenseService.js`: `addExpense()` (`batch.set`), `deleteExpense()` (`batch.delete`), `editExpense()` (`batch.delete` & `batch.set`)
  - `settlementService.js`: `recordSettlement()` (`batch.update`), `recordAutoSettlement()` (`batch.update`)

---

### 2.5 Collection: `settlements`
*Transaction records created when debts are paid manually or auto-cleared.*

- **Document ID:** Auto-generated Firestore ID
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `payerId` | `string` | UID of user paying the settlement |
  | `receiverId` | `string` | UID of user receiving the settlement |
  | `amount` | `number` | Amount paid in this transaction |
  | `exactOwed` | `number` | Debt amount owed prior to settlement |
  | `isPartial` | `boolean` | True if amount paid < exact owed |
  | `remaining` | `number` | Remaining unsettled balance if partial |
  | `status` | `string` | `partial` or `settled` |
  | `autoSettled` | `boolean` | True if cleared via remaining balance credit |
  | `leftover` | `number` | Remaining credit balance after netting |
  | `type` | `string` | `manual` or `auto` |
  | `groupId` | `string \| null` | Associated group ID |
  | `expenseId` | `string \| null` | Set when created during auto-settled expense |
  | `note` | `string` | Payment note / description |
  | `createdAt` | `Timestamp` | Transaction timestamp |

- **Readers:**
  - `settlementService.js`: `getUserSettlements(uid)` (`where('payerId', '==', uid)` & `where('receiverId', '==', uid)`), `getPartialPaymentInfo(payerId, receiverId)`
  - `Dashboard.jsx`: (`where('receiverId', '==', uid), where('groupId', '!=', null)`)
  - `ActivityPage.jsx`: via `getUserSettlements()`
- **Writers:**
  - `settlementService.js`: `recordSettlement()` (`batch.set`), `recordAutoSettlement()` (`batch.set`)
  - `expenseService.js`: `addExpense()` (`batch.set` when auto-settling)

---

### 2.6 Collection: `remainingBalances`
*Credit ledger storing overpayments and credit buffers between user pairs.*

- **Document ID:** Auto-generated Firestore ID
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `fromUid` | `string` | User who overpaid / holds the credit |
  | `toUid` | `string` | User who owes the credit back |
  | `amount` | `number` | Available credit amount |
  | `groupId` | `string \| null` | Optional group reference |
  | `resolved` | `boolean` | True when credit is fully consumed (0.00) |
  | `createdAt` | `Timestamp` | Credit creation timestamp |
  | `updatedAt` | `Timestamp` | Last modification timestamp |

- **Readers:**
  - `remainingBalanceService.js`: `getRemainingBalance()`, `getUserRemainingBalances()`, `getRemainingBalanceAmount()`, `checkAndAutoSettle()`, `netExpenseWithRemainingBalance()` (all querying `where('fromUid', '==', ...), where('toUid', '==', ...), where('resolved', '==', false)`)
- **Writers:**
  - `remainingBalanceService.js`: `createRemainingBalance()` (`addDoc`), `resolveRemainingBalance()` (`updateDoc`), `netExpenseWithRemainingBalance()` (`addDoc` / `updateDoc`)
  - `settlementService.js`: `recordSettlement()` (triggers `createRemainingBalance` upon overpayment)

---

### 2.7 Collection: `invites`
*Tokenized invitation records for public group join links.*

- **Document ID:** Auto-generated token ID (`token`)
- **Fields:**
  | Field Name | Type | Description |
  |---|---|---|
  | `groupId` | `string` | Target group ID |
  | `groupName` | `string` | Target group name |
  | `createdBy` | `string` | UID of user who generated the invite |
  | `createdAt` | `Timestamp` | Invite creation timestamp |
  | `active` | `boolean` | Flag indicating if link is active |

- **Readers:**
  - `inviteService.js`: `getInviteByToken(token)` (`getDoc`), `getGroupInviteLink(groupId)` (`where('groupId', '==', groupId), where('active', '==', true), orderBy('createdAt', 'desc'), limit(1)`)
  - `InvitePage.jsx`, `GroupDetail.jsx`
- **Writers:**
  - `inviteService.js`: `createGroupInvite()` (`addDoc`)

---

## 3. Inconsistencies, Vulnerabilities & Risk Analysis

### 🚨 Critical Security & Rule Mismatches

1. **Missing `invites` Security Rule in `firestore.rules` (Critical)**:
   - `firestore.rules` has no rule defined for `/invites/{inviteId}`.
   - Under Firestore security rules, any unmapped collection defaults to `allow read, write: if false;`.
   - **Impact:** Calling `createGroupInvite()` or `getInviteByToken()` will fail in production with `FirebaseError: Missing or insufficient permissions`.

2. **Group Joining Permission Blocker in `firestore.rules` (Critical)**:
   - `firestore.rules` lines 36-37 enforce:
     ```javascript
     match /groups/{groupId} {
       allow update: if isAuth() && request.auth.uid in resource.data.memberIds;
     }
     ```
   - In `inviteService.js:89`, an invited user attempts:
     ```javascript
     batch.update(doc(db, 'groups', groupId), {
       memberIds: arrayUnion(uid),
     });
     ```
   - **Impact:** Because the joining user is not yet in `resource.data.memberIds`, Firestore security rules evaluate to `false` and reject the update with `permission-denied`. New users cannot join groups via invite links!

3. **`balances` Deletion Permission Risk on Multi-Participant Groups (High)**:
   - `firestore.rules` lines 67-70:
     ```javascript
     allow delete: if isAuth() && (
       request.auth.uid == resource.data.debtorId ||
       request.auth.uid == resource.data.creditorId
     );
     ```
   - When an expense is deleted or edited in `expenseService.js:167` and `225`, the editor deletes all `balances` matching `expenseId`.
   - **Impact:** If user A deletes an expense involving user B and user C where user A is neither debtor nor creditor for that specific pair's balance doc, the batch delete will fail with `permission-denied`.

---

### ⚠️ Data Layer & Schema Inconsistencies

4. **Dead / Unmaintained Schema Fields in `users`**:
   - `authService.js:154-155` initializes `totalOwed: 0` and `totalOwes: 0` on user creation.
   - These fields are never read or updated by `expenseService` or `settlementService` (the app calculates totals dynamically from the `balances` collection).

5. **Sorting Inversion & N+1 Query in `expenseService.getUserBalances()`**:
   - In `expenseService.js:296-302`:
     ```javascript
     const recentExpQ = query(
       collection(db, 'expenses'),
       where('participantIds', 'array-contains', uid),
       where('isDeleted', '==', false),
       orderBy('createdAt', 'asc') // ⚠️ Should be 'desc'
     );
     ```
   - `orderBy('createdAt', 'asc')` sorts oldest first, so `recentExpSnap.docs.find(...)` selects the *oldest* rather than the *newest* expense.
   - This query executes inside a `for...of` loop iterating over every active balance, causing N sequential Firestore queries on every dashboard load.

6. **Direct Inequality Query on Settlements in `Dashboard.jsx`**:
   - `Dashboard.jsx:71`: `where('groupId', '!=', null)` on `settlements`.
   - Firestore inequality operators require dedicated single-field indexing and composite handling, and bypass the service encapsulation pattern used elsewhere.

7. **Date Type Representation Divergence**:
   - `expenses.date`: Stored as ISO string (`"2026-08-14T..."`).
   - `expenses.createdAt`: Stored as Firestore `serverTimestamp()`.
   - `settlements.createdAt`: Stored as `Timestamp.now()` in `settlementService.js`, but `serverTimestamp()` in `expenseService.js`.
   - `balances.settledAt`: Stored as `Timestamp.now()`.
   - Some UI components call `.toDate()`, others call `new Date(string)`, and others use `.seconds * 1000`. Inconsistent date formats lead to `NaN` or `Invalid Date` crashes if documents are structured differently.

---

### ⚠️ Navigation & Architectural Inconsistencies

8. **Broken Logout Route in `ProfilePage.jsx`**:
   - `ProfilePage.jsx:46` calls `navigate('/auth')`.
   - In `App.js`, no route `/auth` exists (the unauthenticated route is `/` or `/login`). This causes a fallback redirect.

9. **Mutating Side-Effects Inside `FriendsPage.jsx` Render Lifecycle**:
   - `FriendsPage.jsx:39-60` automatically executes `recordAutoSettlement()` mutations directly inside a `useEffect` data-fetching hook when it detects netting candidates.
   - Mutating backend state inside a reading `useEffect` risks race conditions, multiple redundant settlement writes, and re-fetch loops.

10. **Typo Folder in Codebase Root**:
    - `src/{components` exists on disk containing `{auth,dashboard,groups,expenses,friends,settlements,common},hooks,services,context,utils,styles}` created by shell brace expansion.

11. **CSS Syntax Error in `EditExpenseModal.jsx`**:
    - `EditExpenseModal.jsx:170`: `justifyContent: 'horizontal'` is invalid CSS syntax.

---

## 4. Complete Cross-Reference Summary Table

| Collection | Security Rule Match | Read Consistency | Write Consistency | Performance / Index Requirement |
|---|---|---|---|---|
| `users` | ✅ Authenticated read, owner update | ✅ Consistent | ⚠️ Unmaintained `totalOwed`/`totalOwes` | Single-field indexes for `emailLower`, `nameLower`, `phoneNormalized` |
| `groups` | ❌ Blocks new members from joining | ✅ Consistent | ✅ Consistent | `memberIds` array-contains + `isArchived` |
| `expenses` | ⚠️ Risk on multi-user edit/delete | ⚠️ Oldest vs newest sort bug in balances | ✅ Consistent | `participantIds` + `isDeleted` + `createdAt` (desc), `groupId` + `isDeleted` + `createdAt` (desc) |
| `balances` | ⚠️ Delete restricted to balance debtors/creditors | ✅ Consistent | ✅ Consistent | `creditorId` + `isSettled`, `debtorId` + `isSettled`, `groupId` + `isSettled` |
| `settlements` | ⚠️ Missing group member visibility in rules | ⚠️ Direct query in `Dashboard.jsx` | ⚠️ Timestamp format divergence | `payerId` + `createdAt` (desc), `receiverId` + `createdAt` (desc) |
| `remainingBalances`| ✅ Consistent | ✅ Consistent | ✅ Consistent | `fromUid` + `toUid` + `resolved` |
| `invites` | ❌ **Missing entirely from `firestore.rules`** | ✅ Consistent | ✅ Consistent | `groupId` + `active` + `createdAt` (desc) |

---

*Report prepared for review. Awaiting user instructions before making any modifications.*
