import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart' as auth;

/// Subscription Service - Quản lý gói VIP (Free/Plus/Premium)
class SubscriptionService {
  static final SubscriptionService _instance = SubscriptionService._internal();
  factory SubscriptionService() => _instance;
  SubscriptionService._internal();

  final FirebaseFirestore _firestore = FirebaseFirestore.instance;
  final auth.FirebaseAuth _auth = auth.FirebaseAuth.instance;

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
    planPlus: 30,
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

  // ==========================================
  // PLAN QUERIES
  // ==========================================

  /// Get current user's plan
  Future<String> getCurrentPlan() async {
    final user = _auth.currentUser;
    if (user == null) return planFree;

    try {
      final doc = await _firestore.collection('users').doc(user.uid).get();
      if (!doc.exists) return planFree;

      final data = doc.data()!;
      final plan = data['plan'] as String? ?? planFree;
      final expiresAt = data['planExpiresAt'];

      // Check if plan has expired
      if (plan != planFree && expiresAt != null) {
        DateTime? expiry;
        if (expiresAt is Timestamp) {
          expiry = expiresAt.toDate();
        } else if (expiresAt is String) {
          expiry = DateTime.tryParse(expiresAt);
        }

        if (expiry != null && expiry.isBefore(DateTime.now())) {
          // Plan expired — downgrade to free
          await _downgradeToFree(user.uid);
          return planFree;
        }
      }

      return plan;
    } catch (e) {
      print('SubscriptionService: Error getting plan: $e');
      return planFree;
    }
  }

  /// Check if user has Plus plan or higher
  bool isPlus(String plan) {
    return (planTier[plan] ?? 0) >= planTier[planPlus]!;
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
    return featureRequirements[feature] ?? planFree;
  }

  /// Get remaining AI calls for today
  Future<int> getRemainingAiCalls(String userPlan) async {
    final limit = aiDailyLimits[userPlan] ?? aiDailyLimits[planFree]!;
    if (limit == -1) return 999; // Unlimited

    final user = _auth.currentUser;
    if (user == null) return 0;

    try {
      final today = DateTime.now().toIso8601String().substring(0, 10);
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
    final remaining = await getRemainingAiCalls(userPlan);
    if (remaining <= 0 && aiDailyLimits[userPlan] != -1) {
      return false; // Limit reached
    }

    final user = _auth.currentUser;
    if (user == null) return false;

    try {
      final today = DateTime.now().toIso8601String().substring(0, 10);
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

      return snapshot.docs.map((doc) => {
        final data = doc.data();
        data['id'] = doc.id;
        return data;
      }).toList();
    } catch (e) {
      print('SubscriptionService: Error fetching plans: $e');
      // Return default plans if Firestore fails
      return _defaultPlans;
    }
  }

  /// Activate a plan after successful payment
  Future<bool> activatePlan({
    required String planId,
    required int durationMonths,
    required int amountPaid,
    required String paymentMethod,
    required String transactionId,
  }) async {
    final user = _auth.currentUser;
    if (user == null) return false;

    try {
      final now = DateTime.now();
      final expiresAt = DateTime(now.year, now.month + durationMonths, now.day);

      // Update user document
      await _firestore.collection('users').doc(user.uid).update({
        'plan': planId,
        'planStartedAt': Timestamp.fromDate(now),
        'planExpiresAt': Timestamp.fromDate(expiresAt),
        'totalSpent': FieldValue.increment(amountPaid),
        'lastChangeSource': 'mobile',
        'lastSyncedAt': FieldValue.serverTimestamp(),
      });

      // Record payment
      await _firestore.collection('payments').add({
        'userId': user.uid,
        'userEmail': user.email,
        'planId': planId,
        'amount': amountPaid,
        'currency': 'VND',
        'paymentMethod': paymentMethod,
        'transactionId': transactionId,
        'status': 'completed',
        'createdAt': FieldValue.serverTimestamp(),
        'expiresAt': Timestamp.fromDate(expiresAt),
        'metadata': {
          'durationMonths': durationMonths,
          'platform': 'mobile',
        },
      });

      return true;
    } catch (e) {
      print('SubscriptionService: Error activating plan: $e');
      return false;
    }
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

      return snapshot.docs.map((doc) {
        final data = doc.data();
        data['id'] = doc.id;
        return data;
      }).toList();
    } catch (e) {
      print('SubscriptionService: Error getting payment history: $e');
      return [];
    }
  }

  // ==========================================
  // PRIVATE HELPERS
  // ==========================================

  /// Downgrade user to free plan (when plan expires)
  Future<void> _downgradeToFree(String userId) async {
    try {
      await _firestore.collection('users').doc(userId).update({
        'plan': planFree,
        'planExpiresAt': null,
        'lastChangeSource': 'system',
        'lastSyncedAt': FieldValue.serverTimestamp(),
      });
    } catch (e) {
      print('SubscriptionService: Error downgrading to free: $e');
    }
  }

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
        '30 lượt AI/ngày',
        'Roleplay Chat',
        'Story Generator',
        'Không quảng cáo',
        'Thống kê nâng cao',
      ],
      'limitations': {
        'aiCallsPerDay': 30,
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

