package com.jarvis.ai.nexa

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.nexa.sdk.LlmWrapper
import com.nexa.sdk.NexaSdk
import com.nexa.sdk.bean.GenerationConfig
import com.nexa.sdk.bean.LlmCreateInput
import com.nexa.sdk.bean.LlmStreamResult
import com.nexa.sdk.bean.ModelConfig
import com.nexa.sdk.bean.PluginIdValue
import com.nexa.sdk.bean.SamplerConfig
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.runBlocking

class NexaLocalAiModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private var llmWrapper: LlmWrapper? = null
  private var initialized = false
  private var currentModelId: String? = null
  private var lastError: String? = null
  private var backend: String? = null
  private val maxPromptChars = 12_000
  private val maxSystemChars = 2_000
  private val maxMessageChars = 2_000

  override fun getName(): String = "NexaLocalAi"

  private data class BackendAttempt(
    val plugin: PluginIdValue,
    val deviceId: String?,
    val nGpuLayers: Int,
    val label: String
  )

  @ReactMethod
  fun isAvailable(promise: Promise) {
    val hasArm64 = android.os.Build.SUPPORTED_ABIS.any { it == "arm64-v8a" }
    if (!hasArm64) {
      promise.resolve(false)
      return
    }

    try {
      Class.forName("com.nexa.sdk.NexaSdk")
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun initialize(promise: Promise) {
    ensureInitialized(
      onSuccess = { promise.resolve(true) },
      onFailure = { error ->
        promise.reject("NEXA_INIT_FAILED", error)
      }
    )
  }

  @ReactMethod
  fun loadModel(modelPath: String, modelId: String, maxTokens: Int, nexaModelName: String?, promise: Promise) {
    ensureInitialized(
      onSuccess = {
        try {
          destroyCurrentModel()

          val normalizedPath = normalizePath(modelPath)
          val cpuCount = Runtime.getRuntime().availableProcessors().coerceAtLeast(2)
          val ctxSize = maxTokens.coerceIn(1024, 4096)

          val lowerPath = normalizedPath.lowercase()
          val isNexaModel = lowerPath.endsWith(".nexa") || !nexaModelName.isNullOrBlank()

          val attempts: List<BackendAttempt> = if (isNexaModel) {
            listOf(
              BackendAttempt(PluginIdValue.NPU, null, 0, "qualcomm-hexagon-npu")
            )
          } else {
            listOf(
              BackendAttempt(PluginIdValue.CPU_GPU, "HTP0,HTP1,HTP2,HTP3", 999, "qualcomm-hexagon-npu"),
              BackendAttempt(PluginIdValue.CPU_GPU, "HTP0", 999, "qualcomm-hexagon-npu-single"),
              BackendAttempt(PluginIdValue.CPU_GPU, "GPUOpenCL", 999, "qualcomm-adreno-gpu"),
              BackendAttempt(PluginIdValue.CPU_GPU, null, 0, "cpu")
            )
          }

          var selectedAttempt: BackendAttempt? = null
          var buildFailure: Throwable? = null

          for (attempt in attempts) {
            val modelConfig = if (attempt.plugin == PluginIdValue.NPU) {
              ModelConfig(
                max_tokens = maxTokens.coerceIn(128, 4096),
                enable_thinking = false,
                verbose = false
              )
            } else {
              ModelConfig(
                nCtx = ctxSize,
                nThreads = cpuCount / 2,
                nThreadsBatch = cpuCount / 2,
                nBatch = 512,
                nUBatch = 512,
                nSeqMax = 1,
                nGpuLayers = attempt.nGpuLayers,
                max_tokens = maxTokens.coerceIn(128, 4096),
                enable_thinking = false,
                verbose = false
              )
            }

            val effectiveModelName = when {
              attempt.plugin == PluginIdValue.NPU && !nexaModelName.isNullOrBlank() -> nexaModelName
              attempt.plugin == PluginIdValue.NPU -> modelId
              else -> ""
            }

            val createInput = LlmCreateInput(
              model_name = effectiveModelName,
              model_path = normalizedPath,
              config = modelConfig,
              plugin_id = attempt.plugin.value,
              device_id = attempt.deviceId
            )

            android.util.Log.i("NexaLocalAi", "Trying backend: ${attempt.label} plugin=${attempt.plugin.value} device=${attempt.deviceId} modelName=$effectiveModelName")

            val buildResult = runBlocking {
              LlmWrapper.builder()
                .llmCreateInput(createInput)
                .build()
            }

            if (buildResult.isSuccess) {
              llmWrapper = buildResult.getOrNull()
              selectedAttempt = attempt
              android.util.Log.i("NexaLocalAi", "SUCCESS: loaded on ${attempt.label}")
              break
            }

            val err = buildResult.exceptionOrNull()
            android.util.Log.w("NexaLocalAi", "Backend ${attempt.label} failed: ${err?.message}")
            buildFailure = err
          }

          if (llmWrapper == null || selectedAttempt == null) {
            throw buildFailure ?: IllegalStateException("Nexa SDK failed to create model context")
          }

          currentModelId = modelId
          backend = selectedAttempt.label
          lastError = null

          val result = Arguments.createMap()
          result.putBoolean("success", true)
          result.putString("backend", backend)
          promise.resolve(result)
        } catch (e: Throwable) {
          lastError = e.message ?: "Failed to load model"
          val result = Arguments.createMap()
          result.putBoolean("success", false)
          result.putString("error", lastError)
          promise.resolve(result)
        }
      },
      onFailure = { error ->
        lastError = error
        val result = Arguments.createMap()
        result.putBoolean("success", false)
        result.putString("error", error)
        promise.resolve(result)
      }
    )
  }

  @ReactMethod
  fun generate(messages: ReadableArray, maxTokens: Int, temperature: Double, promise: Promise) {
    if (!initialized || llmWrapper == null) {
      promise.reject("NEXA_NOT_READY", "No local model is loaded")
      return
    }

    try {
      val prompt = buildPrompt(messages)
      val generationConfig = GenerationConfig(
        maxTokens = maxTokens.coerceIn(64, 4096),
        samplerConfig = SamplerConfig(
          temperature = temperature.toFloat().coerceIn(0.0f, 2.0f),
          topP = 0.9f,
          topK = 40,
          minP = 0f,
          repetitionPenalty = 1.1f
        )
      )

      val streamedTokens = StringBuilder()
      var ttftMs = 0.0
      var decodeTimeMs = 0.0
      var decodingSpeed = 0.0
      var stopReason = ""

      runBlocking {
        llmWrapper!!.generateStreamFlow(prompt, generationConfig).collect { chunk ->
          when (chunk) {
            is LlmStreamResult.Token -> streamedTokens.append(chunk.text)
            is LlmStreamResult.Completed -> {
              ttftMs = chunk.profile.ttftMs
              decodeTimeMs = chunk.profile.decodeTimeMs
              decodingSpeed = chunk.profile.decodingSpeed
              stopReason = chunk.profile.stopReason
            }
            is LlmStreamResult.Error -> throw chunk.throwable
          }
        }
      }

      val payload = Arguments.createMap()
      payload.putString("text", streamedTokens.toString())
      payload.putString("model", currentModelId ?: "local-model")
      payload.putString("backend", backend ?: "nexa-cpu-gpu")
      payload.putDouble("ttftMs", ttftMs)
      payload.putDouble("decodeTimeMs", decodeTimeMs)
      payload.putDouble("decodingSpeed", decodingSpeed)
      payload.putString("stopReason", stopReason)
      promise.resolve(payload)
    } catch (e: Throwable) {
      lastError = e.message ?: "Generation failed"
      promise.reject("NEXA_GENERATE_FAILED", lastError, e)
    }
  }

  @ReactMethod
  fun unloadModel(promise: Promise) {
    try {
      destroyCurrentModel()
      promise.resolve(true)
    } catch (e: Throwable) {
      promise.reject("NEXA_UNLOAD_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun getStatus(promise: Promise) {
    val status = Arguments.createMap()
    status.putBoolean("isAvailable", initialized)
    status.putBoolean("isLoaded", llmWrapper != null)
    status.putString("currentModel", currentModelId)
    status.putString("backend", backend)
    status.putString("error", lastError)
    promise.resolve(status)
  }

  override fun invalidate() {
    destroyCurrentModel()
    super.invalidate()
  }

  private fun ensureInitialized(onSuccess: () -> Unit, onFailure: (String) -> Unit) {
    if (initialized) {
      onSuccess()
      return
    }

    try {
      NexaSdk.Companion.getInstance().init(
        reactApplicationContext.applicationContext,
        object : NexaSdk.InitCallback {
          override fun onSuccess() {
            initialized = true
            lastError = null
            onSuccess()
          }

          override fun onFailure(error: String) {
            initialized = false
            lastError = error
            onFailure(error)
          }
        }
      )
    } catch (e: Throwable) {
      val message = e.message ?: "Failed to initialize Nexa SDK"
      lastError = message
      onFailure(message)
    }
  }

  private fun destroyCurrentModel() {
    if (llmWrapper != null) {
      try {
        llmWrapper?.close()
      } catch (_: Throwable) {
      }
    }

    currentModelId = null
    backend = null
    llmWrapper = null
  }

  private fun normalizePath(path: String): String {
    return if (path.startsWith("file://")) path.removePrefix("file://") else path
  }

  private fun buildPrompt(messages: ReadableArray): String {
    // Cap prompt size to avoid "timeouts" that are really huge-context stalls.
    // Strategy: keep the first system message (if any) + as many most-recent turns as fit.
    data class Msg(val role: String, val content: String)

    var systemMsg: Msg? = null
    val nonSystem = ArrayList<Msg>()

    for (i in 0 until messages.size()) {
      val message = messages.getMap(i) ?: continue
      val role = (message.getString("role") ?: "user").lowercase()
      val raw = message.getString("content") ?: continue
      val trimmed = raw.trim()
      if (trimmed.isEmpty()) continue
      val clipped = if (trimmed.length > maxMessageChars) trimmed.substring(0, maxMessageChars) else trimmed

      if (role == "system" && systemMsg == null) {
        val sysContent = if (clipped.length > maxSystemChars) clipped.substring(0, maxSystemChars) else clipped
        systemMsg = Msg("system", sysContent)
      } else {
        nonSystem.add(Msg(role, clipped))
      }
    }

    fun formatOne(m: Msg): String {
      // Qwen-family instruct models commonly follow ChatML with ി markers.
      // Using this template reduces "roleplay transcript" behavior compared to plain "User:" prompts.
      // If a given model doesn't recognize the tokens, the JS-side sanitizer will strip echoes.
      return when (m.role) {
        "system" -> "system\n${m.content}\n"
        "assistant" -> "assistant\n${m.content}\n"
        "tool" -> "tool\n${m.content}\n"
        else -> "user\n${m.content}\n"
      }
    }

    val picked = ArrayList<Msg>()
    if (systemMsg != null) picked.add(systemMsg!!)

    var used = picked.sumOf { it.content.length } + 64
    // Take from end (most recent) until we hit budget.
    val tail = ArrayList<Msg>()
    for (idx in nonSystem.size - 1 downTo 0) {
      val m = nonSystem[idx]
      val cost = m.content.length + 64
      if (used + cost > maxPromptChars) break
      tail.add(m)
      used += cost
    }
    tail.reverse()
    picked.addAll(tail)

    val prompt = StringBuilder()
    for (m in picked) {
      prompt.append("im_start|>")
      prompt.append(formatOne(m))
      prompt.append("im_end|>\n")
    }
    prompt.append("im_start|>assistant\n")
    return prompt.toString()
  }
}
