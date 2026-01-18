# Offline AI Chat Assistant - Design Guidelines

## Brand Identity

**Purpose**: A personal AI assistant that works offline-first, giving users complete control over their conversations and data. Primary use case: users who want privacy, offline access, and the ability to switch between local (Apple Foundation Models) and cloud models (OpenRouter).

**Aesthetic Direction**: **Refined Intelligence** - Clean, technical precision with warmth. Think high-end audio equipment: functional, premium materials, subtle depth. Dark-first design that feels like a private workstation, not a chatbot toy.

**Memorable Element**: Glowing status indicator showing whether you're using local (green pulse) or cloud (blue pulse) models. Conversation threads feel like a personal archive with subtle depth and texture.

## Navigation Architecture

**Root Navigation**: Tab Bar (3 tabs)
- **Chats** (Home) - Conversation history and active chat
- **New Chat** (Center, primary action) - Start fresh conversation
- **Settings** - Model selection, API keys, data import

## Screen-by-Screen Specifications

### 1. Chats Screen (Home Tab)
**Purpose**: View and access conversation history

**Layout**:
- Transparent header with "Chats" title, right button: filter/search icon
- Main content: FlatList of conversation cards
- Safe area insets: top = headerHeight + 20, bottom = tabBarHeight + 20

**Components**:
- Conversation cards with:
  - Title (first message or auto-generated)
  - Preview of last message (2 lines max)
  - Timestamp (relative: "2h ago", "Yesterday")
  - Model badge (small chip: "Local" or model name)
  - Swipe actions: Delete, Pin
- Empty state: Custom illustration showing peaceful assistant waiting

**Visual**:
- Cards have subtle background elevation (not shadow)
- Pinned conversations have accent color left border
- List has comfortable vertical spacing (16px between cards)

### 2. Chat Detail Screen (Modal from Chats)
**Purpose**: View and continue a specific conversation

**Layout**:
- Custom header with conversation title (editable on tap), left: back, right: menu (delete, export, rename)
- Inverted FlatList showing message bubbles
- Fixed input bar at bottom with text input, send button, attachment button
- Safe area insets: bottom = insets.bottom + 16

**Components**:
- Message bubbles:
  - User messages: right-aligned, primary color background
  - AI messages: left-aligned, surface color with subtle border
  - Markdown rendering support
  - Code blocks with syntax highlighting
- Status indicator in header showing active model (animated pulse)
- Input bar with:
  - Multi-line text input with auto-expand (max 5 lines)
  - Send icon button (only enabled when text exists)
  - Attachment button for uploading context files

### 3. New Chat Screen (Center Tab)
**Purpose**: Start a new conversation with model selection

**Layout**:
- Transparent header with "New Chat" title
- Scrollable content area
- Safe area insets: top = headerHeight + 20, bottom = tabBarHeight + 20

**Components**:
- Model selector (prominent card at top):
  - Toggle between "Local (Offline)" and "Cloud (OpenRouter)"
  - If Cloud: dropdown of available OpenRouter models
  - Status badge showing connection state
- Quick prompts (horizontal scroll of suggestion chips)
- Large text input area with placeholder "Ask me anything..."
- Floating send button (bottom-right with drop shadow)

### 4. Settings Screen (Settings Tab)
**Purpose**: Configure models, API keys, import data

**Layout**:
- Default navigation header with "Settings" title
- ScrollView with form sections
- Safe area insets: top = 20, bottom = tabBarHeight + 20

**Sections**:
1. **Models**
   - Local model info (Apple Foundation Models status)
   - OpenRouter API key input (secure, with visibility toggle)
   - Test connection button
2. **Data Management**
   - Import ChatGPT data (file picker button)
   - Export conversations (downloads JSON)
   - Clear all data (destructive, confirmation alert)
3. **Preferences**
   - Dark/Light theme toggle
   - Default model selection
   - Message font size slider
4. **About**
   - Version number
   - Privacy policy (local-first explanation)

## Color Palette

**Dark Theme (Primary)**:
- Background: `#0A0E14` (deep blue-black)
- Surface: `#1A1F2E` (elevated panels)
- Primary: `#00D9FF` (electric cyan)
- Local Model Indicator: `#00FF88` (matrix green)
- Cloud Model Indicator: `#00D9FF` (electric cyan)
- Text Primary: `#FFFFFF`
- Text Secondary: `#8892A6`
- Border: `#2A303C`
- Destructive: `#FF5C5C`

**Light Theme**:
- Background: `#FFFFFF`
- Surface: `#F5F7FA`
- Primary: `#0099CC`
- Text Primary: `#1A1F2E`
- Text Secondary: `#6B7280`

## Typography

**Font**: SF Pro (system) with specific weights
- Large Title: 34pt, Bold (screen headers)
- Title: 20pt, Semibold (conversation titles)
- Body: 17pt, Regular (messages, inputs)
- Caption: 13pt, Regular (timestamps, metadata)
- Code: SF Mono, 15pt (code blocks)

## Visual Design

- Use Feather icons throughout
- Touchables: 0.6 opacity press feedback
- Floating send button shadow: shadowOffset {0, 2}, shadowOpacity 0.10, shadowRadius 2
- Message bubbles: 12px border radius
- Cards: 8px border radius
- No emoji usage - icons only

## Assets to Generate

1. **icon.png** - App icon with chat bubble and subtle circuit pattern
2. **splash-icon.png** - Same as icon
3. **empty-chats.png** - Minimal illustration of peaceful assistant waiting (WHERE USED: Chats screen empty state)
4. **onboarding-hero.png** - Illustration showing offline/online model concept (WHERE USED: First launch welcome screen)
5. **import-success.png** - Checkmark with data streams (WHERE USED: After successful ChatGPT import)