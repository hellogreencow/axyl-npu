# Axyl - AI Chat Assistant

## Overview
Axyl is a minimalist AI chat assistant built with React Native (Expo) and Express.js. It features a single-screen interface with a slide-in drawer for chat history and settings, supporting both cloud AI models (via OpenRouter) and local on-device AI models (via llama.rn). It emphasizes an offline-first approach and privacy. The application uses a monorepo structure for client, server, and shared Drizzle ORM schemas. Key capabilities include AI tool calling (image generation, web search), intelligent context management, and an evolving agentic memory system inspired by A-Mem. The business vision is to provide a versatile and intuitive AI interaction platform, offering various subscription tiers and credit packs for monetization, with a 30% profit margin on AI usage.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React Native 0.81.5 with Expo SDK 54 (React 19.1.0)
- **Navigation**: React Navigation v7 with native stack navigators.
- **State Management**: TanStack React Query for server state.
- **Styling**: Custom theme system with dark/light mode support.
- **Animations**: React Native Reanimated for smooth UI transitions.
- **UI/UX Decisions**:
    - **Single Screen Design**: All chat on MainChatScreen.
    - **Slide-in Drawer**: For chat history and settings.
    - **Clean Text Design**: Messages displayed as clean text, no boxes/bubbles.
    - **Model Picker**: Searchable modal for 342+ OpenRouter models with section headers (top picks, all models) and model count display.
    - **Context Meter**: Visual indicator for token usage (Green, Amber, Red).
    - **Authentication UI**: Text-based, minimal styling onboarding, login, and registration screens. Supports username/password, Apple Sign In (iOS), and MetaMask wallet login.
    - **Image Generation UI**: Supports various aspect ratios and saving.
    - **Video Generation**: In-chat only (via AI tool calling), renders inline video player using expo-video. No separate screen.
    - **MessageBubble Rendering**: Parses markdown images `![alt](url)`, video links `[Video](url)`, and code blocks with syntax display.
    - **Memory Management UI**: Displays strength indicators, source badges, and tags.

### Backend Architecture
- **Framework**: Express.js v5 with TypeScript.
- **Database ORM**: Drizzle ORM with PostgreSQL.
- **AI Integration**: OpenRouter via OpenAI SDK.
- **API Pattern**: RESTful endpoints under `/api/` prefix.

### Key Design Patterns
- **Monorepo Structure**: Client, server, and shared code.
- **Shared Schema**: Database schemas in `shared/schema.ts` for type safety.
- **Component Architecture**: Themed components (ThemedText, ThemedView).
- **Error Handling**: ErrorBoundary component.
- **AI Tool Calling**: AI automatically decides when to use `generate_image` or `web_search` based on context, without hardcoded pattern matching.
- **Model Reliability System**: All 342+ OpenRouter models work reliably through intelligent error handling:
    - **Tool parameter detection**: Models that don't support tools automatically retry without the tools parameter.
    - **Reasoning model extraction**: Responses from reasoning models (o1, o3-mini, QwQ) are extracted from reasoning fields with raw fetch fallback.
    - **Transparent fallback**: When a model can't respond, the system falls back to gemini-2.5-flash and reports the actual model used via `modelUsed` field.
    - **Data policy bypass**: Free-tier models use `route:"fallback"` to bypass OpenRouter data policy restrictions.
- **Context Management**:
    - **Context Meter**: Appears at 50% capacity, color-coded.
    - **Context Summarization**: AI-driven summarization of older messages when context exceeds 75%, preserving recent messages.
- **Agentic Memory System (A-Mem Inspired)**:
    - Automatically extracts and evolves memories (facts, preferences, goals, etc.) from conversations.
    - Memories are categorized (personality, preference, fact, etc.) and ranked by strength and recency.
    - Supports memory consolidation and local model integration.
- **Local AI Models**: Supports downloading and running local GGUF models (e.g., Qwen, Llama, Gemma, Phi-3) for offline capability, requiring a development build with native modules.

### Database Schema
- `conversations`: Stores chat sessions.
- `messages`: Stores individual chat messages.
- `memories`: Stores AI's learned memories (content, category, strength, source, tags, relatedIds).
- `users`: Stores user authentication details (username/password, Apple ID, wallet address).
- `crypto_payments`: Tracks ETH payments for credit purchases.

### Security
- Password hashing with bcrypt (12 rounds) and legacy SHA-256 backward compatibility.
- Password reset tokens with 1-hour expiry.
- MetaMask wallet-based authentication (address-based, no signature verification needed).

## Knowledge Graph

Personalized knowledge graphs are generated per-user from their memories, visualizing how their unique qualities, preferences, and traits connect together.

### How it Works
- **Automatic Generation**: Graph is built from the user's memory data (categories, tags, relatedIds)
- **Node Types**: Central "You" node, category clusters, individual memory nodes, and tag/theme nodes
- **Edge Types**: belongs_to (user-to-category), contains (category-to-memory), tagged_with (memory-to-tag), related (memory-to-memory)
- **Interactive Visualization**: SVG-based force-directed graph with tap-to-inspect nodes, filter chips, and legend

### API Endpoint
- `GET /api/memories/knowledge-graph?userId=X` - Returns `{ nodes, edges, stats }`

### Key Files
- `client/screens/KnowledgeGraphScreen.tsx` - Interactive graph visualization
- `server/routes.ts` - Knowledge graph generation endpoint

## External Dependencies

### AI Services
- **OpenRouter**: For cloud AI model access (via Replit AI Integrations).
- **llama.rn**: For local on-device AI model inference.

### Database
- **PostgreSQL**: Primary data store.

### Payment Processing & Pricing Strategy
- **Stripe Payment Sheet (In-App)**: Native in-app payment via `@stripe/stripe-react-native` for TestFlight/production builds. Uses PaymentIntent flow with ephemeral keys. Server endpoints: `POST /api/stripe/create-payment-sheet`, `POST /api/stripe/confirm-payment-sheet`, `GET /api/stripe/publishable-key`.
- **Stripe Browser Checkout**: Fallback browser-based Stripe Checkout Sessions for web and Expo Go. Server endpoint: `POST /api/stripe/create-checkout-session`.
- **Platform-Specific Stripe Files**: `client/lib/stripe.native.ts` (real @stripe/stripe-react-native exports) and `client/lib/stripe.web.ts` (no-op stubs) to avoid native module errors on web.
- **MetaMask/Crypto**: ETH payments for credit packs via on-chain verification (ethers.js). Deep links to MetaMask app for sending ETH.
- **

Think first principles. Testing at every phase, every line of code. King of systemic-level one-shot accuracy.App Store (iOS)**: Prices are ~43% higher than direct prices to cover Apple's 30% commission while maintaining our 30% profit margin. Formula: `appStorePrice = directPrice / 0.70`. All pricing tiers and credit packs have both `price` (direct) and `appStorePrice` (iOS) fields in `server/pricing.ts`.
- **Margin guarantee**: Every payment channel ensures minimum 30% profit margin on AI costs. Crypto has 0% fees (highest margin), Stripe ~3%, App Store 30% (absorbed by higher iOS prices).

### Web Tools
- **DuckDuckGo Search**: For agentic web search (no API key needed).
- **Cheerio**: For HTML parsing and content extraction during web scraping.

### Other Integrations
- **Resend**: For sending password reset emails.