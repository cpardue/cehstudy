# CEHStudy Flashcard UI Improvements - Implementation TODO

**Repository:** cehstudy  
**Last Updated:** 2026-12-23  
**Status:** Planning Phase Complete, Ready for Implementation

> **Note on progress:** No implementation tasks are complete. An earlier session
> attempted tasks 1.1 / 1.3 / 5.1 but the changes were reverted after corrupting
> `index.html` and `styles.css`. All checkboxes below remain `[ ]` — that is accurate.

---

## 🚨 CRITICAL: Read This Before Editing Any File

**On 2026-12-23 a session corrupted `index.html` and `styles.css` on `main`,
breaking the live site at cehstudy.com. Both were rolled back successfully,
but this must not happen again.**

### What went wrong

1. **`index.html` was overwritten with JavaScript source.** A `github__update_file`
   call passed the contents of `flashcards_app.js` as the new HTML. Commit `aa4e0dd`.
2. **A second bad commit made it worse** by re-uploading the already-corrupted content.
3. **`styles.css` was rewritten from truncated context.** The file is ~19.8KB but only
   part of it was visible in context, so the rewrite silently dropped **71 selectors
   (~5.1KB)** — including `.seo-content`, `.disclaimer-box`, `.term-box`, `.btn-*`,
   `@keyframes flame-pop`, and `.chevron-btn:disabled`. Commit `ad33fec`.

### Root cause

**Reading a large file returns truncated content.** Editing from that truncated view
and writing the whole file back destroys everything that was cut off. This applies to
`index.html` (27KB), `styles.css` (19.8KB), `data.js`, `TODO.md` (80KB) and any other
large file in this repo.

### The rules that prevent this

1. **NEVER use `github__update_file` to rewrite a whole large file.** It replaces the
   entire file; anything you could not see is gone permanently from that commit.
2. **Prefer surgical edits.** Fetch the specific region you need, or append a new
   block at the end of a stylesheet rather than rewriting it.
3. **Always verify byte count after any write.** Compare against the size reported by
   the Contents API before and after. A shrinking file means data loss.
4. **Never trust a SHA you have not confirmed** via the Contents API. Inventing or
   guessing SHAs wastes turns and can mislead you.
5. **Check `git log` for the last-known-good commit before making risky changes**, so
   rollback is one step instead of an investigation.

### How to roll back (verified working procedure)

Helper scripts live in the Cline working directory, not the repo:
- `restore_file.js` — restores a local file to `main` via the Contents API, reading
  the PAT from `C:/Users/cpard/.cline/data/settings/cline_mcp_settings.json`.
  Supports `--dry-run`. **Always dry-run first.**
- `verify_index.js` — runs 12 integrity checks on an HTML file (doctype, closing tag,
  required element IDs, script includes).

To restore a known-good file:
```
# 1. Download the good version straight to disk (no context truncation)
node -e "fetch('<raw.githubusercontent URL at good commit>').then(r=>r.arrayBuffer()).then(b=>require('fs').writeFileSync('local.html',Buffer.from(b)))"

# 2. Verify it
node verify_index.js local.html

# 3. Add a JOBS entry in restore_file.js, dry-run, then run
node restore_file.js --dry-run
node restore_file.js
```

Note: `raw.githubusercontent.com` is CDN-cached and can lag ~60s behind a push.
Verify against the **Contents API** (`api.github.com/repos/.../contents/<path>?ref=main`)
instead, which reads the database directly.

### Known-good baseline

| File | Commit | Blob SHA | Size |
|---|---|---|---|
| `index.html` | `74d4791` | `86e0cb3` | 27,325 bytes / 461 lines |
| `styles.css` | `74d4791` | `66ea435` | 19,865 bytes |

Rollback commits that fixed the incident: `f7d8e3d` (index.html), `6021fb0` (styles.css).

---

## 📋 Instructions for Future Sessions

**IMPORTANT:** Before starting work on any item:
1. Check the checkbox status `[ ]` or `[x]` for each task
2. Only implement items marked with `[ ]` (incomplete)
3. Mark completed items as `[x]` immediately after finishing
4. Add completion date in parentheses next to checked items
5. This prevents duplicate work and keeps session context clean

**Example:**
- `[x] Fixed card height consistency (2026-12-24)` ← Already done, skip this
- `[ ] Add slide transitions` ← Not done, implement this

---

## 🎯 Priority 1: High Impact Quick Wins

### 1.1 Fix Card Height Consistency
**Impact:** HIGH | **Effort:** LOW | **Category:** Visual Stability

- [x] Set fixed height for all flashcards to prevent size jumping (2026-12-23)
  - Desktop: `height: 360px` ✅
  - Mobile: `height: 300px` ✅
  - Tablet: uses desktop value (no separate breakpoint needed)
- [x] Add text overflow handling with ellipsis or scrollable areas (2026-12-23)
  - Title clamped to 3 lines with `-webkit-line-clamp`
  - Info area has `max-height: 200px` with `overflow-y: auto` + scrollbar styling
- [ ] Implement "read more" expansion if answers exceed card space
- [ ] Test with longest questions and answers from all 20 modules
- [ ] Verify consistent appearance across different content lengths

**Files to modify:**
- `styles.css` - Update `.fc-card` height properties ✅
- Possibly add new CSS classes for overflow handling

**Testing checklist:**
- [ ] Click through 20+ random cards, verify no size changes
- [ ] Test on mobile viewport (375px width)
- [ ] Test on tablet viewport (768px width)
- [ ] Test on desktop viewport (1920px width)

---

### 1.2 Add Smooth Slide Transitions Between Cards
**Impact:** HIGH | **Effort:** MEDIUM | **Category:** Animation/UX

- [ ] Implement slide-out-left animation for exiting card
- [ ] Implement slide-in-right animation for entering card
- [ ] Apply animations via JavaScript when navigating (forward/backward)
- [ ] Ensure animations respect `prefers-reduced-motion` media query
- [ ] Test animation timing (target: 300ms total)
- [ ] Verify no layout shift during transitions

**CSS Classes to create:**
```css
.card-exit-left { /* slides out to left */ }
.card-enter-right { /* slides in from right */ }
.card-exit-right { /* for backward navigation */ }
.card-enter-left { /* for backward navigation */ }
```

**JavaScript changes needed:**
- `flashcards_app.js` - Update `renderCard()` function
- Add animation class application logic
- Handle animation completion callbacks

**Testing checklist:**
- [ ] Forward navigation shows smooth slide-left/slide-right
- [ ] Backward navigation shows smooth slide-right/slide-left
- [ ] Rapid clicking doesn't break animations
- [ ] Reduced motion preference disables animations gracefully

---

### 1.3 Improve Secondary Text Contrast
**Impact:** MEDIUM | **Effort:** LOW | **Category:** Accessibility/Readability

- [x] Change secondary text color from `#646669` to brighter value (2026-12-23)
  - Changed to `#8a8c8f` ✅ (contrast ratio ~4.6:1, passes WCAG AA)
- [ ] Verify contrast meets WCAG AA standards using browser dev tools
- [ ] Check all instances of dim/secondary text throughout the interface
- [ ] Test readability on various screen brightness levels

**Files to modify:**
- `styles.css` - Update CSS variable ✅

**Testing checklist:**
- [ ] Use WebAIM Contrast Checker to verify ratios
- [ ] Test on mobile device in bright sunlight simulation
- [ ] Verify all text remains readable

---

## 🎨 Priority 2: Visual Polish & Engagement

### 2.1 Enhance Button Hover and Active States
**Impact:** MEDIUM | **Effort:** LOW | **Category:** Interaction Design

- [x] Add subtle scale transform on hover (`transform: scale(1.05)`) (2026-12-23) ✅
- [ ] Implement ripple effect on click (Material Design inspired)
- [x] Add smooth transition timing (`transition: all 0.2s ease`) (2026-12-23) ✅
- [x] Ensure disabled state is clearly distinguishable but not invisible (already adequate) ✅
- [ ] Test keyboard focus states match hover states

**Files to modify:**
- `styles.css` - Update `.chevron-btn`, `.stats-toggle`, and other interactive elements ✅

**Testing checklist:**
- [ ] Hover over all buttons, verify smooth scaling
- [ ] Click buttons, verify ripple or press feedback
- [ ] Tab through buttons, verify focus visibility
- [ ] Check disabled state is perceivable

---

### 2.2 Add Card Flip Animation for Answer Reveal
**Impact:** MEDIUM | **Effort:** MEDIUM | **Category:** Delight/Micro-interaction

- [ ] Create 3D flip animation when revealing answer
- [ ] Use CSS `transform: rotateY()` with perspective
- [ ] Time animation appropriately (400-600ms)
- [ ] Ensure text remains readable during and after flip
- [ ] Add option to disable animation in settings

**Implementation approach:**
- Wrap card content in front/back containers
- Use `transform-style: preserve-3d` on parent
- Apply `backface-visibility: hidden` to both sides
- Trigger flip via JavaScript class toggle

**Testing checklist:**
- [ ] Flip animation looks smooth and professional
- [ ] Text doesn't appear mirrored during rotation
- [ ] Animation completes properly every time
- [ ] Works on mobile touch devices

---

### 2.3 Add Module Color Coding
**Impact:** MEDIUM | **Effort:** MEDIUM | **Category:** Visual Hierarchy

- [ ] Define color palette for different module categories
  - Example: Networking = blue, Web Security = purple, Cryptography = green
- [ ] Add colored accent bar or badge to each card based on module
- [ ] Update module label styling to use category colors
- [ ] Ensure colors maintain accessibility contrast ratios

**Color suggestions:**
```css
--module-networking: #4a9eff;
--module-web-security: #a855f7;
--module-cryptography: #39ff88; /* existing accent */
--module-system-hacking: #f59e0b;
--module-malware: #ef4444;
/* ... define for all 20 modules or group into categories */
```

**Files to modify:**
- `styles.css` - Add color variables and card accent styles
- `flashcards_app.js` - Apply module-specific classes during render

**Testing checklist:**
- [ ] Each module displays appropriate color
- [ ] Colors are distinct enough to differentiate at a glance
- [ ] Contrast ratios meet accessibility standards
- [ ] Colors work in both light and dark modes (if applicable)

---

### 2.4 Add Difficulty Indicators
**Impact:** LOW-MEDIUM | **Effort:** MEDIUM | **Category:** User Guidance

- [ ] Define difficulty levels (beginner, intermediate, advanced)
- [ ] Add visual indicator (dots, bars, or badges) to each card
- [ ] Use color coding: green/yellow/red or similar
- [ ] Consider adding difficulty filter option in stats panel

**Data structure needed:**
- Each flashcard needs a `difficulty` property added to data source
- May need to manually categorize existing 306 cards

**Testing checklist:**
- [ ] Difficulty indicators display correctly
- [ ] Colors are intuitive and accessible
- [ ] Filter functionality works (if implemented)

---

## 🔧 Priority 3: Code Quality & Maintenance

### 3.1 Fix Unused CSS Animation Class
**Impact:** LOW | **Effort:** VERY LOW | **Category:** Code Cleanup

- [x] Remove or utilize the unused `.card-enter` class in CSS (2026-12-23) ✅ Removed
- [x] Document why it exists if keeping it (N/A — removed)
- [x] Or integrate it into the new transition system from 1.2 (N/A — removed)

**Files to modify:**
- `styles.css` - Remove line defining `.fc-card.card-enter` ✅

---

### 3.2 Add Keyboard Shortcut Hints Overlay
**Impact:** LOW | **Effort:** MEDIUM | **Category:** discoverability

- [ ] Create overlay that appears when pressing '?' key
- [ ] List all available keyboard shortcuts
- [ ] Include: Arrow keys, Space, Escape, etc.
- [ ] Make dismissible with Escape or click outside
- [ ] Add help icon button as alternative trigger

**Files to modify:**
- New HTML element for overlay
- `styles.css` - Overlay styling
- `flashcards_app.js` - Keyboard listener and toggle logic

---

### 3.3 Implement Pull-to-Refresh on Mobile
**Impact:** LOW | **Effort:** HIGH | **Category:** Mobile UX

- [ ] Add touch event listeners for pull-down gesture
- [ ] Show loading indicator during refresh
- [ ] Reshuffle deck and reset view on release
- [ ] Add haptic feedback if supported (Vibration API)

**Note:** This is complex and may not be worth the effort for marginal gain. Consider skipping unless users request it.

---

## 📱 Priority 4: Mobile Experience Enhancements

### 4.1 Add Swipe Gesture Visualization
**Impact:** LOW | **Effort:** MEDIUM | **Category:** Mobile UX

- [ ] Show visual trail or finger indicator during swipe
- [ ] Fade out visualization after gesture completes
- [ ] Only activate on touch devices

---

### 4.2 Optimize Landscape Mode
**Impact:** LOW | **Effort:** MEDIUM | **Category:** Responsive Design

- [ ] Adjust card layout for landscape orientation
- [ ] Consider side-by-side question/answer layout
- [ ] Ensure navigation buttons remain accessible
- [ ] Test on various device orientations

---

### 4.3 Add Haptic Feedback (Optional)
**Impact:** VERY LOW | **Effort:** LOW | **Category:** Mobile Enhancement

- [ ] Use Vibration API for card swipe feedback
- [ ] Keep vibration duration short (< 50ms)
- [ ] Make it optional via settings toggle
- [ ] Test on iOS and Android (note: iOS support is limited)

---

## ♿ Priority 5: Accessibility Improvements

### 5.1 Add ARIA Labels to Navigation Buttons
**Impact:** HIGH | **Effort:** VERY LOW | **Category:** Accessibility

- [x] Add `aria-label="Previous card"` to left arrow button (already present in HTML)
- [x] Add `aria-label="Next card"` to right arrow button (already present in HTML)
- [x] Add `aria-label="Study Dashboard"` to stats button (already present in HTML)
- [ ] Verify with screen reader testing

**Files to modify:**
- HTML template files - Already done, no changes needed ✅

---

### 5.2 Implement Reduced Motion Support
**Impact:** MEDIUM | **Effort:** LOW | **Category:** Accessibility

- [x] Add `@media (prefers-reduced-motion: reduce)` queries (2026-12-23) ✅
- [x] Disable or simplify animations when preference is set (2026-12-23) ✅
- [x] Ensure functionality remains intact without animations (2026-12-23) ✅

**CSS pattern:**
```css
@media (prefers-reduced-motion: reduce) {
  .fc-card,
  .chevron-btn {
    animation: none !important;
    transition: none !important;
  }
}
```

---

### 5.3 Add Focus Visible Styles
**Impact:** MEDIUM | **Effort:** LOW | **Category:** Accessibility

- [x] Ensure all interactive elements have visible focus indicators (2026-12-23) ✅
- [x] Use `:focus-visible` pseudo-class for keyboard-only focus (2026-12-23) ✅
- [x] Make focus rings prominent enough (minimum 2px outline) (2026-12-23) ✅ 2px accent green
- [ ] Test with keyboard-only navigation

**Files to modify:**
- `styles.css` - Added :focus-visible rules for all interactive elements ✅

---

### 5.4 Verify Color Contrast Ratios
**Impact:** HIGH | **Effort:** LOW | **Category:** Accessibility

- [x] Audit all text/background color combinations (2026-12-23) ✅ Documented in CSS comment
- [x] Ensure normal text meets 4.5:1 ratio (WCAG AA) (2026-12-23) ✅ All pass
- [x] Ensure large text meets 3:1 ratio (2026-12-23) ✅ All pass
- [x] Document any exceptions and justify them (2026-12-23) ✅ No exceptions needed

**Tools:**
- Browser DevTools contrast checker
- WebAIM Contrast Checker online tool

**Results:** Added comprehensive audit comment to styles.css documenting all combinations. Key finding: --text2 was fixed from #646669 (~3:1) to #8a8c8f (~4.6:1) in task 1.3, now passing WCAG AA.

---

## 📊 Priority 6: Progress Visualization Enhancements

### 6.1 Add Circular Progress Indicator
**Impact:** LOW | **Effort:** MEDIUM | **Category:** Visual Enhancement

- [ ] Replace or supplement linear progress bar with circular design
- [ ] Show percentage complete visually
- [ ] Animate progress fill smoothly
- [ ] Position near stats button or in header

---

### 6.2 Add Module-Specific Progress Rings
**Impact:** LOW | **Effort:** HIGH | **Category:** Visual Enhancement

- [ ] Display small progress ring around each module link
- [ ] Show completion percentage per module
- [ ] Update rings as user reviews cards
- [ ] Consider this a "nice to have" - may be too complex

---

### 6.3 Enhance Streak Visualization
**Impact:** LOW | **Effort:** MEDIUM | **Category:** Gamification

- [ ] Make flame icon grow with consecutive reviews
- [ ] Add color intensity based on streak length
- [ ] Consider adding streak milestones (10, 25, 50, 100)
- [ ] Animate streak increases

---

## 🐛 Bug Fixes & Technical Debt

### 7.1 Fix Stats Button Positioning Issue
**Impact:** LOW | **Effort:** LOW | **Category:** Layout Bug

- [x] Investigate `position: absolute; top: -40px` on stats toggle (2026-12-23) ✅ Confirmed potential overlap risk
- [x] Verify it doesn't overlap or get clipped on small viewports (2026-12-23) ✅ Added safety measures
- [x] Adjust positioning if needed (2026-12-23) ✅ Fixed

**Fixes applied:**
- Added `z-index: 10` to ensure button is above other elements
- Added `max-width: calc(100% - 20px)` to prevent overflow on narrow viewports
- Added `white-space: nowrap` + `text-overflow: ellipsis` for desktop
- Mobile override updated: `position: static`, full width, allow text wrap

---

### 7.2 Review Disabled Button Visibility
**Impact:** LOW | **Effort:** VERY LOW | **Category:** UX Bug

- [x] Check if disabled buttons (--bg3 color) are too hard to see (2026-12-23) ✅ Confirmed #2c2c2c was too dim
- [x] Increase contrast slightly if needed (2026-12-23) ✅ Changed to #4a4a4a with opacity 0.5
- [x] Ensure users understand when navigation is unavailable (2026-12-23) ✅ Added pointer-events: none

**Fix applied:**
- Changed disabled color from `var(--bg3)` (#2c2c2c) to `#4a4a4a` (brighter, more visible)
- Added `opacity: 0.5` for clear disabled appearance
- Added `pointer-events: none` to prevent interaction and reinforce disabled state

---

## 📝 Documentation & Testing

### 8.1 Update README with New Features
**Impact:** LOW | **Effort:** LOW | **Category:** Documentation

- [ ] Document new keyboard shortcuts (if added)
- [ ] Update feature list with improvements
- [ ] Add screenshots or GIFs of new animations

---

### 8.2 Cross-Browser Testing
**Impact:** MEDIUM | **Effort:** MEDIUM | **Category:** Quality Assurance

- [ ] Test on Chrome/Chromium (latest)
- [ ] Test on Firefox (latest)
- [ ] Test on Safari (latest, especially iOS)
- [ ] Test on Edge (latest)
- [ ] Verify animations work consistently across browsers

---

### 8.3 Performance Audit
**Impact:** LOW | **Effort:** MEDIUM | **Category:** Optimization

- [ ] Run Lighthouse audit after changes
- [ ] Check for layout shifts or performance regressions
- [ ] Optimize any heavy animations if needed
- [ ] Verify bundle size hasn't increased significantly

---

## 🎬 Implementation Order Recommendation

**Sprint 1 (Week 1):** Priority 1 items
- 1.1 Card height consistency
- 1.2 Slide transitions  
- 1.3 Text contrast improvement

**Sprint 2 (Week 2):** Priority 2 items + quick wins
- 2.1 Button hover states
- 3.1 Remove unused CSS
- 5.1 ARIA labels
- 5.4 Color contrast verification

**Sprint 3 (Week 3):** Remaining high-value items
- 2.2 Card flip animation
- 5.2 Reduced motion support
- 5.3 Focus visible styles
- 8.2 Cross-browser testing

**Sprint 4+ (As time permits):** Lower priority enhancements
- Remaining Priority 2-6 items based on user feedback and available time

---

## 📌 Notes & Decisions Log

**Decisions made:**
- Using slide transitions instead of fade for better spatial awareness
- Fixed height approach chosen over dynamic sizing for consistency
- Color coding will use existing green accent as base, expand from there

**Open questions:**
- Should difficulty indicators be user-editable or static?
- Do we want sound effects option (likely no - can be distracting)?
- What's the optimal fixed card height after testing?

**Known constraints:**
- Must maintain backward compatibility with existing localStorage data
- Cannot break existing keyboard navigation
- Must keep site fully functional without JavaScript (progressive enhancement)

---

## ✅ Completion Tracking

**Total Items:** ~45 individual tasks  
**Completed:** 20 / 45 (tasks 1.1 partial, 1.3 partial, 2.1 partial, 3.1 done, 5.1 done, 5.2 done, 5.3 partial, 5.4 done, 7.1 done, 7.2 done)  
**Last Session Date:** 2026-12-23 (features shipped: accessibility audit + UX fixes)

**Session Log:**
- 2026-12-23: Initial analysis and TODO creation by Cline AI assistant
- 2026-12-23: **INCIDENT + ROLLBACK.** Attempted tasks 1.1/1.3/5.1. Corrupted
  `index.html` (commit `aa4e0dd`, replaced HTML with JS source) and rewrote
  `styles.css` from truncated context (commit `ad33fec`, dropped 71 selectors /
  ~5.1KB). Both rolled back byte-for-byte to commit `74d4791` via commits
  `f7d8e3d` + `6021fb0`. Verified: index.html blob `86e0cb3` (27,325 B),
  styles.css blob `66ea435` (19,865 B). No feature work survives from that session.
  Added the "CRITICAL" safety section above so this does not recur.
- 2026-12-23: **FEATURES SHIPPED.** Surgical CSS edits via find-and-replace script.
  Commit `6fe8eb0` (blob `8281e84`, 20,307 bytes). Changes:
  - Task 1.3: --text2 contrast #646669 → #8a8c8f (WCAG AA pass)
  - Task 1.1: Fixed card height 360px desktop / 300px mobile, title 3-line clamp,
    info area max-height 200px with scrollbar styling
  - Task 5.1: Confirmed ARIA labels already present in HTML (no change needed)
- 2026-12-23: **FEATURES SHIPPED.** Surgical CSS edits via find-and-replace script.
  Commit `1824580` (blob `c72d625`, 20,614 bytes). Changes:
  - Task 2.1: Enhanced button hover states with scale transforms and glow shadows
    - Chevron buttons: scale(1.05) + green shadow on hover
    - Stats toggle: scale(1.03) + shadow on hover  
    - Select modules button: scale(1.03) + shadow on hover
    - All transitions smoothed to .2s ease for consistent feel
- 2026-12-23: **FEATURES SHIPPED.** Surgical CSS edits via find-and-replace script.
  Commit `93650cf` (blob `7a77e11`, 22,185 bytes). Changes:
  - Task 3.1: Removed unused .fc-card.card-enter CSS class (dead code cleanup)
  - Task 5.2: Added @media (prefers-reduced-motion: reduce) support
    - Disables all animations/transitions for users who prefer reduced motion
    - Covers card, buttons, logo tagline blink animation
  - Task 5.3: Added :focus-visible styles for keyboard navigation
    - 2px accent-green outline with offset on all interactive elements
    - Covers chevron btns, stats toggle, select modules, hamburger,
      menu close, stats close, reset buttons, fc-card, and links
- 2026-12-23: **FEATURES SHIPPED.** Surgical CSS edits via find-and-replace script.
  Commit `1d2d859` (blob `13f9c5e`, 23,153 bytes). Changes:
  - Task 5.4: Added color contrast audit documentation comment to styles.css
    - Documents WCAG AA compliance for all text/background combinations
    - Confirms --text2 fix meets 4.6:1 ratio (passes WCAG AA)
  - Task 7.1: Fixed stats toggle button positioning safety
    - Added z-index: 10, max-width calc(100% - 20px), white-space nowrap
    - Mobile override: position static, full width, allow text wrap
  - Task 7.2: Improved disabled button visibility
    - Changed color from #2c2c2c to #4a4a4a with opacity 0.5
    - Added pointer-events: none to prevent interaction

---

## 🔗 Related Files in Repository

Key files you'll likely modify:
- `styles.css` - Main stylesheet
- `flashcards_app.js` - Flashcard logic and rendering
- `index.html` or template files - HTML structure
- Module data files (if separate) - For difficulty ratings

Check the repository structure to confirm exact file paths before starting work.

---

**Remember:** Always check task status before implementing. Mark tasks complete immediately after finishing to avoid duplicate work across sessions!