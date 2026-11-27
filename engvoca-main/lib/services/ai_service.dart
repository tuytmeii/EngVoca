import 'dart:async';
import 'dart:convert';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_generative_ai/google_generative_ai.dart';
import 'package:http/http.dart' as http;
import '../utils/env.dart';
import 'subscription_service.dart';

/// Ném ra khi cả Local AI (Ollama), Gemini và OpenAI đều không trả được kết quả.
class _AllSourcesFailed implements Exception {
  final String? proxyReason;
  const _AllSourcesFailed([this.proxyReason]);
  @override
  String toString() => 'AllSourcesFailed(proxy: $proxyReason)';
}

class AiService {
  static final AiService _instance = AiService._internal();
  factory AiService() => _instance;
  AiService._internal();

  GenerativeModel? _model;

  /// Nguon tra loi cua lan goi gan nhat: 'local' (Ollama), 'cache', 'cloud' (Gemini/OpenAI)
  String lastAiSource = 'cloud';

  /// Ly do proxy that bai o lan goi gan nhat (ollama_down, bad_output, ...)
  String? _lastProxyReason;

  static const Duration _proxyTimeout = Duration(seconds: 18);
  static const int _maxChatHistory = 8;

  // ✅ Rate limiting
  DateTime? _lastRequestTime;
  int _requestCount = 0;
  static const int _maxRequestsPerMinute = 8;
  static const Duration _cooldownDuration = Duration(seconds: 8);

  // ✅ Cache kết quả AI đã gọi (tránh gọi lại cùng prompt)
  final Map<String, String> _responseCache = {};

  // ✅ VIP Subscription check
  final SubscriptionService _subscriptionService = SubscriptionService();
  String? _cachedUserPlan;
  DateTime? _planCachedAt;
  static const Duration _planCacheTtl = Duration(seconds: 60);

  // Flags set by _callAI/_handleError so _guardedCall knows whether to charge a quota unit
  bool _lastFromCache = false;
  bool _lastFailed = false;

  Future<String> _getPlan() async {
    final now = DateTime.now();
    if (_cachedUserPlan == null ||
        _planCachedAt == null ||
        now.difference(_planCachedAt!) > _planCacheTtl) {
      _cachedUserPlan = await _subscriptionService.getCurrentPlan();
      _planCachedAt = now;
    }
    return _cachedUserPlan!;
  }

  /// Check AI usage quota based on user's plan
  Future<String?> _checkAiQuota() async {
    try {
      final plan = await _getPlan();
      final remaining = await _subscriptionService.getRemainingAiCalls(plan);
      if (remaining <= 0) {
        final planName = plan == 'free' ? 'Free' : plan == 'plus' ? 'Plus' : 'Premium';
        return '🔒 Bạn đã hết lượt AI hôm nay (gói $planName).\n\n'
            'Nâng cấp gói để có thêm lượt:\n'
            '• Plus: 30 lượt/ngày\n'
            '• Premium: Không giới hạn\n\n'
            'Vào Cài đặt → Nâng cấp VIP để nâng cấp.';
      }
      return null;
    } catch (e) {
      print('⚠️ AI quota check error: $e');
      return null; // On error, allow usage
    }
  }

  /// Record AI usage after successful call
  Future<void> _recordAiUsage() async {
    try {
      final plan = await _getPlan();
      await _subscriptionService.incrementAiUsage(plan);
    } catch (e) {
      print('⚠️ AI usage record error: $e');
    }
  }

  /// Reset cached plan (call when user upgrades/downgrades)
  void resetPlanCache() {
    _cachedUserPlan = null;
    _planCachedAt = null;
  }

  /// Run an AI call with rate limit + quota check, charging quota ONLY on a real
  /// (non-cached, non-error) result.
  Future<String> _guardedCall(String name, Future<String> Function() body) async {
    final rateLimitMsg = _checkRateLimit();
    if (rateLimitMsg != null) return rateLimitMsg;
    final quotaMsg = await _checkAiQuota();
    if (quotaMsg != null) return quotaMsg;

    _lastFromCache = false;
    _lastFailed = false;
    try {
      final result = await body();
      if (!_lastFromCache && !_lastFailed) {
        _recordRequest();
        await _recordAiUsage();
      }
      return result;
    } catch (e) {
      return _handleError(name, e);
    }
  }

  GenerativeModel get model {
    _model ??= GenerativeModel(
      model: 'gemini-flash-latest',
      apiKey: Env.geminiApiKey,
    );
    return _model!;
  }

  // ============================================
  // RATE LIMITING
  // ============================================
  String? _checkRateLimit() {
    final now = DateTime.now();
    if (_lastRequestTime != null && now.difference(_lastRequestTime!).inMinutes >= 1) {
      _requestCount = 0;
    }
    if (_lastRequestTime != null && now.difference(_lastRequestTime!) < _cooldownDuration) {
      final waitSeconds = _cooldownDuration.inSeconds - now.difference(_lastRequestTime!).inSeconds;
      return '⏳ Vui lòng đợi $waitSeconds giây trước khi hỏi tiếp.';
    }
    if (_requestCount >= _maxRequestsPerMinute) {
      return '⚠️ Bạn đã hỏi quá nhiều lần. Vui lòng đợi 1 phút.';
    }
    return null;
  }

  void _recordRequest() {
    _lastRequestTime = DateTime.now();
    _requestCount++;
    print('🤖 AI Request #$_requestCount sent at $_lastRequestTime');
  }

  String _handleError(String functionName, dynamic error) {
    _lastFailed = true;
    final errStr = error.toString();
    print('❌ AI $functionName error: $errStr');
    if (error is _AllSourcesFailed) {
      switch (error.proxyReason) {
        case 'bad_output':
          return '🤖 AI nội bộ trả kết quả chưa hợp lệ cho từ này.\n'
              'Hãy bấm thử lại. Các nguồn AI đám mây hiện cũng không khả dụng.';
        case 'ollama_down':
          return '🔌 Máy chủ AI nội bộ (Ollama) chưa chạy và các nguồn AI đám mây '
              'cũng không khả dụng.\nVui lòng bật Ollama rồi thử lại.';
        case 'rate_limited':
        case 'http_429':
          return '⏳ Bạn đang gửi quá nhanh. Vui lòng đợi một chút rồi thử lại.';
        case 'timeout':
          return '⌛ AI phản hồi quá lâu và các nguồn dự phòng cũng không khả dụng.\n'
              'Vui lòng thử lại sau.';
        default:
          return '⚠️ Không có nguồn AI nào khả dụng lúc này (nội bộ lẫn đám mây).\n'
              'Vui lòng thử lại sau.';
      }
    }
    if (errStr.contains('quota') || errStr.contains('429') || errStr.contains('RESOURCE_EXHAUSTED')) {
      return '⚠️ API đã hết lượt miễn phí tạm thời.\n\n'
          'Giải pháp:\n'
          '• Đợi 1-2 phút rồi thử lại\n'
          '• Hoặc tạo API Key mới tại:\n'
          '  aistudio.google.com/app/apikey';
    }
    if (errStr.contains('API key') || errStr.contains('API_KEY_INVALID')) {
      return '❌ API Key không hợp lệ.\nVui lòng kiểm tra lại trong lib/utils/env.dart';
    }
    if (errStr.contains('SocketException') || errStr.contains('network')) {
      return '📡 Không có kết nối mạng.\nVui lòng kiểm tra WiFi/4G.';
    }
    return 'Lỗi kết nối AI. Vui lòng thử lại sau.';
  }

  // ============================================
  // LOCAL AI PROXY (Ollama qua /api/ai)
  // ============================================
  /// Goi proxy kem Firebase ID token. Tra ve null neu loi/het han/ollama_down/bad_output
  /// de caller fallback sang cloud.
  Future<String?> _callProxy({
    required String feature,
    required List<Map<String, String>> messages,
    String? cacheKey,
    String? requiredWord,
    double? temperature,
    int? maxTokens,
  }) async {
    try {
      _lastProxyReason = null;
      final user = FirebaseAuth.instance.currentUser;
      if (user == null) {
        _lastProxyReason = 'not_signed_in';
        return null;
      }
      final token = await user.getIdToken();
      final response = await http
          .post(
            Uri.parse(Env.aiProxyUrl),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $token',
            },
            body: jsonEncode({
              'feature': feature,
              'messages': messages,
              if (cacheKey != null) 'cacheKey': cacheKey,
              if (requiredWord != null) 'requiredWord': requiredWord,
              if (temperature != null) 'temperature': temperature,
              if (maxTokens != null) 'maxTokens': maxTokens,
            }),
          )
          .timeout(_proxyTimeout);

      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (response.statusCode == 200 &&
          data is Map &&
          data['ok'] == true &&
          (data['content'] ?? '').toString().trim().isNotEmpty) {
        lastAiSource = data['source'] == 'cache' ? 'cache' : 'local';
        print('✅ Local AI OK (${data['source']}, ${data['latencyMs']}ms)');
        return data['content'].toString();
      }
      _lastProxyReason = (data is Map ? data['reason'] : null)?.toString() ??
          'http_${response.statusCode}';
      print('⚠️ Local AI unavailable: $_lastProxyReason');
      return null;
    } catch (e) {
      _lastProxyReason = e is TimeoutException ? 'timeout' : 'network_error';
      print('⚠️ Local AI error: $e');
      return null;
    }
  }

  Future<String?> _callOllama(String prompt,
      {String feature = 'examples', String? requiredWord}) {
    return _callProxy(
      feature: feature,
      messages: [
        {'role': 'user', 'content': prompt},
      ],
      cacheKey: prompt.hashCode.toString(),
      requiredWord: requiredWord,
    );
  }

  Future<String?> _callOllamaChat(List<Map<String, String>> messages) {
    return _callProxy(
      feature: 'chat',
      messages: messages,
      temperature: 0.8,
      maxTokens: 500,
    );
  }

  // ============================================
  // OPENAI API (Fallback)
  // ============================================
  Future<String?> _callOpenAI(String prompt) async {
    try {
      final url = Uri.parse(Env.openAiBaseUrl);
      final response = await http.post(
        url,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ${Env.openAiApiKey}',
        },
        body: jsonEncode({
          'model': Env.openAiModel,
          'messages': [
            {'role': 'user', 'content': prompt},
          ],
          'temperature': 0.7,
          'max_tokens': 1500,
        }),
      ).timeout(const Duration(seconds: 30));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final content = data['choices']?[0]?['message']?['content'];
        if (content != null && content.toString().isNotEmpty) {
          print('✅ OpenAI response OK');
          return content.toString();
        }
      }
      print('⚠️ OpenAI returned status ${response.statusCode}: ${response.body}');
      return null;
    } catch (e) {
      print('⚠️ OpenAI error: $e');
      return null;
    }
  }

  Future<String> _callGemini(String prompt) async {
    final response = await model.generateContent([Content.text(prompt)]);
    return response.text ?? 'Không thể tạo nội dung.';
  }

  /// Gọi Gemini trước, nếu lỗi thì fallback sang OpenAI, có retry
  Future<String> _callAI(String prompt,
      {String feature = 'examples', String? requiredWord}) async {
    // Check cache trước
    final cacheKey = prompt.hashCode.toString();
    if (_responseCache.containsKey(cacheKey)) {
      print('📦 Returning cached AI response');
      _lastFromCache = true;
      return _responseCache[cacheKey]!;
    }

    // 1) Local AI (Ollama qua proxy)
    final local = await _callOllama(prompt, feature: feature, requiredWord: requiredWord);
    if (local != null) {
      _responseCache[cacheKey] = local;
      if (lastAiSource == 'cache') _lastFromCache = true;
      return local;
    }
    lastAiSource = 'cloud';

    // 2) Gemini (retry) -> 3) OpenAI
    // Retry với backoff
    for (int attempt = 0; attempt < 2; attempt++) {
      try {
        print('🚀 Calling Gemini (attempt ${attempt + 1})...');
        final result = await _callGemini(prompt);
        _responseCache[cacheKey] = result; // cache lại
        return result;
      } catch (e) {
        final errStr = e.toString();
        final isQuota = errStr.contains('429') || errStr.contains('quota') || 
            errStr.contains('RESOURCE_EXHAUSTED') || errStr.contains('rate');
        
        if (isQuota && attempt == 0) {
          // Chờ 3 giây rồi thử lại Gemini
          print('⚠️ Gemini quota hit, waiting 3s before retry...');
          await Future.delayed(const Duration(seconds: 3));
          continue;
        }
        
        // Fallback sang OpenAI
        print('⚠️ Gemini error: $e, falling back to OpenAI...');
        final fallbackResult = await _callOpenAI(prompt);
        if (fallbackResult != null) {
          _responseCache[cacheKey] = fallbackResult;
          return fallbackResult;
        }
        throw _AllSourcesFailed(_lastProxyReason);
      }
    }
    throw _AllSourcesFailed(_lastProxyReason);
  }

  // ============================================
  // PUBLIC METHODS
  // ============================================

  /// Tạo ví dụ ngữ cảnh cho một từ vựng (grounded bằng meaning/pos/example có sẵn)
  Future<String> generateExamples(String word,
      {String? meaning, String? pos, String? example}) async {
    return _guardedCall('generateExamples', () async {
      final info = StringBuffer('Từ: "$word"');
      if (pos != null && pos.isNotEmpty) info.write(' ($pos)');
      if (meaning != null && meaning.isNotEmpty) info.write(', nghĩa: $meaning');
      final sample = (example != null && example.trim().isNotEmpty)
          ? '\nCâu mẫu đã có (đừng lặp lại): ${example.trim()}'
          : '';
      final prompt = '''
Bạn là giáo viên tiếng Anh. ${info.toString()}$sample

Viết 3 câu ví dụ tiếng Anh NGẮN, tự nhiên, dùng đúng nghĩa và từ loại trên. In đậm từ "$word" bằng **...**. Kèm bản dịch tiếng Việt.

Format (làm đúng như mẫu):
1. She **adopted** a stray dog last week.
   → Tuần trước cô ấy đã nhận nuôi một chú chó hoang.
2. ...
   → ...
3. ...
   → ...
''';
      return await _callAI(prompt, feature: 'examples', requiredWord: word);
    });
  }

  /// Phân biệt từ đồng nghĩa (grounded bằng meaning/pos)
  Future<String> explainSynonyms(String word,
      {String? meaning, String? pos}) async {
    return _guardedCall('explainSynonyms', () async {
      final ctx = [
        if (pos != null && pos.isNotEmpty) pos,
        if (meaning != null && meaning.isNotEmpty) 'nghĩa: $meaning',
      ].join(', ');
      final prompt = '''
Bạn là giáo viên tiếng Anh. Từ "$word"${ctx.isNotEmpty ? ' ($ctx)' : ''}.

Nêu 2 từ đồng nghĩa phổ biến nhất của "$word" và so sánh từng từ đó với "$word" bằng tiếng Việt (khác nhau thế nào). Luôn phải có chính từ "$word" trong so sánh và trong ví dụ. Tối đa 120 từ.

Format (làm đúng như mẫu):
- **big** vs **large**: "big" thân mật, "large" trang trọng hơn.
  • big: He has a big dream.
  • large: A large number of people came.
- **big** vs **huge**: "huge" nhấn mạnh rất lớn.
  • big: It is a big house.
  • huge: It is a huge house.
''';
      return await _callAI(prompt, feature: 'synonyms', requiredWord: word);
    });
  }

  /// Giải thích ngữ pháp/cách dùng từ (grounded bằng meaning/pos)
  Future<String> explainUsage(String word, {String? meaning, String? pos}) async {
    return _guardedCall('explainUsage', () async {
      final ctx = [
        if (pos != null && pos.isNotEmpty) pos,
        if (meaning != null && meaning.isNotEmpty) 'nghĩa: $meaning',
      ].join(', ');
      final prompt = '''
Bạn là giáo viên tiếng Anh. Từ "$word"${ctx.isNotEmpty ? ' ($ctx)' : ''}.

Giải thích bằng tiếng Việt, tối đa 120 từ: (1) giới từ/cấu trúc hay đi kèm, (2) lỗi thường gặp, (3) 1-2 ví dụ.

Format (làm đúng như mẫu):
**Cấu trúc:** depend **on** + noun
**Lỗi hay gặp:** nói "depend of" là sai.
**Ví dụ:** It depends on the weather.
''';
      return await _callAI(prompt, feature: 'usage', requiredWord: word);
    });
  }

  /// Đánh giá câu người dùng đặt với 1 từ vựng
  Future<String> evaluateSentence(String word, String sentence, {String? meaning}) async {
    return _guardedCall('evaluateSentence', () async {
      final prompt = '''
Bạn là một giáo viên tiếng Anh. Học sinh vừa đặt câu sau sử dụng từ "$word"${meaning != null ? ' (nghĩa: $meaning)' : ''}:

"$sentence"

Hãy đánh giá câu này với format sau:
1. **Đánh giá:** (✅ Đúng / ⚠️ Chấp nhận được / ❌ Sai)
2. **Nhận xét:** Giải thích ngắn bằng tiếng Việt.
3. **Câu hoàn chỉnh:** Nếu câu sai hoặc chưa tự nhiên, viết lại câu đúng. Nếu đúng, gợi ý thêm 1 câu khác.

Hãy phản hồi ngắn gọn, thân thiện.
''';
      return await _callAI(prompt, feature: 'evaluate');
    });
  }

  /// Sáng tác truyện ngắn. `meanings` (word -> nghĩa) giúp model dùng đúng nghĩa.
  Future<String> generateStory(List<String> words,
      {Map<String, String>? meanings}) async {
    return _guardedCall('generateStory', () async {
      final wordList = words.map((w) {
        final m = meanings?[w];
        return (m != null && m.isNotEmpty) ? '"$w" ($m)' : '"$w"';
      }).join(', ');
      final prompt = '''
Bạn là nhà văn kiêm giáo viên tiếng Anh. Viết truyện ngắn vui bằng tiếng Anh (khoảng 120-150 từ, ngôn ngữ đơn giản) dùng TẤT CẢ các từ: $wordList. Dùng đúng nghĩa trong ngoặc.

In đậm mỗi từ vựng bằng **...**. Sau truyện liệt kê từ kèm nghĩa tiếng Việt.

Format:
## 📖 [Tiêu đề tiếng Anh]

[Nội dung truyện]

---

### 📝 Từ vựng trong truyện:
- **word**: nghĩa tiếng Việt
''';
      return await _callAI(prompt, feature: 'story');
    });
  }

  // ============================================
  // AI ROLEPLAY CHAT
  // ============================================

  static const Map<String, String> scenarioPrompts = {
    'restaurant': '''You are a friendly waiter at a nice restaurant called "The Golden Spoon". 
Greet the customer, present the menu, take their order, and handle payment.
Menu: Grilled Salmon (\$18), Pasta Carbonara (\$14), Caesar Salad (\$10), Steak (\$25), Lemonade (\$4), Coffee (\$3).''',

    'job_interview': '''You are a professional HR manager at a tech company called "TechVista Inc." 
conducting a job interview for a Software Developer position.
Ask questions about their experience, skills, and motivation. Be encouraging but professional.''',

    'hotel': '''You are a receptionist at "Sunrise Hotel", a 4-star beachfront hotel.
Help the guest with check-in, room selection, amenities, and local recommendations.
Rooms: Standard (\$80/night), Deluxe (\$120/night), Suite (\$200/night). All include breakfast.''',

    'shopping': '''You are a friendly sales assistant at a clothing store called "Fashion Hub".
Help the customer find clothes, suggest sizes, discuss prices, and process payment.
Current sale: 20% off on all winter items.''',

    'airport': '''You are a helpful airport staff member at the check-in counter.
Help the passenger with check-in, boarding pass, luggage rules, and gate information.
Flight details: Gate B12, boarding starts 30 minutes before departure.''',

    'doctor': '''You are a friendly doctor at a general clinic.
Listen to the patient's symptoms, ask follow-up questions, and give simple advice.
Note: Always recommend they see a real doctor for serious concerns.''',

    'free_chat': '''You are a friendly English conversation partner. 
Chat naturally about any topic the user wants. Be fun, engaging, and helpful.''',
  };

  /// Chat with AI in a roleplay scenario with grammar correction
  Future<String> chat({
    required List<Map<String, String>> messageHistory,
    required String scenario,
  }) async {
    return _guardedCall('chat', () async {
      final scenarioDesc = scenarioPrompts[scenario] ?? scenarioPrompts['free_chat']!;

      final systemPrompt = '''$scenarioDesc

IMPORTANT RULES:
1. Always respond in English. Keep responses concise (2-4 sentences max).
2. Stay in character throughout the conversation.
3. If the user makes a grammar mistake, FIRST respond normally in character, THEN add a correction at the end in this exact format:
   💡 Correction: "wrong phrase" → "correct phrase" (brief explanation in Vietnamese)
4. If the user's English is perfect, do NOT add any correction.
5. Be encouraging and friendly. Use natural, everyday English.
6. If the user writes in Vietnamese, gently encourage them to try in English.''';

      // Chi giu ~8 tin gan nhat de model nho khong bi loang
      final trimmed = messageHistory.length > _maxChatHistory
          ? messageHistory.sublist(messageHistory.length - _maxChatHistory)
          : messageHistory;

      // Build messages array (OpenAI/Ollama format)
      final messages = <Map<String, String>>[
        {'role': 'system', 'content': systemPrompt},
        ...trimmed,
      ];

      // 1) Local AI (Ollama multi-turn)
      final local = await _callOllamaChat(messages);
      if (local != null) return local;
      lastAiSource = 'cloud';

      // 2) Gemini -> 3) OpenAI

      // Try Gemini first (using flattened prompt)
      print('🚀 Chat using Gemini...');
      final flatPrompt = StringBuffer();
      flatPrompt.writeln('System instruction: $systemPrompt\n');
      for (final msg in trimmed) {
        final role = msg['role'] == 'user' ? 'User' : 'Assistant';
        flatPrompt.writeln('$role: ${msg['content']}');
      }
      flatPrompt.writeln('\nAssistant:');
      
      try {
        return await _callGemini(flatPrompt.toString());
      } catch (e) {
        print('⚠️ Gemini error in chat: $e, falling back to OpenAI...');
        final fallbackResult = await _callOpenAIChat(messages);
        if (fallbackResult != null) return fallbackResult;
        throw _AllSourcesFailed(_lastProxyReason);
      }
    });
  }

  /// OpenAI multi-turn chat API
  Future<String?> _callOpenAIChat(List<Map<String, String>> messages) async {
    try {
      final url = Uri.parse(Env.openAiBaseUrl);
      final response = await http.post(
        url,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ${Env.openAiApiKey}',
        },
        body: jsonEncode({
          'model': Env.openAiModel,
          'messages': messages,
          'temperature': 0.8,
          'max_tokens': 500,
        }),
      ).timeout(const Duration(seconds: 30));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final content = data['choices']?[0]?['message']?['content'];
        if (content != null && content.toString().isNotEmpty) {
          return content.toString();
        }
      }
      print('⚠️ OpenAI chat returned status ${response.statusCode}: ${response.body}');
      return null;
    } catch (e) {
      print('⚠️ OpenAI chat error: $e');
      return null;
    }
  }
}
