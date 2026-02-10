# Axyl - AI Chat Assistant

## Overview

Axyl is a minimalist AI chat assistant built with React Native (Expo) and Express.js. It features a single-screen interface with a slide-in drawer for chat history and settings. The app supports both cloud AI models (via OpenRouter) and local on-device AI models (via llama.rn). It follows an offline-first philosophy with privacy in mind.

The application uses a monorepo structure with client code (Expo/React Native), server code (Express.js), and shared schemas (Drizzle ORM with PostgreSQL).

## AI Tool Calling (ChatGPT-style)

The AI automatically decides when to use tools - no hardcoded pattern matching:

### Available Tools
1. **generate_image** - AI decides when user wants visual content (images, artwork, logos, etc.)
2. **web_search** - AI decides when current/time-sensitive information is needed

### How It Works
- AI receives tool definitions and decides based on context
- No regex patterns - AI interprets user intent naturally
- If image model not selected, prompts user to select one
- Web search results are synthesized into coherent responses

### Tool Billing
- **Chat/Search**: Billed based on actual token usage (prompt + completion)
- **Images**: Flat-rate billing per generation (deducted upfront)

## UI Architecture

- **Single Screen Design**: All chat happens on one MainChatScreen - no tabs
- **Slide-in Drawer**: Chat history and settings accessible via hamburger menu (slides in from left, 80% screen width)
- **Swipe-to-Delete**: Swipe left on any chat in the drawer to reveal delete button
- **Settings in Drawer**: Settings row in drawer footer navigates to Settings screen
- **Clean Text Design**: NO boxes or bubbles - all messages displayed as clean text with minimal separators
- **Model Picker**: Searchable modal with all 300+ OpenRouter models, hot models marked with star
- **Long-press to Copy**: Long-press any message to copy its content
- **Export Chat**: Share button in header to copy or share entire conversation
- **Inline Images**: Generated images display directly in chat with proper sizing

## Authentication System

The app uses username/password authentication with a text-based interface design:

### User Flow
1. **Onboarding**: New users see 6 introduction screens covering app features
2. **Login/Register**: Text-based screens with minimal styling (no boxes)
3. **Main App**: After authentication, users access the full chat interface

### Key Features
- Password hashing with bcrypt (12 rounds), with legacy SHA-256 backward compatibility and auto-upgrade on login
- Password reset tokens (1-hour expiry)
- 50 free credits on registration
- Persistent login via AsyncStorage

### API Endpoints
- `POST /api/auth/register` - Create account with username/email/password
- `POST /api/auth/login` - Authenticate and return user
- `POST /api/auth/forgot-password` - Send reset email via Resend integration
- `POST /api/auth/reset-password` - Set new password with token
- `GET /api/user/:userId/credits` - Get user's credit balance

### Key Files
- `client/contexts/AuthContext.tsx` - Auth state management
- `client/screens/LoginScreen.tsx` - Login interface
- `client/screens/RegisterScreen.tsx` - Registration interface
- `client/screens/OnboardingScreen.tsx` - 6-step introduction flow
- `client/navigation/AuthStackNavigator.tsx` - Auth navigation stack

## Context Management

The app includes intelligent context management to ensure accurate AI responses:

### Context Meter
- **Visual Indicator**: Shows token usage as a percentage of the model's context limit
- **Appears at 50%**: Meter becomes visible when context reaches 50% capacity
- **Color Coding**: Green (normal), amber (75%+), red (90%+)

### Context Summarization
- **Automatic Suggestion**: When context exceeds 75%, a "Summarize" button appears
- **Smart Summary**: Uses AI to condense older messages into a brief narrative
- **Preserves Recent Messages**: Keeps the last 6 messages intact while summarizing earlier ones
- **Token Estimation**: Uses ~4 characters per token approximation

### API Endpoints
- `POST /api/conversations/:id/summarize` - Summarize older messages in a conversation

### Key Files
- `client/lib/tokenCounter.ts` - Token counting utilities
- `client/components/ContextMeter.tsx` - Context meter UI component
- `server/routes.ts` - Summarization endpoint

## Memory System

The AI remembers important information about the user:

### How it Works
- **Automatic Detection**: When user says "remember that..." or similar phrases, the system automatically saves it
- **System Prompt Integration**: All memories are injected into the AI's system prompt
- **Memory Screen**: View and manage memories in Settings > Memory

### API Endpoints
- `GET /api/memories` - Get all stored memories
- `POST /api/memories` - Add new memory
- `DELETE /api/memories/:id` - Delete a memory

### Key Files
- `client/screens/MemoryScreen.tsx` - Memory management UI
- `server/routes.ts` - Memory API endpoints and automatic detection logic

## Model Selection

The app features a searchable model selector with all 300+ OpenRouter models:

### Features
- **Full Model Library**: Fetches all available models from OpenRouter API
- **Search with Autocomplete**: Type to search by model name, provider, or ID with instant suggestions
- **Model Info**: Shows context length and pricing per 1M tokens
- **Caching**: Server caches model list for 1 hour to keep things fast

### Key Files
- `client/components/ModelPicker.tsx` - Searchable model picker with suggestions
- `server/routes.ts` - `/api/models` endpoint fetches from OpenRouter

## Local AI Models (Offline Mode)

The app supports downloading and running local GGUF models for true offline AI capability:

### Available Models
- **Qwen 2.5 0.5B** (400MB, 2GB RAM) - Ultra-light for basic devices
- **Qwen 2.5 1.5B** (1.1GB, 4GB RAM) - Good balance of size and capability
- **Llama 3.2 1B** (800MB, 3GB RAM) - Meta's compact instruction model
- **Llama 3.2 3B** (2.0GB, 6GB RAM) - High quality reasoning
- **Gemma 2 2B** (1.6GB, 4GB RAM) - Google's efficient model
- **Phi-3 Mini 3.8B** (2.4GB, 6GB RAM) - Microsoft's powerful compact model

### Requirements for Local Models
**Important**: Local AI requires a **development build** with native modules. It does NOT work in Expo Go.

To enable local AI:
```bash
npx expo prebuild
npx expo run:ios  # or npx expo run:android
```

### Key Files
- `client/lib/localLLM.ts` - Model definitions and download utilities
- `client/lib/llamaService.ts` - LLM inference service using llama.rn
- `client/hooks/useLocalModels.ts` - React hook for local model management
- `client/screens/LocalModelsScreen.tsx` - Model download/management UI

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React Native 0.81.5 with Expo SDK 54 (React 19.1.0)
- **Navigation**: React Navigation v7 with native stack navigators
- **State Management**: TanStack React Query for server state
- **Styling**: Custom theme system with dark/light mode support
- **Animations**: React Native Reanimated for smooth UI transitions
- **Path Aliases**: `@/` maps to `./client`, `@shared/` maps to `./shared`

### Backend Architecture
- **Framework**: Express.js v5 with TypeScript
- **Database ORM**: Drizzle ORM with PostgreSQL
- **AI Integration**: OpenRouter via OpenAI SDK (uses Replit AI Integrations)
- **API Pattern**: RESTful endpoints under `/api/` prefix

### Key Design Patterns
- **Monorepo Structure**: Client, server, and shared code colocated
- **Shared Schema**: Database schemas in `shared/schema.ts` used by both client types and server
- **Component Architecture**: Themed components (ThemedText, ThemedView) with consistent styling
- **Error Handling**: ErrorBoundary component with development-mode debugging

### Database Schema
- **conversations**: id, title, model, isPinned, createdAt, updatedAt
- **messages**: id, conversationId, role, content, createdAt
- **memories**: id, content, category, createdAt - Stores things the AI should remember
- **users**: id, username, password (for future auth)

### Navigation Structure
- Root Stack Navigator (Main, Chat detail)
- Main Tab Navigator (Chats, New Chat, Create, Search, Settings)
- Each tab has its own stack navigator

## Image Generation

The app supports AI image generation through OpenRouter's Responses API:

### Available Image Models
- **Gemini 2.5 Flash Image** - Google's fast, high-quality image generation
- **FLUX 1.1 Pro** - Black Forest Labs' high-quality artistic images
- **FLUX Schnell** - Fast image generation from Black Forest Labs
- **GPT Image 1** - OpenAI's latest image model
- **Seedream 4.5** - ByteDance's enhanced editing and portrait model
- **Stable Diffusion 3** - Open-source image generation from Stability AI

### Features
- **Aspect Ratios**: Square (1:1), Wide (16:9), Tall (9:16), Standard (4:3)
- **Save Images**: Save to photo library on mobile, copy URL on web
- **API**: Uses OpenRouter's `/api/v1/responses` endpoint with `modalities: ["text", "image"]`

### Key Files
- `client/screens/ImageGenerationScreen.tsx` - Image generation UI
- `client/navigation/ImageStackNavigator.tsx` - Navigation stack for image tab
- `server/routes.ts` - `/api/generate-image` and `/api/image-models` endpoints

## Web Search

The app includes agentic web search capabilities using free DuckDuckGo search:

### Features
- **AI-Powered Research**: Searches the web, scrapes content, and synthesizes answers
- **Source Citations**: Shows which websites were analyzed
- **Suggestion Chips**: Quick search topics for common queries
- **Content Extraction**: Uses Cheerio to clean and extract main content from pages

### API Endpoints
- `POST /api/web-search` - Basic DuckDuckGo search
- `POST /api/web-scrape` - Scrape and extract content from a URL
- `POST /api/web-research` - Search and scrape top results
- `POST /api/ai-web-research` - Full AI-powered research with synthesis

### Key Files
- `server/webSearch.ts` - Web search and scraping service
- `client/screens/WebSearchScreen.tsx` - Web search UI
- `client/navigation/WebSearchStackNavigator.tsx` - Navigation stack for search tab

## Model Selection

The app features a searchable model selector with all 300+ OpenRouter models:

### Features
- **Full Model Library**: Fetches all available models from OpenRouter API
- **Search with Autocomplete**: Type to search by model name, provider, or ID with instant suggestions
- **Model Info**: Shows context length and pricing per 1M tokens
- **Caching**: Server caches model list for 1 hour to keep things fast

### Key Files
- `client/components/ModelSelector.tsx` - Searchable model picker with suggestions
- `server/routes.ts` - `/api/models` endpoint fetches from OpenRouter

## Payment System (Stripe)

The app uses Stripe for subscription management and credit purchases.

### Subscription Tiers
- **Free**: 50 credits/month
- **Pro ($9.99/mo)**: 500 credits/month
- **Power ($24.99/mo)**: 2,000 credits/month
- **Creator ($49.99/mo)**: 5,000 credits/month + Video generation access

### Credit Packs (One-time Purchase)
- 100 credits - $1.99
- 500 credits - $7.99
- 1,000 credits - $14.99

### API Endpoints
- `GET /api/stripe/publishable-key` - Get Stripe publishable key
- `GET /api/stripe/products` - Get products from Stripe
- `POST /api/stripe/create-checkout-session` - Create subscription checkout
- `POST /api/stripe/create-portal-session` - Create customer portal
- `GET /api/stripe/subscription/:visitorId` - Get user subscription
- `POST /api/stripe/buy-credits` - Purchase credit pack

### Key Files
- `server/stripeClient.ts` - Stripe client configuration
- `server/stripeService.ts` - Stripe service layer
- `server/webhookHandlers.ts` - Webhook processing
- `server/seed-stripe-products.ts` - Script to create products in Stripe
- `server/pricing.ts` - Model pricing with 40% margin

### Business Model
- Credits = API Cost / 0.6 (40% profit margin)
- 1 credit = $0.01
- Video generation requires Creator tier

## External Dependencies

### AI Services
- **OpenRouter**: AI model access via Replit AI Integrations (300+ models)
- Environment variables: `AI_INTEGRATIONS_OPENROUTER_BASE_URL`, `AI_INTEGRATIONS_OPENROUTER_API_KEY`

### Database
- **PostgreSQL**: Primary data store
- Environment variable: `DATABASE_URL`

### Key NPM Packages
- `expo` - React Native development framework
- `drizzle-orm` + `pg` - Database ORM and PostgreSQL driver
- `openai` - OpenRouter API client
- `@tanstack/react-query` - Server state management
- `react-native-reanimated` - Animations
- `react-native-keyboard-controller` - Keyboard handling
- `duck-duck-scrape` - DuckDuckGo search (no API key needed)
- `cheerio` - HTML parsing and content extraction
- `stripe` + `stripe-replit-sync` - Payment processing

### Development Tools
- `drizzle-kit` - Database migrations
- `tsx` - TypeScript execution for server
- `esbuild` - Server bundling for production