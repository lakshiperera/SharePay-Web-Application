// SEARCH FIX DOCUMENTATION
// ═══════════════════════════════════════════════════════════════════════════════

// 1. ROOT CAUSE ANALYSIS
// ─────────────────────────────────────────────────────────────────────────────
// Problem: User searches by email, phone, or name were returning empty results.
//
// Root Causes Identified:
//   a) Missing Case-Insensitive Normalization: Firestore queries were case-sensitive.
//      - searchUsersByEmail('Test@Email.com') ≠ searchUsersByEmail('test@email.com')
//      - searchUsersByName('John Doe') ≠ searchUsersByName('john doe')
//      - searchUsersByPhone('1234567890') ≠ searchUsersByPhone('+1234567890')
//
//   b) Firestore Read Permissions: `allow read: if isAuth()` was ambiguous.
//      - Changed to explicit `allow get, list:` to permit queries on users collection
//
//   c) User Document Normalization Missing: New user docs weren't storing normalized
//      fields (nameLower, emailLower, phoneNormalized) needed for case-insensitive search.

// 2. SOLUTION IMPLEMENTED
// ─────────────────────────────────────────────────────────────────────────────

// A. USER SERVICE NORMALIZATION (src/services/userService.js)
// ──────────────────────────────────────────────────────────
// Three internal helper functions normalize user input for matching:
//
//   const normalizeEmail = (value) => value ? value.trim().toLowerCase() : null;
//   const normalizeName = (value) => value ? value.trim().toLowerCase() : null;
//   const normalizePhone = (value) => value ? value.replace(/[^\\d+]/g, '') : null;
//
// searchUsersByEmail(email):
//   1. Normalizes input to lowercase
//   2. Searches 'emailLower' field first (primary index for new docs)
//   3. Fallback: searches raw 'email' field (legacy docs without normalization)
//
// searchUsersByPhone(phone):
//   1. Strips special chars: '+1 234-567-8900' → '+12345678900'
//   2. Searches 'phoneNormalized' field first
//   3. Fallback: searches raw 'phone' field
//
// searchUsersByName(name):
//   1. Normalizes to lowercase
//   2. Uses range query ('>=', '<=', '\uf8ff' wildcard) for prefix matching
//      - 'john' matches 'john doe', 'johnny smith', 'johndoe123'
//   3. Fallback: exact match on raw 'name' field
//
// searchUsersByQuery(queryText):
//   - Detects if input is email (contains '@')
//   - Detects if input is phone (digits/spaces/dashes only)
//   - Otherwise treats as name

// B. USER DOCUMENT CREATION NORMALIZATION (src/services/authService.js)
// ─────────────────────────────────────────────────────────────────────
// New user documents now store normalized fields for searchability:
//
//   await setDoc(ref, {
//     name,
//     nameLower: name.trim().toLowerCase(),
//     email,
//     emailLower: email ? email.trim().toLowerCase() : null,
//     phone,
//     phoneNormalized: phone ? phone.replace(/[^\\d+]/g, '') : null,
//     // ... other fields
//   });

// C. FIRESTORE SECURITY RULES (firestore.rules)
// ────────────────────────────────────────────
// Updated to explicitly allow authenticated users to read/query users:
//
//   match /users/{userId} {
//     allow get, list: if request.auth != null;   // Any authenticated user can query
//     allow create: if isOwner(userId);
//     allow update: if isOwner(userId);
//     allow delete: if false;
//   }

// D. REUSABLE USERSEARCH COMPONENT (src/components/common/UserSearch.jsx)
// ─────────────────────────────────────────────────────────────────────
// New component consolidates search UI across all forms:
//
//   <UserSearch
//     label="Search people"
//     placeholder="Search by name, email or phone"
//     selectedUsers={[...]}
//     excludeIds={[userId1, userId2]}           // Hide current user, already selected
//     onSelectUser={(user) => { ... }}          // Called when user clicks result
//     onRemoveUser={(userId) => { ... }}        // Remove from selected list
//   />
//
// Features:
//   - 300ms debounce on input to throttle queries
//   - Displays selected users as chips with remove button
//   - Disabled users cannot be removed (e.g., expense payer)
//   - Error handling for failed queries
//   - Loading spinner during search

// 3. INTEGRATION POINTS
// ─────────────────────────────────────────────────────────────────────────────

// A. GROUP CREATION (src/components/groups/GroupsPage.jsx)
// ─────────────────────────────────────────────────────────
//   OLD: Manual searchUsersByEmail() + result list + manual chip rendering
//   NEW:
//   <UserSearch
//     selectedUsers={members}
//     excludeIds={[currentUser.uid, ...members.map(m => m.id)]}
//     onSelectUser={addMember}
//     onRemoveUser={id => setMembers(prev => prev.filter(x => x.id !== id))}
//   />
//   ✓ Works with name, email, phone search
//   ✓ Reusable component, cleaner code

// B. ADD EXPENSE PARTICIPANT SEARCH (src/components/expenses/AddExpense.jsx)
// ──────────────────────────────────────────────────────────────────────────
//   OLD: Manual searchUsersByEmail() only, limited to non-group expenses
//   NEW:
//   <UserSearch
//     selectedUsers={participants.map(p => ({ id: p.uid, name: p.name, ... }))}
//     excludeIds={participants.map(p => p.uid)}
//     disabledRemoveIds={[currentUser.uid]}     // Can't remove current user
//     onSelectUser={addParticipant}
//     onRemoveUser={removeParticipant}
//   />
//   ✓ Works with name, email, phone
//   ✓ Prevents duplicate participants
//   ✓ Current user cannot be removed

// C. PAID BY DROPDOWN (src/components/expenses/AddExpense.jsx)
// ────────────────────────────────────────────────────────────
//   Already functional: selects from <participants> array populated via UserSearch

// 4. FIREBASE INDEX REQUIREMENTS
// ─────────────────────────────────────────────────────────────────────────────
// Firestore may request composite indexes for range queries on nameLower:
//   Collection: users
//   Fields:     nameLower (Ascending), createdAt (Descending)
//
// Hint: If queries on 'nameLower' return empty, check Firebase Console:
//   Firestore → Indexes → Create composite index
//   (Firebase auto-links in error messages)

// 5. BACKWARD COMPATIBILITY
// ─────────────────────────────────────────────────────────────────────────────
// Old user documents WITHOUT normalized fields (nameLower, emailLower, phoneNormalized)
// still work via fallback queries:
//
//   searchUsersByEmail('test@example.com') →
//     1. Try 'emailLower' == 'test@example.com' (fails for old docs)
//     2. Fallback: 'email' == 'test@example.com' (succeeds)
//
// New documents created via registerWithEmail() / verifyOtp() store all fields.
// Existing user docs can be migrated by calling updateUserProfile():
//   await updateUserProfile(uid, { name: user.name, email: user.email, phone: user.phone });
//   → Stores normalized versions

// 6. TESTING THE FIXES
// ─────────────────────────────────────────────────────────────────────────────
// Add Expense form:
//   1. Click "Participants" search field
//   2. Try: 'john' (name), 'john@example.com' (email), '+1234567890' (phone)
//   3. Should return matching users regardless of case or format
//
// Create Group form:
//   1. Click "Add Members" search field
//   2. Same tests as above
//   3. Selected members appear as chips at top
//   4. Click × to remove (except disabled users)
//
// Edge Cases:
//   ✓ Empty search → no results
//   ✓ Partial match → 'jo' matches 'john', 'john doe'
//   ✓ Special chars → '+1-234-567-8900' matches '+12345678900'
//   ✓ Already selected → excluded from results
//   ✓ Case-insensitive → 'JOHN' matches 'john', 'John Doe'

export default {};
