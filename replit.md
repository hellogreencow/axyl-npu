# Jarvis - Offline AI Chat Assistant

## Overview

Jarvis is a personal AI chat assistant built with React Native (Expo) and Express.js. It provides a chat interface where users can have conversations with AI models through OpenRouter integration. The app follows an offline-first philosophy with privacy in mind, allowing users to maintain control over their conversation data.

The application uses a monorepo structure with client code (Expo/React Native), server code (Express.js), and shared schemas (Drizzle ORM with PostgreSQL).

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React Native with Expo SDK 54
- **Navigation**: React Navigation v7 with bottom tabs and native stack navigators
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
- **users**: id, username, password (for future auth)

### Navigation Structure
- Root Stack Navigator (Main, Chat detail)
- Main Tab Navigator (Chats, New Chat, Settings)
- Each tab has its own stack navigator

## External Dependencies

### AI Services
- **OpenRouter**: AI model access via Replit AI Integrations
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

### Development Tools
- `drizzle-kit` - Database migrations
- `tsx` - TypeScript execution for server
- `esbuild` - Server bundling for production