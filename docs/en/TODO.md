**English** | [日本語版](../ja/TODO.md)

# Development Status and Task Management (TODO.md)

This document manages the current implementation status (Done), near-term tasks (Todo), and future feature expansion proposals (Backlog) for SnippetFlow (Template Clipboard Manager).

---

## 1. Implemented Features (Done)

### 1.1. Common Foundation and UI Design
- **Tauri-Dedicated Architecture Optimization**: Removed the unused pure Rust/egui version and optimized the project structure exclusively for Tauri (React/TS + Rust).
- **Responsive Dark Mode**: Dynamic switching between dark and light themes utilizing Tailwind v4.
- **Fixed Header/Footer Layout**: User-friendly screen layout where navigation, search controls, and the action bar remain fixed while the list scrolls.
- **Single Instance Prevention (Duplicate Prevention)**: Adopts `tauri-plugin-single-instance` to focus the existing window when duplicate execution is attempted.
- **Japanese Character Corruption Prevention**: Dynamically loads and registers standard Windows system fonts (such as Meiryo) at startup to prevent "tofu" characters.

### 1.2. List Screen (List / Home)
- **Snippet Card Display**: Lists template texts in a compact card format.
- **Favorites (Pinning)**: Pins snippets to the top of the list with a "📌" mark and highlights them with an Indigo theme.
- **Toggle past/deleted data**: Toggles the display of logical deleted items from the trash bin in a light-red style with a strikethrough.
- **Multi-criteria Sorting**: Sorts by "Updated (Newest/Oldest First)", "Created (Newest First)", "Title", and "Copy Count (Most Used)". Sorting preference is persisted.
- **Dual Filter Search**: Combines free-text search (partial matches in title, content, or description) with tag filtering.
- **Keyword Highlighting**: Color-highlights texts matching the search query with a yellow background.
- **Tag Cloud**: Automatically extracts unique tags from the database and lists them as toggle buttons for single-click filtering.
- **Quick Copy**: Copies content to the clipboard instantly via the "📋 Copy" button on the card (with a 3-second completion toast notification).

### 1.3. Change Screen (Form)
- **Create/Edit Handling**: Automatically sets creation and modification timestamps. Explicitly displays IDs and metadata during editing.
- **Logical Deletion, Restoration, and Physical Deletion**: Supports multi-stage deletion: logical deletion (move to trash), restoration from archive, and permanent physical deletion from the database.
- **Intelligent Tag Suggestion**: Analyzes words in the "Title (double weight)", "Content", and "Description" fields against existing tags to recommend up to 5 tags in real-time.

### 1.4. Diff Comparison Screen (Compare)
- **2-Column Split Display**: Compares the title, description, and content preview of two selected snippets side-by-side in parallel.
- **Line/Character Diff Display using LCS**: Highlights line-level additions (green background) and deletions (red background) based on the Longest Common Subsequence algorithm.
- **Dynamic Replacement and Side Swapping**: Replaces compared targets on the fly using comboboxes at the top or swaps their positions using the "⇄" button without page transitions.

### 1.5. Merge Screen (Merge)
- **Add and Exclude Snippets**: Selectively adds or excludes snippets for merging using checkboxes on the fly.
- **Order Adjustment (↑ / ↓)**: Changes the merging order of selected items up or down with simple button clicks.
- **6 Separator Types**: Choose from: 1 newline, 2 newlines, divider (`---`), divider (`===`), Japanese comma (、), or no separator.
- **Live Preview and Bulk Copy**: Previews the merged output in real-time and copies it to the clipboard at once.

### 1.6. Performance Meter Screen (Performance)
- **Database Diagnostics**: Displays record counts, estimated JSON file size, and the latest search query execution time computed natively in Rust.
- **Usage Statistics (Analytics)**:
  - Visualizes total copy counts and cumulative typing time saved (1 character = 0.3s).
  - Displays top 3 most copied snippets aggregated natively in Rust.
- **Rust Backend Benchmark Testing**: Accurately measures average search query execution time across 100 iterations directly in the Rust backend.
- **Native Dummy Data Load Testing**: Generates and cleans up 1,000, 2,000, and 5,000 dummy records natively in Rust at ultra-high speed, avoiding UI main-thread blocking.
- **Backup & Restore via OS-Native Dialogs**: Securely exports and imports local JSON data files using the `rfd` crate.

### 1.7. Security, Quality Improvements, and Bulk Operations
- **Encrypted Snippet Storage**: Introduced `common_lib::crypto` module supporting secure encryption and decryption of `snippets.json` using an `ENC1:` magic header format, maintaining seamless backward compatibility with plain JSON.
- **Enhanced Error Handling & Atomic Storage**: Implemented safety safeguards that automatically back up corrupted `snippets.json` files to `.bak` before recovering, along with atomic file replacement via temporary `.tmp` files.
- **Expanded Unit Tests for Common Logic**: Added extensive boundary and edge case unit tests for `common_lib` including LCS diff calculation (`compute_diff`), tag suggestion (`suggest_tags`), crypto (`crypto`), and byte formatting (`format_bytes`).
- **Bulk Delete Operations**: Added multi-selection support in the list view allowing bulk soft deletion (moving to trash), bulk restoration, and bulk permanent deletion via a floating action toolbar.

### 1.8. Development Environment and Agent Rules
- **Optimization of Verification Process (Skipping checks on Markdown updates)**: Introduced rules in `.agents/AGENTS.md` to skip automated tests and static analysis (`cargo test`, `cargo clippy`, `cargo fmt`) when only Markdown files are updated, reducing redundant verification tasks.

### 1.9. Comprehensive Help Guide & Practical Use Cases
- **Tabbed Sub-Navigation Help Modal**: Overhauled the help modal into a 3-tab architecture ("💡 Use Cases & Basics", "🛠️ Feature Deep Dives", and "⌨️ Operations & System").
- **Concrete Practical Use Cases**: Documented clear real-world scenarios for AI prompts, business email templates, shell scripts/CLI commands, and scratchpad notes.
- **Deep Feature Guides**: Provided detailed guidance for Diff Comparison (LCS visualizer, swap, copy), Multiple Merging (separators, ordering, live preview), and Performance Diagnostics (typing time saved, benchmarks, bulk load tests).

### 1.10. Licensing, Architecture, and Agent Environments
- **License Migration to GPLv3 (v1.17.0)**:
  Migrated the project open-source license from MIT License to GNU General Public License v3.0 or later (GPL-3.0-or-later), updating all repository documentation and status badges.
- **Component Decomposition Refactoring (v1.16.0)**:
  Decomposed the monolithic `SnippetList.tsx` into 4 dedicated sub-components (`SnippetSearchBar`, `SnippetCard`, `SnippetMultiSelectBar`, `SnippetTooltip`) to improve readability and maintainability.
- **Standard Fast CLI Tools & Vault Memo Skill (v1.16.1)**:
  Established standard usage principles for `ripgrep`, `fd`, `jq`, and `bat`, and introduced Obsidian Vault scratchpad memo automation (`.agents/skills/vault-memo`).

---

## 2. Current Tasks (Todo / In Progress)

### 2.1. Unified Data Storage & Settings Reliability
- [x] **Full Transition of Tauri Storage to Backend**:
  Upgraded the application to load data from `%APPDATA%\com.snippetflow.app\snippets.json` (resolved via `app_data_dir()`) through the Rust backend at Tauri startup, and write data updates directly from Rust. The storage path is now fixed and stable across version upgrades and reinstalls, preventing data loss.
- [ ] **Full Unification of App Settings**:
  Centralize settings like theme choices and selected sorting orders into a desktop configuration file (`settings.json`) independent of browser environments.
- [ ] **Implement Auto-Update Feature (Using `common_lib`'s Auto-Update Feature)**:
  Integrate the auto-update feature implemented in `common_lib` into the Rust backend to support update checking, downloading, and self-updating.

### 2.2. Quality, Robustness, and Documentation Consistency (Review Issues)
- [x] **Implement Keyboard Shortcuts (Restoring Documentation Consistency)**:
  Fully implemented global shortcut event listeners in the frontend (`src/App.tsx`) for `Ctrl + N` (New snippet), `Ctrl + F` (Focus search input), and `Esc` (Close dialog/modal or return to list) as documented in the user guide and specifications.
- [x] **Footer Branding & Dynamic Storage Connection Status**:
  Updated the footer copyright text to "SnippetFlow" and dynamically switch the connection indicator between `Native Encrypted Storage (%APPDATA%)` (desktop Tauri environment) and `Browser LocalStorage` (web runtime).
- [x] **Atomic File Write Transaction & Failsafe Enhancement (`src-tauri/src/storage.rs`)**:
  Enhanced `atomic_write` with temporary backup creation, rollback protection on rename errors, and unit test (`test_atomic_write_flow`) to ensure data safety.
- [x] **Clean Up Obsolete npm Dependencies & Scripts (`package.json`)**:
  Uninstalled legacy dependencies (`@google/genai`, `dotenv`, `express`, `@types/express`) from prototype stages and cleaned up the `clean` script in `package.json`.
- [ ] **Introduce Frontend Unit Testing Environment (Vitest / Testing Library)**:
  Supplement backend `cargo test` with frontend React/TypeScript unit tests using Vitest and React Testing Library to strengthen CI/CD validation.

### 2.3. Near-Term Planned Features and Improvements (Short-Term Improvements)
- [x] **Multiple Tag Selection and Reset Button**:
  Enhance tag cloud filtering in the list view to support selecting multiple tags simultaneously, and add a "Reset Selection" button to clear all active tag filters in one click.
- [x] **Fix/Improve Fixed Tag Suggestions in Create/Edit Form**:
  Investigate and fix the issue where tag candidates appearing during snippet creation and editing remain fixed, ensuring dynamic suggestions based on current input and existing tags.
- [x] **Titlebar Help Button**:
  Add a Help button to the titlebar styled after the "QuMaEditor" project design, displaying keyboard shortcuts, log viewer access, and application version info upon clicking.
- [x] **Theme Selection List (Light / Dark / System OS)**:
  Align the theme settings with "QuMaEditor" by allowing users to select "Light Mode", "Dark Mode", or "System OS Default" from a list selection interface.
- [x] **Add Window Minimize Button**:
  Place a minimize window button in the titlebar layout.
- [x] **Update Titlebar Text to App Name**:
  Change the titlebar display text from "Template Clipboard Manager" to the official app name "SnippetFlow".
- [x] **Improve Tag Cloud Visibility in Dark Mode**:
  Adjust existing tag colors in the list view tag cloud to be slightly brighter, improving legibility and visibility in dark mode.
- [x] **Text Label Revision for Deleted Snippets Toggle**:
  Change the toggle checkbox text from "Show deleted snippets (past logs)" to "Show deleted snippets".
- [x] **Unsaved Changes Warning Dialog**:
  Display a confirmation warning (e.g., "Changes will not be saved. Are you sure?") when navigating back to the list view after modifying content in the create/edit form without saving (excluding explicit clicks on the "Cancel" button).
- [x] **Hover Popup (Tooltip) for Snippet Description in List View**:
  Display a popup preview (tooltip/hover window) showing the snippet's description and auxiliary notes when hovering the mouse cursor over a card item in the list view.
- [x] **Switch Multiple Tag Selection Filter to AND Logic**:
  When multiple tags are selected in the list view, change the filtering logic from the current OR condition to an AND condition (e.g., if tags "AI" and "Routine Work" are both selected, display only snippets that possess both tags).
- [x] **Remove egui Build and Source Code / Transition to Tauri-Only**:
  Remove unused pure Rust/egui (`src-egui`) source code and related build configurations, streamlining the codebase exclusively for Tauri.
- [x] **Review and Optimize Project Directory Structure**:
  Refactor the hybrid directory structure (e.g., `src-tauri` / `src-react`), build scripts, and documentation to an optimized structure (`src` + `src-tauri`) dedicated to a single Tauri application.

---

## 3. Future Feature Expansion Proposals (Backlog)

- [ ] **Secure Synchronization between Multiple PCs**:
  A feature to securely auto-sync snippet data across multiple PCs using GitHub Gists, custom object storage, or local network shared folders.
- [ ] **Global Hotkeys (Shortcut Invocation)**:
  Transform the application into a resident utility that pops up the window to the foreground instantly via a specific shortcut key (e.g., `Ctrl + Shift + S`) even when minimized or inactive.
- [ ] **Categorization (Folder Hierarchies)**:
  In addition to tag clouds, introduce a folder tree sidebar (e.g., Business, Personal, Development) to organize snippets in category hierarchies.
- [ ] **Automated Pasting (Auto-fill)**:
  A feature that automatically hides the application window upon clicking the "Copy" button, and pastes the text directly into the previously focused active window (by sending a Ctrl+V key event).

---

## 4. Ver.2.0 Lightweight Optimization & Code Audit Backlog

Cleanup and optimization tasks identified during the full source code audit on 2026-11-16 to eliminate JS/Rust double execution, redundant IPC round-trips, excessive re-renders, unused dependencies, and dead code.

### ⚡ Performance, Re-render & IPC Optimization
- [x] **Eliminate JS / Rust Double Execution (`SnippetList.tsx`, `StatsPanel.tsx`, `SnippetForm.tsx`)**:
  Stop running `fallbackSearch`, `fallbackStats`, and `scoredTags`/`fallbackSuggestedTags` in JS only to overwrite them immediately with Rust `invoke` results under Tauri; also wrap `scoredTags` in `useMemo` and unify `suggest_tags_cmd` with `common_lib::text::suggest_tags`.
- [x] **Reduce IPC Payload & Frequency (`lib.rs`, `operations.rs`, `useSnippets.ts`)**:
  Avoid sending the entire `snippets` array across IPC on every search, tag suggestion, merge, and stats call; add debouncing to search input, form tag suggestion, and `save_snippets` (including `copyCount` updates), and centralize repeated dynamic `import('@tauri-apps/api/core')` calls.
- [x] **Prevent Full List Re-renders on Hover (`SnippetList.tsx`, `SnippetCard.tsx`)**:
  Decouple `setHoveredTooltip` mouse-move updates from `SnippetList` so all `SnippetCard` items (up to 5,000+ in load tests) do not re-render on cursor movement; add `React.memo`/virtualization, fix `highlightText` per-render `new RegExp` & stateful `/gi` `RegExp.test()`, deduplicate `filteredSnippets.filter(...)`, avoid per-render `Math.max(...snippets.map(...))`, and clear `setTimeout` timers properly.

### 🧹 Blur/CSS, Dependency & Dead Code Cleanup
- [x] **Clean Up Blur, Animations, External Font Imports & Undefined CSS (`index.css`, `index.html`, `SnippetTooltip.tsx`, etc.)**:
  Remove `backdrop-blur-md` on cursor-tracking tooltips, continuous `animate-pulse`/`animate-bounce`, undefined animation/color classes (`animate-slide-in`, `emerald-555`, etc.), external Google Fonts `@import` in `index.css`, and leftover `My Google AI Studio App` title in `index.html`.
- [x] **Trim Unused Packages & Cargo Features (`package.json`, `Cargo.toml`)**:
  Remove unused `motion`, duplicate `vite` / build tools in `dependencies`, and unused `autoprefixer` / `tsx`. Disable the unused `common_lib/windows_desktop` feature in `Cargo.toml` and scope `tauri`'s `devtools` feature out of release builds.
- [x] **Consolidate Duplicated Models & Dead Code (`models.rs`, `storage.rs`, `utils.ts`, `types.ts`)**:
  Deduplicate identical `DbSnippet`/`TauriSnippet` structs, dual sample/mock/diff implementations, unused `is_storage_encrypted` IPC command, and unused `PerformanceStats` type; also align startup window visibility (`visible: false` until initialized).
