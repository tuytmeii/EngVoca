import 'package:flutter/foundation.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart' as auth;

/// Subscription Service - Quản lý gói VIP (Free/Plus/Premium)
class SubscriptionService {
  /// Called after a plan is activated, so caches (e.g. AiService plan cache) can reset.
  static void Function()? onPlanChanged;

  /// Reactive entitlement state for Home, Settings and other UI surfaces.
  final ValueNotifier<String> planNotifier = ValueNotifier<String>(planFree);
  final ValueNotifier<DateTime?> expiryNotifier = ValueNotifier<DateTime?>(null);

  static final SubscriptionService _instance = SubscriptionService._internal();
  factory SubscriptionService() => _instance;
  SubscriptionService._internal();

  final FirebaseFirestore _firestore = FirebaseFirestore.instance;
  final auth.FirebaseAuth _auth = auth.FirebaseAuth.instance;

  /// Ngày hết hạn gói hiện tại (nếu có), được cập nhật mỗi lần gọi
  /// [getCurrentPlan] hoặc [loadUserPlan].
  DateTime? currentPlanExpiresAt;

  String _cachedPlan = planFree;

  /// Gói đã biết gần nhất (không cần đọc Firestore).
  String get cachedPlan => _cachedPlan;

  /// Đọc lại gói + hạn dùng từ Firestore. Trả về gói hiện tại.
  Future<String> loadUserPlan() => getCurrentPlan();

  // ==========================================
  // PLAN CONSTANTS
  // ==========================================

  static const String planFree = 'free';
  static const String planPlus = 'plus';
  static const String planPremium = 'premium';

  /// Plan hierarchy for comparison
  static const Map<String, int> planTier = {
    planFree: 0,
    planPlus: 1,
    planPremium: 2,
  };

  /// Daily AI usage limits per plan
  static const Map<String, int> aiDailyLimits = {
    planFree: 5,
    planPlus: 200,
    planPremium: -1, // Unlimited
  };

  /// Features gated by plan
  static const Map<String, String> featureRequirements = {
    'roleplay_chat': planPlus,       // Roleplay Chat requires Plus+
    'story_generator': planPlus,      // Story Generator requires Plus+
    'grammar_analysis': planFree,     // Available to all
    'word_definition': planFree,      // Available to all
    'example_sentences': planFree,    // Available to all
    'pronunciation_tips': planPlus,   // Plus+
    'unlimited_ai': planPremium,      // Unlimited AI requires Premium
    'ad_free': planPlus,              // Ad-free requires Plus+
    'priority_support': planPremium,  // Priority support requires Premium
    'advanced_stats': planPlus,       // Advanced stats requires Plus+
    'custom_topics': planPremium,     // Custom topics requires Premium
  };

  static String normalizePlan(String? raw) {
    final value = (raw ?? planFree).trim().toLowerCase();
    return planTier.containsKey(value) ? value : planFree;
  }

  String get effectivePlan => planNotifier.value;
  DateTime? get effectiveExpiry => expiryNotifier.value;


  /// Get current user's plan
  Future<String> getCurrentPlan() async {
    final user = _auth.currentUser;
    if (user == null) {
      currentPlanExpiresAt = null;
      _cachedPlan = planFree;
      planNotifier.value = planFree;
      expiryNotifier.value = null;
      return planFree;
    }

    try {
      final doc = await _firestore.collection('users').doc(user.uid).get();
      if (!doc.exists) {
        currentPlanExpiresAt = null;
        _cachedPlan = planFree;
        planNotifier.value = planFree;
        expiryNotifier.value = null;
        return planFree;
      }

      final data = doc.data()!;
      final rawPlan = data['plan'] as String? ?? planFree;
      final plan = normalizePlan(rawPlan);
      final expiresAt = data['planExpiresAt'];

      DateTime? expiry;
      if (expiresAt is Timestamp) {
        expiry = expiresAt.toDate();
      } else if (expiresAt is String) {
        expiry = DateTime.tryParse(expiresAt);
      } else if (expiresAt is DateTime) {
        expiry = expiresAt;
      }

      // Gói đã hết hạn: hiển thị là Free.
      // KHÔNG ghi plan từ client nữa — Firestore rules chặn việc này.
      // Server (IPN/admin) là bên duy nhất được đổi plan.
      if (plan != planFree && expiry != null && expiry.isBefore(DateTime.now())) {
        currentPlanExpiresAt = expiry;
        _cachedPlan = planFree;
        planNotifier.value = planFree;
        expiryNotifier.value = expiry;
        return planFree;
      }

      currentPlanExpiresAt = plan == planFree ? null : expiry;
      _cachedPlan = plan;
      planNotifier.value = plan;
      expiryNotifier.value = currentPlanExpiresAt;
      return plan;
    } catch (e) {
      print('SubscriptionService: Error getting plan: $e');
      planNotifier.value = _cachedPlan;
      expiryNotifier.value = currentPlanExpiresAt;
      return _cachedPlan;
    }
  }

  bool canAccessTopic(String requiredPlan, [String? userPlan]) {
    final rawRequired = requiredPlan.trim().toLowerCase();
    if (!planTier.containsKey(rawRequired)) return false;
    final required = rawRequired;
    final current = normalizePlan(userPlan ?? effectivePlan);
    return (planTier[current] ?? 0) >= (planTier[required] ?? 0);
  }

  String topicPlanLabel(String requiredPlan) {
    switch (requiredPlan.trim().toLowerCase()) {
      case planPremium: return 'Premium';
      case planPlus: return 'Plus';
      case planFree: return 'Free';
      default: return 'gói hợp lệ';
    }
  }

  /// Check if user has Plus plan or higher
  bool isPlus(String plan) {
    final normalized = normalizePlan(plan);
    return (planTier[normalized] ?? 0) >= planTier[planPlus]!;
  }

  /// Check if user has Premium plan
  bool isPremium(String plan) {
    return plan == planPremium;
  }

  /// Check if user can access a specific feature
  bool canAccessFeature(String feature, String userPlan) {
    final requiredPlan = featureRequirements[feature];
    if (requiredPlan == null) return true; // Unknown feature = allow

    final userTier = planTier[userPlan] ?? 0;
    final requiredTier = planTier[requiredPlan] ?? 0;

    return userTier >= requiredTier;
  }

  /// Get the required plan name for a feature (for paywall display)
  String getRequiredPlan(String feature) {
    if (feature.startsWith('topic_')) {
      final raw = feature.substring(6).trim().toLowerCase();
      if (planTier.containsKey(raw)) return raw;
    }
    return featureRequirements[feature] ?? planFree;
  }

  static final Map<String, int> _dynamicAiLimits = {};
  static DateTime? _dynamicLimitsLoadedAt;

  String _vietnamDayKey() {
    final vn = DateTime.now().toUtc().add(const Duration(hours: 7));
    return vn.toIso8601String().substring(0, 10);
  }

  int? _extractAiLimit(Map<String, dynamic>? data) {
    if (data == null) return null;
    final raw = data['aiCallsPerDay'] ??
        data['maxAiCallsPerDay'] ??
        (data['limitations'] is Map ? (data['limitations'] as Map)['aiCallsPerDay'] : null) ??
        (data['limitations'] is Map ? (data['limitations'] as Map)['maxAiCallsPerDay'] : null);
    if (raw is num) return raw.toInt();
    if (raw is String) return int.tryParse(raw);
    return null;
  }

  void invalidatePlanCache() {
    _dynamicAiLimits.clear();
    _dynamicLimitsLoadedAt = null;
  }

  /// Fetch all plan AI limits from Firestore `plans` (synced with Admin panel)
  Future<Map<String, int>> getAllAiDailyLimits({bool forceRefresh = false}) async {
    final now = DateTime.now();
    if (!forceRefresh &&
        _dynamicAiLimits.length >= 3 &&
        _dynamicLimitsLoadedAt != null &&
        now.difference(_dynamicLimitsLoadedAt!).inSeconds < 15) {
      return Map<String, int>.from(_dynamicAiLimits);
    }
    try {
      final snapshot = await _firestore.collection('plans').get();
      for (final doc in snapshot.docs) {
        final parsed = _extractAiLimit(doc.data());
        if (parsed != null) {
          _dynamicAiLimits[normalizePlan(doc.id)] = parsed;
        }
      }
      _dynamicLimitsLoadedAt = now;
    } catch (_) {}
    return {
      planFree: _dynamicAiLimits[planFree] ?? aiDailyLimits[planFree]!,
      planPlus: _dynamicAiLimits[planPlus] ?? aiDailyLimits[planPlus]!,
      planPremium: _dynamicAiLimits[planPremium] ?? aiDailyLimits[planPremium]!,
    };
  }

  /// Fetch dynamic AI daily limit from Firestore `plans` (synced with Admin panel)
  Future<int> getAiDailyLimit(String userPlan, {bool forceRefresh = false}) async {
    final normalized = normalizePlan(userPlan);
    final limits = await getAllAiDailyLimits(forceRefresh: forceRefresh);
    return limits[normalized] ?? aiDailyLimits[normalized] ?? aiDailyLimits[planFree]!;
  }

  /// Get remaining AI calls for today
  Future<int> getRemainingAiCalls(String userPlan) async {
    final limit = await getAiDailyLimit(userPlan);
    if (limit == -1) return 999; // Unlimited

    final user = _auth.currentUser;
    if (user == null) return 0;

    try {
      final today = _vietnamDayKey();
      final doc = await _firestore
          .collection('users')
          .doc(user.uid)
          .collection('aiUsage')
          .doc(today)
          .get();

      final usedToday = doc.exists ? (doc.data()?['count'] as int? ?? 0) : 0;
      return (limit - usedToday).clamp(0, limit);
    } catch (e) {
      print('SubscriptionService: Error getting AI usage: $e');
      return limit; // On error, allow usage
    }
  }

  /// Increment AI usage count for today
  Future<bool> incrementAiUsage(String userPlan) async {
    final limit = await getAiDailyLimit(userPlan);
    final remaining = await getRemainingAiCalls(userPlan);
    if (remaining <= 0 && limit != -1) {
      return false; // Limit reached
    }

    final user = _auth.currentUser;
    if (user == null) return false;

    try {
      final today = _vietnamDayKey();
      await _firestore
          .collection('users')
          .doc(user.uid)
          .collection('aiUsage')
          .doc(today)
          .set({
        'count': FieldValue.increment(1),
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
      return true;
    } catch (e) {
      print('SubscriptionService: Error incrementing AI usage: $e');
      return true; // On error, allow
    }
  }

  // ==========================================
  // PLAN MANAGEMENT
  // ==========================================

  /// Get all available plans from Firestore
  Future<List<Map<String, dynamic>>> getAvailablePlans() async {
    try {
      final snapshot = await _firestore
          .collection('plans')
          .where('isActive', isEqualTo: true)
          .orderBy('price')
          .get();

      final plans = snapshot.docs.map((doc) {
        final data = doc.data();
        data['id'] = doc.id;
        final parsed = _extractAiLimit(data);
        if (parsed != null) {
          _dynamicAiLimits[normalizePlan(doc.id)] = parsed;
        }
        return data;
      }).toList();
      _dynamicLimitsLoadedAt = DateTime.now();
      return plans;
    } catch (e) {
      print('SubscriptionService: Error fetching plans: $e');
      // Return default plans if Firestore fails
      return _defaultPlans;
    }
  }

  /// KHONG dung nua.
  ///
  /// Truoc day client tu ghi `plan` / `planExpiresAt` sau khi "thanh toan",
  /// nghia la ai cung tu len VIP duoc. Nay Firestore rules chan viec ghi
  /// cac field do tu client, va quyen cap VIP chi thuoc ve backend
  /// (API /api/payments/vnpay/ipn sau khi VNPay xac nhan).
  ///
  /// Goi ham nay se luon that bai -> giu lai chi de khong vo cho code cu.
  @Deprecated('VIP chi duoc cap boi backend qua IPN VNPay')
  Future<bool> activatePlan({
    required String planId,
    required int durationMonths,
    required int amountPaid,
    required String paymentMethod,
    required String transactionId,
  }) async {
    print(
      'SubscriptionService.activatePlan() da bi vo hieu hoa: '
      'quyen cap VIP chi thuoc ve backend.',
    );
    return false;
  }

  /// Get plan details by ID
  Future<Map<String, dynamic>?> getPlanDetails(String planId) async {
    try {
      final doc = await _firestore.collection('plans').doc(planId).get();
      if (!doc.exists) return null;
      final data = doc.data()!;
      data['id'] = doc.id;
      return data;
    } catch (e) {
      print('SubscriptionService: Error getting plan details: $e');
      return null;
    }
  }

  /// Get user's payment history
  Future<List<Map<String, dynamic>>> getPaymentHistory() async {
    final user = _auth.currentUser;
    if (user == null) return [];

    try {
      final snapshot = await _firestore
          .collection('payments')
          .where('userId', isEqualTo: user.uid)
          .orderBy('createdAt', descending: true)
          .limit(20)
          .get();

      final plans = snapshot.docs.map((doc) {
        final data = doc.data();
        data['id'] = doc.id;
        final parsed = _extractAiLimit(data);
        if (parsed != null) {
          _dynamicAiLimits[normalizePlan(doc.id)] = parsed;
        }
        return data;
      }).toList();
      _dynamicLimitsLoadedAt = DateTime.now();
      return plans;
    } catch (e) {
      print('SubscriptionService: Error getting payment history: $e');
      return [];
    }
  }

  // ==========================================
  // PRIVATE HELPERS
  // ==========================================

  /// Default plan definitions (fallback when Firestore is unavailable)
  static final List<Map<String, dynamic>> _defaultPlans = [
    {
      'id': planFree,
      'name': 'Free',
      'nameVi': 'Miễn phí',
      'price': 0,
      'currency': 'VND',
      'duration': 'forever',
      'features': [
        'Học từ vựng cơ bản',
        'SRS ôn tập thông minh',
        '5 lượt AI/ngày',
        'Flashcard cơ bản',
      ],
      'limitations': {
        'aiCallsPerDay': 5,
        'topicsAccess': 'basic',
        'hasAds': true,
      },
    },
    {
      'id': planPlus,
      'name': 'Plus',
      'nameVi': 'Plus',
      'price': 49000,
      'currency': 'VND',
      'duration': 'monthly',
      'features': [
        'Tất cả tính năng Free',
        '200 lượt AI/ngày',
        'Roleplay Chat',
        'Story Generator',
        'Không quảng cáo',
        'Thống kê nâng cao',
      ],
      'limitations': {
        'aiCallsPerDay': 200,
        'maxAiCallsPerDay': 200,
        'topicsAccess': 'all',
        'hasAds': false,
      },
    },
    {
      'id': planPremium,
      'name': 'Premium',
      'nameVi': 'Premium',
      'price': 99000,
      'currency': 'VND',
      'duration': 'monthly',
      'features': [
        'Tất cả tính năng Plus',
        'AI không giới hạn',
        'Chủ đề tùy chỉnh',
        'Hỗ trợ ưu tiên',
        'Tính năng mới sớm nhất',
      ],
      'limitations': {
        'aiCallsPerDay': -1,
        'topicsAccess': 'all',
        'hasAds': false,
      },
    },
  ];
}

