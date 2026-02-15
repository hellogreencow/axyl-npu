# Axyl -- On-Device AI Assistant (Nexa SDK + Qualcomm Hexagon NPU)

An Android AI assistant that runs large language models **directly on-device** using [NexaSDK](https://docs.nexa.ai/en/nexa-sdk-android/overview) with **Qualcomm Hexagon NPU acceleration**. Built for the Nexa SDK Builder Bounty Program.

**Device tested**: Qualcomm QDC -- SM8750 (Snapdragon 8 Elite), `Sun for arm64`

---

## What It Does

Axyl is a full-featured AI assistant that prioritizes **on-device, offline-first** inference:

- **NPU-accelerated local models** -- Download and run Nexa-format `.nexa` models compiled for Qualcomm Hexagon NPU (e.g., LFM2-1.2B, Llama 3.2 3B NPU Turbo)
- **GGUF model support** -- Also runs any GGUF model with automatic hardware selection: Hexagon NPU (HTP0-3) > Adreno GPU > CPU
- **Web search** -- Searches the web via DuckDuckGo and formats results, with 8s timeout for reliability
- **Image generation** -- Cloud-based image gen via tool calling
- **In-app memory** -- Local memory store with similarity search for personalized responses
- **Streaming performance metrics** -- Displays tok/s, TTFT, and active backend (Qualcomm Hexagon NPU / GPU / CPU)

## Where and Why NexaSDK Is Used

NexaSDK (`ai.nexa:core:0.0.22`) is the **core inference engine** for all on-device AI:

| Component | File | Purpose |
|-----------|------|---------|
| **Gradle dependency** | `android/app/build.gradle` (line 161) | `implementation("ai.nexa:core:0.0.22")` |
| **SDK initialization** | `android/app/src/.../NexaLocalAiModule.kt` | `NexaSdk.getInstance().init(context)` on app start |
| **NPU model loading** | `NexaLocalAiModule.kt` | `.nexa` models: `plugin_id = "npu"` for direct Hexagon NPU |
| **GGUF on Hexagon** | `NexaLocalAiModule.kt` | GGUF models: `device_id = "HTP0,HTP1,HTP2,HTP3"`, `nGpuLayers = 999` |
| **Streaming generation** | `NexaLocalAiModule.kt` | `LlmWrapper.generateStreamFlow()` with performance profiling |
| **React Native bridge** | `NexaLocalAiModule.kt` + `llamaService.ts` | Exposes `NexaLocalAi` native module to JS layer |
| **Model catalog** | `client/lib/localLLM.ts` | NPU models from HuggingFace `NexaAI/*-npu-mobile` repos |
| **Legacy packaging** | `android/gradle.properties` | `expo.useLegacyPackaging=true` (required for Nexa JNI libs) |

**Why on-device matters**: Inference runs entirely on the Qualcomm Hexagon NPU with zero server dependency. User data never leaves the phone. The app works offline, in airplane mode, with no API keys.

## NPU Backend Selection Logic

The native module (`NexaLocalAiModule.kt`) selects the best available backend automatically:

**For `.nexa` NPU models** (guaranteed Hexagon NPU):
```
plugin_id = "npu"  -->  Qualcomm Hexagon NPU
```

**For `.gguf` models** (cascading fallback):
```
1. plugin=cpu_gpu, device=HTP0,HTP1,HTP2,HTP3, nGpuLayers=999  -->  Quad Hexagon NPU
2. plugin=cpu_gpu, device=HTP0, nGpuLayers=999                   -->  Single Hexagon NPU
3. plugin=cpu_gpu, device=GPUOpenCL, nGpuLayers=999              -->  Adreno GPU
4. plugin=cpu_gpu, device=null, nGpuLayers=0                     -->  CPU fallback
```

Each attempt is logged via `android.util.Log.i("NexaLocalAi", ...)` for judge verification.

## Verifying NPU Execution (Logcat)

```bash
adb logcat -s NexaLocalAi NexaSdk
```

Expected output when loading an NPU model:
```
I NexaLocalAi: Trying backend: qualcomm-hexagon-npu plugin=npu device=null modelName=liquid-v2
D NexaSdk: plugin_id: npu
D NexaSdk: config.npu_model_folder_path (qnn): /data/user/0/com.jarvis.ai/files/models/LFM2-1.2B-npu
I NexaLocalAi: SUCCESS: loaded on qualcomm-hexagon-npu
```

## Supported NPU Models

| Model | Nexa Name | Size | HuggingFace |
|-------|-----------|------|-------------|
| LFM2 1.2B | `liquid-v2` | 1.2GB | [NexaAI/LFM2-1.2B-npu-mobile](https://huggingface.co/NexaAI/LFM2-1.2B-npu-mobile) |
| Llama 3.2 3B NPU Turbo | `llama3-3b` | 3.3GB | [NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile](https://huggingface.co/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile) |

Additional GGUF models (Qwen 2.5, Llama 3.2, Gemma 2, Phi-3) are available and attempt Hexagon NPU via GGML backend.

## How to Build and Run

### Prerequisites

- Node.js 18+
- Java 17+ (JDK)
- Android SDK (API 27+, NDK, Build Tools)
- A Qualcomm Snapdragon 8 Gen 4 device (or QDC simulator)

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/hellogreencow/axyl-npu.git
cd axyl-npu

# 2. Install JS dependencies
npm install

# 3. Build the release APK
cd android
./gradlew assembleRelease

# 4. The APK is at:
# android/app/build/outputs/apk/release/app-release.apk

# 5. Install on device
adb install -r android/app/build/outputs/apk/release/app-release.apk

# 6. Launch
adb shell am start -n com.jarvis.ai/.MainActivity
```

### First Run

1. App opens to the **Local AI** tab
2. Download an NPU model (LFM2 1.2B recommended -- 1.2GB, fastest)
3. Tap **Use This Model** -- logs will show `SUCCESS: loaded on qualcomm-hexagon-npu`
4. Switch to **Ask** tab and chat -- all inference runs on Hexagon NPU

## Project Structure

```
android/app/src/main/java/com/jarvis/ai/
  nexa/
    NexaLocalAiModule.kt    # Nexa SDK native bridge (NPU/GPU/CPU selection)
    NexaLocalAiPackage.kt   # React Native package registration
  MainApplication.kt        # App entry, registers NexaLocalAiPackage
  MainActivity.kt           # Main activity

client/
  lib/
    localLLM.ts             # Model catalog (NPU + GGUF), multi-file download
    llamaService.ts         # JS interface to NexaLocalAi native module
    unifiedAI.ts            # AI routing (local/cloud), tool calling, web search
    pluginSystem.ts         # Tool plugins (web search, image gen)
    memoryStore.ts          # Local memory with similarity search
  screens/
    LocalModelsScreen.tsx   # NPU model download/selection UI
    MainChatScreen.tsx      # Chat interface
  hooks/
    useLocalModels.ts       # Model state management

server/
  routes.ts                 # API endpoints (web search, image gen, chat)
  webSearch.ts              # DuckDuckGo/Brave search with scraping
```

## Tech Stack

- **On-device inference**: NexaSDK 0.0.22 (Qualcomm Hexagon NPU)
- **App framework**: React Native (Expo) with native Kotlin modules
- **Target**: Android arm64-v8a, minSdk 27
- **Build**: Gradle 8.14, Kotlin, Hermes JS engine

## App Category

**Productivity Assistants** -- An AI assistant that runs entirely on-device with NPU acceleration, supporting chat, web search, image generation, and persistent memory.

## License

MIT
