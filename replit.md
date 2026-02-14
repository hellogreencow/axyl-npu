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
    - **MessageBubble Rendering**: Parses markdown images `![alt](url)`, video links `[Video](url)`, price charts `[PriceChart](chart:base64)`, and code blocks with syntax display.
    - **File Upload**: Action sheet (Photos/Files) via expo-image-picker and expo-document-picker. Image attachments show preview in input area and are sent to vision-capable models via OpenRouter's image_url format.
    - **Price Charts**: Inline SVG line charts for stocks/crypto rendered via react-native-svg. Data from CoinGecko (crypto) and Yahoo Finance (stocks).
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
- **AI Tool Calling**: AI automatically decides when to use `generate_image`, `web_search`, `generate_video`, or `get_price_chart` based on context, without hardcoded pattern matching.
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
- **Local Model Guards**: Both LocalModelsScreen and MainChatScreen check llama.rn availability before attempting to load models. Shows informative warnings and offers cloud model fallback when native module is unavailable.
- **ChatGPT Import**: `POST /api/import-chatgpt` with robust error handling: 50MB file size warning, 5-minute timeout, per-conversation error isolation, multimodal content support for newer export formats.
- **Admin Seed**: Admin account (username: "oli") is automatically seeded with `isAdmin: true`, unlimited subscription tier, and 999999 credits on server startup. Works for both new and existing accounts.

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

## iOS Build & TestFlight Deployment

### Build Configuration
- **eas.json**: Defines development, preview, and production build profiles.
- **.easignore**: Excludes server templates, logs, caches, and other non-mobile files from EAS builds.
- **Deployment target**: iOS 15.0 minimum (set in app.json `ios.deploymentTarget`).
- **Encryption**: `usesNonExemptEncryption: false` set to skip export compliance on TestFlight uploads.

### EAS Build with Local Models (llama.rn)
- **No app.config.js**: The project uses only `app.json` (static config) to avoid EAS "Cannot automatically write to dynamic config" errors. Dynamic config files prevent EAS from injecting required build fields.
- **llama.rn NOT in app.json**: The `llama.rn` and `expo-build-properties` plugins must NOT be in app.json because the package is not installed in node_modules (it's a native module only needed at build time). Having it in app.json crashes the Expo dev server with "Failed to resolve plugin for module llama.rn".
- **scripts/eas-prebuild.sh**: Shell script that adds `llama.rn` and `expo-build-properties` plugins to `app.json` temporarily before the EAS build. Run manually before `eas build` if you need local models: `bash scripts/eas-prebuild.sh && npm install llama.rn && eas build`.
- **Plugin config**: `llama.rn` with `enableEntitlements: true`, `entitlementsProfile: "production"`, `forceCxx20: true`.

### Known Build Pitfalls & Solutions
1. **Stripe merchantIdentifier**: The `@stripe/stripe-react-native` plugin REQUIRES a `merchantIdentifier` field or it crashes during prebuild. Use `"merchantIdentifier": []` (empty array) to satisfy the plugin without adding Apple Pay entitlements. A string value like `"merchant.com.example"` will add `com.apple.developer.in-app-payments` entitlement which requires the Apple Pay capability enabled in the provisioning profile.
2. **Swift version**: The `ios/FoundationModelsModule` podspec must use Swift 5.9, NOT Swift 6.0. Swift 6.0 enables full strict concurrency checking by default which conflicts with ExpoModulesCore's closure-based module definition patterns. Keep at 5.9 until ExpoModulesCore officially supports Swift 6.0.
3. **FoundationModelsModule concurrency**: All async FoundationModels logic must live in a static helper enum (not instance methods on the Module class) to avoid `self` capture issues in async closures.
4. **Config plugins**: Do NOT add native SDK plugins (like `expo-camera`, `expo-media-library`) to the plugins array unless they specifically need config generation. Permissions should go in `ios.infoPlist` instead. Adding unnecessary config plugins can cause compilation failures when the plugin generates incompatible native code.
5. **Apple Developer 403 errors**: Intermittent "Unable to find team" errors from Apple's API are transient. Switching browsers or retrying usually resolves them. Not a code issue.

### FoundationModelsModule (ios/FoundationModelsModule/)
- Local Expo module for Apple's on-device AI (iOS 26+).
- Uses `#if canImport(FoundationModels)` for conditional compilation — compiles cleanly on older SDKs.
- NOT included in git (ios/ is gitignored) but IS picked up by EAS builds from disk.
- Provides: `isAvailable()`, `getAvailability()`, `generateText()`, `generateWithTools()`, `chat()`.
- **Multi-turn conversations**: The `chat()` function uses `LanguageModelSession` to maintain conversation history across multiple `respond(to:)` calls, properly supporting back-and-forth conversations instead of just sending the last message.
- **Client integration**: `client/lib/appleFoundationModels.ts` handles lazy module loading, availability checks, and graceful fallbacks when the module is unavailable.