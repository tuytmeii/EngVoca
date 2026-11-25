import 'package:flutter/material.dart';
import '../services/subscription_service.dart';
import '../screens/subscription_screen.dart';

/// Paywall Dialog - Hiển thị khi user truy cập tính năng cần gói VIP
class PaywallDialog extends StatelessWidget {
  final String feature;
  final String? customTitle;
  final String? customMessage;

  const PaywallDialog({
    super.key,
    required this.feature,
    this.customTitle,
    this.customMessage,
  });

  /// Show paywall dialog - returns true if user navigated to subscription
  static Future<bool> show(
    BuildContext context, {
    required String feature,
    String? customTitle,
    String? customMessage,
  }) async {
    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => PaywallDialog(
        feature: feature,
        customTitle: customTitle,
        customMessage: customMessage,
      ),
    );
    return result ?? false;
  }

  /// Check if feature is accessible, show paywall if not
  /// Returns true if feature is accessible (user has required plan)
  static Future<bool> checkAccess(
    BuildContext context, {
    required String feature,
    required String userPlan,
    String? customTitle,
    String? customMessage,
  }) async {
    final service = SubscriptionService();
    if (service.canAccessFeature(feature, userPlan)) {
      return true; // Access granted
    }

    // Show paywall
    await show(
      context,
      feature: feature,
      customTitle: customTitle,
      customMessage: customMessage,
    );
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final requiredPlan = SubscriptionService().getRequiredPlan(feature);
    final planNames = {'plus': 'Plus', 'premium': 'Premium'};
    final planColors = {'plus': Colors.blue, 'premium': Colors.amber.shade700};
    final planIcons = {'plus': Icons.star, 'premium': Icons.diamond};

    final featureNames = {
      'roleplay_chat': 'Roleplay Chat',
      'story_generator': 'Story Generator',
      'pronunciation_tips': 'Mẹo phát âm AI',
      'unlimited_ai': 'AI không giới hạn',
      'ad_free': 'Không quảng cáo',
      'priority_support': 'Hỗ trợ ưu tiên',
      'advanced_stats': 'Thống kê nâng cao',
      'custom_topics': 'Chủ đề tùy chỉnh',
    };

    final title = customTitle ?? 'Tính năng VIP 👑';
    final message = customMessage ??
        '${featureNames[feature] ?? feature} yêu cầu gói ${planNames[requiredPlan] ?? requiredPlan} trở lên.';

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Crown icon
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    planColors[requiredPlan] ?? Colors.blue,
                    (planColors[requiredPlan] ?? Colors.blue).withOpacity(0.6),
                  ],
                ),
                shape: BoxShape.circle,
              ),
              child: Icon(
                planIcons[requiredPlan] ?? Icons.lock,
                color: Colors.white,
                size: 36,
              ),
            ),

            const SizedBox(height: 16),

            // Title
            Text(
              title,
              style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
              ),
              textAlign: TextAlign.center,
            ),

            const SizedBox(height: 12),

            // Message
            Text(
              message,
              style: TextStyle(
                fontSize: 15,
                color: Colors.grey.shade600,
                height: 1.4,
              ),
              textAlign: TextAlign.center,
            ),

            const SizedBox(height: 8),

            // Benefits preview
            Container(
              margin: const EdgeInsets.symmetric(vertical: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: (planColors[requiredPlan] ?? Colors.blue).withOpacity(0.08),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                children: [
                  _benefitRow('✨', 'Mở khóa tất cả tính năng AI'),
                  _benefitRow('📚', 'Truy cập toàn bộ chủ đề'),
                  _benefitRow('🚫', 'Không quảng cáo'),
                  if (requiredPlan == 'premium')
                    _benefitRow('💎', 'AI không giới hạn'),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // Upgrade button
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () {
                  Navigator.pop(context, true);
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const SubscriptionScreen(),
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: planColors[requiredPlan] ?? Colors.blue,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text(
                  'Xem gói nâng cấp',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                ),
              ),
            ),

            const SizedBox(height: 8),

            // Close button
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(
                'Để sau',
                style: TextStyle(color: Colors.grey.shade500),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _benefitRow(String emoji, String text) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Text(emoji, style: const TextStyle(fontSize: 16)),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }
}

