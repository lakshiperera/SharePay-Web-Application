# Splitwise Clone - Functions Logic Summary

## 1. AUTHENTICATION SERVICE (`authService.js`)

### **Email/Password Auth**
- **`registerWithEmail({ name, email, password })`**
  - Creates Firebase user with email/password
  - Updates user display name
  - Creates user document in Firestore

- **`loginWithEmail({ email, password })`**
  - Authenticates user with email and password
  - Returns Firebase user object

### **Phone Authentication**
- **`setupRecaptcha(containerId)`**
  - Initializes reCAPTCHA verifier for phone auth
  - Stores in window.recaptchaVerifier for later use

- **`sendOtp(phoneNumber)`**
  - Sends OTP to phone number using reCAPTCHA
  - Stores confirmation result in window.confirmationResult

- **`verifyOtp(otp)`**
  - Verifies OTP code
  - Creates user document if first-time user
  - Returns authenticated user object

### **Google Sign-In**
- **`signInWithGoogle()`**
  - Opens Google authentication popup
  - Creates user document if new user
  - Stores user metadata (name, email, photo)

### **Logout**
- **`logOut()`**
  - Signs out current user from Firebase

### **User Document Management**
- **`createUserDocument(user, extra)`**
  - Creates user profile in Firestore with normalized fields
  - Stores: uid, name, email, phone, photoURL, avatarColor
  - Generates random avatar color if not provided
  - Normalizes email/phone for search queries

- **`generateAvatarColor()`**
  - Returns random color from predefined palette for user avatar

---

## 2. USER SERVICE (`userService.js`)

### **Retrieval Functions**
- **`getUserById(uid)`**
  - Fetches single user by ID from Firestore
  - Returns user object with all fields

- **`getUsersByIds(uids)`**
  - Fetches multiple users in parallel
  - Returns array of user objects

### **Search Functions**
- **`searchUsersByEmail(email)`**
  - Case-insensitive email search using normalized field
  - Fallback search on raw email field for legacy data
  - Returns all matching users

- **`searchUsersByPhone(phone)`**
  - Normalizes phone (removes non-digits except +)
  - Searches normalized field first, then raw field
  - Returns matching users

- **`searchUsersByName(name)`**
  - Case-insensitive prefix search using normalized name field
  - Uses range query: `nameLower >= 'searchterm'` AND `nameLower <= 'searchterm\uf8ff'`
  - Fallback to exact name match for legacy records

- **`searchUsersByQuery(queryText)`**
  - Smart search router:
    - If contains `@` → search by email
    - If contains digits → search by phone
    - Otherwise → search by name
  - Returns matching users from appropriate search type

### **Update Function**
- **`updateUserProfile(uid, data)`**
  - Updates user profile fields
  - Normalizes fields: name, email, phone
  - Stores lowercase versions for case-insensitive search
  - Updates `updatedAt` timestamp

---

## 3. EXPENSE SERVICE (`expenseService.js`)

### **Split Calculation**
- **`calculateSplits(amount, splitType, participants)`**
  - **EQUAL**: Divides amount equally among participants (handles rounding on last person)
  - **EXACT**: Uses exact amounts provided per participant
  - **PERCENTAGE**: Calculates share based on percentage (totals 100%)
  - Returns `{ [uid]: amount }` map

### **Expense Creation**
- **`addExpense({ description, amount, paidBy, splitType, participants, groupId, category, date, notes })`**
  - Creates expense document with metadata
  - Calculates splits based on split type
  - For each participant (except payer):
    - Checks remaining balance with payer
    - Nets the new expense share against remaining balance
    - Tracks if auto-settled
  - Creates balance ledger entries for non-zero amounts
  - Updates group total if group expense
  - Uses Firestore batch for atomicity
  - Returns expense ID

### **Retrieval Functions**
- **`getExpense(expenseId)`**
  - Fetches single expense document

- **`getUserExpenses(uid)`**
  - Fetches all non-deleted expenses where user is participant
  - Ordered by creation date (newest first)

### **Balance Calculation**
- **`getUserBalances(uid)`**
  - Queries balance ledger for both directions:
    - As creditor: what others owe me
    - As debtor: what I owe others
  - Calls `recalculateBalances()` to compute net amounts
  - Returns `{ [otherUid]: netAmount }` map

### **Deletion**
- **`deleteExpense(expenseId, groupId, amount)`**
  - Marks expense as deleted (soft delete)
  - Reduces group total expense
  - Deletes associated balance ledger entries

---

## 4. SETTLEMENT SERVICE (`settlementService.js`)

### **Settlement Recording**
- **`recordSettlement({ payerId, receiverId, amount, exactOwed, groupId, note })`**
  - Checks if remaining balance can auto-settle the debt
  - Creates settlement record in Firestore
  - If NOT auto-settled:
    - Finds all unsettled balance entries between the two users
    - Marks them as settled or reduces amount (if partial)
  - If amount paid > exactOwed (overpayment):
    - Creates remaining balance record for the difference
  - Uses batch write for consistency
  - Returns settlement ID and auto-settle status

### **Retrieval Function**
- **`getUserSettlements(uid)`**
  - Fetches settlements where user is payer or receiver
  - Combines both directions with `direction` flag ('paid' or 'received')
  - Returns sorted by creation date (newest first)

---

## 5. REMAINING BALANCE SERVICE (`remainingBalanceService.js`)

### **Creation & Management**
- **`createRemainingBalance(fromUid, toUid, amount, groupId)`**
  - Records overpayment/credit between two users
  - Creates doc: { fromUid, toUid, amount, resolved: false }
  - Returns document ID

- **`getRemainingBalance(uid1, uid2)`**
  - Checks both directions for unresolved remaining balance
  - Returns balance doc with `direction` flag ('forward' or 'reverse')

- **`resolveRemainingBalance(docId, leftover)`**
  - If leftover ≤ 0.01: marks as fully resolved
  - Otherwise: updates amount to leftover

### **Auto-Settlement Logic**
- **`checkAndAutoSettle(fromUid, toUid, debtAmount)`**
  - Checks if remaining balance can cover a debt
  - If remaining balance ≥ debtAmount:
    - Settles debt automatically
    - Updates remaining balance with leftover
    - Returns `{ autoSettled: true, leftover }`
  - Otherwise: returns `{ autoSettled: false }`

### **Expense Netting**
- **`netExpenseWithRemainingBalance(payerUid, participantUid, shareAmount)`**
  - Applied when creating new expense
  - Nets participant's share against payer's remaining balance
  - Three outcomes:
    - **Full coverage** (netShare ≤ 0): Expense auto-settled, creates reversed remaining balance if leftover
    - **Partial coverage** (0 < netShare < shareAmount): Partially auto-settled
    - **No remaining balance**: Returns full share amount unchanged
  - Returns `{ netShare, autoSettled, message }`

### **Retrieval Functions**
- **`getUserRemainingBalances(uid)`**
  - Fetches all unresolved remaining balances for user
  - Returns both directions (money from user, money to user)

- **`getRemainingBalanceAmount(uid1, uid2)`**
  - Calculates net remaining balance between two users
  - Positive = uid1 has money from uid2
  - Negative = uid1 owes money to uid2

---

## 6. GROUP SERVICE (`groupService.js`)

### **Group Operations**
- **`createGroup({ name, description, type, memberIds, createdBy, avatarColor })`**
  - Creates group document
  - Automatically includes createdBy in memberIds (Firestore rules requirement)
  - Initializes: totalExpenses: 0, isArchived: false
  - Returns group ID

- **`getGroup(groupId)`**
  - Fetches single group by ID

- **`getUserGroups(uid)`**
  - Fetches all non-archived groups where user is member
  - Uses `memberIds` array-contains query

- **`updateGroup(groupId, data)`**
  - Updates group fields
  - Updates `updatedAt` timestamp

### **Member Management**
- **`addMemberToGroup(groupId, uid)`**
  - Adds user to group's memberIds array

- **`removeMemberFromGroup(groupId, uid)`**
  - Removes user from group's memberIds array

### **Archive & Expenses**
- **`archiveGroup(groupId)`**
  - Sets `isArchived: true` (soft delete)

- **`getGroupExpenses(groupId)`**
  - Fetches all non-deleted expenses in group
  - Ordered by creation date

---

## 7. BALANCE CALCULATOR UTILITIES (`balanceCalculator.js`)

### **Balance Calculations**
- **`recalculateBalances(currentUid, creditorEntries, debtorEntries)`**
  - Computes net balance with each user
  - **Positive amount**: User owes me
  - **Negative amount**: I owe user
  - Returns `{ [otherUid]: netAmount }` map

- **`simplifyDebts(balances)`**
  - Optimizes multi-party debts using greedy algorithm
  - Sorts creditors (owed money) and debtors (owing money)
  - Matches creditors with debtors to minimize transactions
  - Returns array of `{ from, to, amount }` transactions needed

### **Formatting & Display**
- **`formatCurrency(amount, currency = 'LKR')`**
  - Formats amount as currency string (LKR by default)
  - Uses absolute value to show positive amounts

- **`getInitials(name)`**
  - Extracts initials from user name for avatar display
  - Returns up to 2 uppercase letters

### **Constants**
- **`EXPENSE_CATEGORIES`**: Array of expense types with emoji and labels
  - Food, Transport, Shopping, Entertainment, Utilities, Accommodation, Travel, Health, Other

- **`GROUP_TYPES`**: Array of group types
  - Trip, Home, Apartment, Hostel, Work, Dining, Event, Other

- **`GROUP_COLOURS`**: Predefined color palette for group avatars

---

## 8. AUTH CONTEXT (`AuthContext.js`)

### **State Management**
- **`AuthProvider` Component**
  - Tracks `currentUser` (Firebase auth user)
  - Tracks `userProfile` (Firestore user data)
  - Tracks `loading` state
  - Subscribes to Firebase auth state changes

- **`useAuth()` Hook**
  - Provides access to auth context
  - Returns `{ currentUser, userProfile, loading, refreshProfile }`
  - Throws error if used outside AuthProvider

### **Functions**
- **`refreshProfile()`**
  - Manually refreshes user profile from Firestore
  - Called when profile data changes outside auth context

---

## KEY LOGIC FLOWS

### 1. **Expense Creation with Auto-Settlement**
```
User creates expense →
Split calculated →
For each participant:
  - Check if payer has remaining balance to them
  - Net the share: shareAmount - remainingBalance
  - If fully covered: auto-settle, create reversed remaining balance
  - If partial: auto-settle, reduce remaining balance
→
Create balance entries for non-zero amounts →
Update group total
```

### 2. **Settlement Flow**
```
User clicks "Confirm Settlement" →
Check if remaining balance exists →
If exists: auto-settle, reduce remaining balance
If not: find balance entries, mark as settled →
If overpaid: create remaining balance for difference
```

### 3. **Auto-Settle Scenarios**
- **Blue Badge**: Remaining balance ≥ current debt (full coverage)
- **Green Badge**: Debt is zero but remaining balance exists (reverse netting)

### 4. **Debt Simplification**
```
Collect all net balances →
Separate creditors (positive) and debtors (negative) →
Greedily match: settle minimum of (creditor, debtor) amounts →
Generate minimal transaction list
```

### 5. **User Search**
```
User enters query →
If contains @: search by normalized email
If contains digits: search by normalized phone
Otherwise: search by normalized name prefix
→ Return matching users
```

---

## DATABASE STRUCTURE REFERENCES

### Collections Used:
- **users**: User profiles and metadata
- **expenses**: Expense records with splits
- **balances**: Ledger entries for who owes whom
- **settlements**: Payment records between users
- **remainingBalances**: Overpayment credits for auto-settlement
- **groups**: Group records with members and total
- **settlements**: Settlement transaction records

### Normalization Fields:
- `nameLower`, `emailLower`, `phoneNormalized`: For case-insensitive search

### Soft Deletes:
- `isDeleted: true` on expenses (not physically deleted)
- `isArchived: true` on groups (not physically deleted)
- `resolved: true` on remaining balances (marks as consumed)

---

## DESIGN PATTERNS

1. **Batch Writes**: Multiple Firestore updates grouped for atomicity
2. **Soft Deletes**: Records marked deleted, not physically removed
3. **Normalization**: Text fields stored in lowercase for case-insensitive search
4. **Auto-Settlement**: Remaining balances automatically net against new expenses
5. **Lazy Loading**: Data fetched on-demand in components
6. **Context API**: Global auth state management
