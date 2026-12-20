import 'package:flutter/foundation.dart' show kIsWeb;

class Env {
  // Gemini API Key
  static const String geminiApiKey = 'YOUR_GEMINI_API_KEY_HERE';
  
  // Dictionary API Key
  static const String dictionaryApiKey = 'YOUR_DICTIONARY_API_KEY_HERE';
  
  // Backend base URL for payment/status APIs.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3000',
  );

  // AI is local-first: local proxy -> Ollama -> Gemini fallback.
  static const String _aiProxyOverride = String.fromEnvironment('AI_PROXY_URL');
  static String get aiProxyUrl {
    if (_aiProxyOverride.isNotEmpty) return _aiProxyOverride;
    if (kIsWeb) return 'http://localhost:3000/api/ai';
    return 'http://10.0.2.2:3000/api/ai';
  }

  // Local LLM (Ollama) / OpenAI Settings
  // Android Emulator: http://10.0.2.2:11434/v1/chat/completions
  // Physical Device: http://<LAN_IP>:11434/v1/chat/completions
  static const String openAiBaseUrl = 'http://10.0.2.2:11434/v1/chat/completions';
  static const String openAiApiKey = 'ollama';
  static const String openAiModel = 'qwen2.5:3b';
  
  // Unsplash Settings
  static const String unsplashAccessKey = 'YOUR_UNSPLASH_ACCESS_KEY_HERE';
}
