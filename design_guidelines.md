# Axyl - Design Guidelines

## Brand Identity

**Purpose**: A high-quality AI chat assistant with a warm, premium aesthetic. Supports both cloud models (OpenRouter) and local on-device AI for privacy.

**Aesthetic Direction**: **Warm and sophisticated** - Clean, professional, polished. Warm brown accent with neutral colors, subtle rounded corners, generous spacing. Focus on content and readability.

## Color Palette

### Light Theme
- Background Root: `#FFFFFF`
- Background Default: `#F7F7F8`
- Background Secondary: `#ECECEC`
- Text Primary: `#0D0D0D`
- Text Secondary: `#666666`
- Text Tertiary: `#999999`
- Primary Accent: `#8B6914` (Warm brown/gold)
- Border: `#E5E5E5`

### Dark Theme
- Background Root: `#000000`
- Background Default: `#000000`
- Background Secondary: `#121212`
- Text Primary: `#ECECEC`
- Text Secondary: `#8E8E8E`
- Primary Accent: `#C4A052` (Golden brown)
- Border: `#1A1A1A`

## Typography

- System font (SF Pro on iOS, Roboto on Android)
- Headings: 600 weight (semibold)
- Body: 400 weight (regular), 16px, 24px line height
- Small: 14px, 20px line height

## Border Radius

- XS: 6px (small elements)
- SM: 8px (cards, inputs)
- MD: 12px (larger cards)
- LG: 16px (modals, avatars)
- XL: 20px (input containers)
- Full: 9999px (buttons, pills)

## Key Components

### Messages (ChatGPT-style)
- Full-width layout, not floating bubbles
- Avatar icon on left (32x32px, rounded)
- User: Green avatar with user icon
- AI: Gray avatar with cpu icon
- Role label above message ("You" or "Jarvis")
- Copy button for AI responses

### Chat Input
- Rounded container (20px radius)
- 1px border
- Circular send button with arrow-up icon
- Green when active, gray when disabled

### Conversation Cards
- Simple card with message icon
- Title and relative timestamp
- Subtle hover/press state
- Delete button on right

### New Chat Screen
- Centered logo with "How can I help you today?"
- 2x2 grid of suggestion cards
- Model selector
- Large input area

## Spacing

- XS: 4px
- SM: 8px
- MD: 12px
- LG: 16px
- XL: 20px
- 2XL: 24px
- 3XL: 32px

## Animations

- Use react-native-reanimated for smooth animations
- Press feedback: 0.92 scale with spring animation
- Transitions: 100-200ms duration
