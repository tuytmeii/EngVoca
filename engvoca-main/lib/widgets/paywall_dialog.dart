import 'package:flutter/material.dart';
import '../services/subscription_service.dart';
import '../screens/subscription_screen.dart';

/// Paywall Dialog - Hiển thị khi user truy cập tính năng hoặc chủ đề cần gói VIP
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
      return true;
    }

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
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final requiredPlan = SubscriptionService().getRequiredPlan(feature);
    final isPremium = requiredPlan == 'premium';
    final planLabel = isPremium ? 'Premium' : 'Plus';

    final gradientColors = isPremium
        ? const [Color(0xFFF59E0B), Color(0xFFEA580C), Color(0xFFE11D48)]
        : const [Color(0xFF3B82F6), Color(0xFF6366F1), Color(0xFF8B5CF6)];
    final primaryAccent = isPremium ? const Color(0xFFF59E0B) : const Color(0xFF6366F1);

    final featureNames = {
      'roleplay_chat': 'Roleplay Chat với AI',
      'story_generator': 'Tạo truyện thông minh với AI',
      'pronunciation_tips': 'Mẹo phát âm AI',
      'unlimited_ai': 'AI không giới hạn',
      'ad_free': 'Trải nghiệm không quảng cáo',
      'priority_support': 'Hỗ trợ ưu tiên',
      'advanced_stats': 'Thống kê nâng cao',
      'custom_topics': 'Chủ đề tùy chỉnh',
    };

    final isTopicLock = feature.startsWith('topic_');
    final title = customTitle ?? (isTopicLock ? 'Chủ đề gói $planLabel' : 'Mở khóa tính năng $planLabel');
    final message = customMessage ??
        '${featureNames[feature] ?? "Nội dung này"} yêu cầu gói $planLabel trở lên để sử dụng.';

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      backgroundColor: isDark ? const Color(0xFF131B35) : Colors.white,
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Gradient header banner with decorative circles
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: gradientColors,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
            child: Stack(
              children: [
                Positioned(
                  top: -28,
                  right: -24,
                  child: Container(
                    width: 110,
                    height: 110,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withOpacity(0.12),
                    ),
                  ),
                ),
                Positioned(
                  bottom: -24,
                  left: -18,
                  child: Container(
                    width: 76,
                    height: 76,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withOpacity(0.08),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(22, 18, 12, 22),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Container(
                            width: 52,
                            height: 52,
                            decoration: BoxDecoration(
                              color: Colors.white.withOpacity(0.22),
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: Colors.white.withOpacity(0.35)),
                            ),
                            child: Icon(
                              isPremium ? Icons.workspace_premium_rounded : Icons.lock_rounded,
                              color: Colors.white,
                              size: 28,
                            ),
                          ),
                          IconButton(
                            onPressed: () => Navigator.pop(context, false),
                            icon: const Icon(Icons.close_rounded, color: Colors.white),
                            style: IconButton.styleFrom(
                              backgroundColor: Colors.white.withOpacity(0.18),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: Colors.white.withOpacity(0.22),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          '✨ YÊU CẦU GÓI ${planLabel.toUpperCase()}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.7,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        title,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                          height: 1.25,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          Padding(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
            child: Column(
              children: [
                Text(
                  message,
                  style: TextStyle(
                    fontSize: 13.5,
                    color: isDark ? Colors.grey.shade300 : Colors.grey.shade700,
                    height: 1.45,
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 16),
                _benefitCard(
                  isDark: isDark,
                  icon: Icons.menu_book_rounded,
                  accent: const Color(0xFF3B82F6),
                  text: 'Mở khóa toàn bộ chủ đề học tập theo gói $planLabel',
                ),
                const SizedBox(height: 8),
                _benefitCard(
                  isDark: isDark,
                  icon: Icons.auto_awesome_rounded,
                  accent: const Color(0xFF8B5CF6),
                  text: 'Chat Roleplay, Tạo truyện AI & 5+ lượt hỗ trợ thông minh',
                ),
                const SizedBox(height: 8),
                _benefitCard(
                  isDark: isDark,
                  icon: isPremium ? Icons.diamond_rounded : Icons.sync_rounded,
                  accent: const Color(0xFF10B981),
                  text: isPremium
                      ? 'Sử dụng AI không giới hạn lượt mỗi ngày'
                      : 'Đồng bộ xuyên suốt giữa Web và App Mobile',
                ),
                const SizedBox(height: 18),
                Container(
                  width: double.infinity,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: gradientColors),
                    borderRadius: BorderRadius.circular(14),
                    boxShadow: [
                      BoxShadow(
                        color: primaryAccent.withOpacity(0.32),
                        blurRadius: 14,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: ElevatedButton.icon(
                    onPressed: () {
                      Navigator.pop(context, true);
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const SubscriptionScreen(),
                        ),
                      );
                    },
                    icon: const Icon(Icons.rocket_launch_rounded, size: 18),
                    label: const Text(
                      'Xem gói nâng cấp',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.transparent,
                      shadowColor: Colors.transparent,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                TextButton(
                  onPressed: () => Navigator.pop(context, false),
                  child: Text(
                    'Để sau',
                    style: TextStyle(
                      color: isDark ? Colors.grey.shade400 : Colors.grey.shade600,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _benefitCard({
    required bool isDark,
    required IconData icon,
    required Color accent,
    required String text,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF0F172A).withOpacity(0.75) : const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isDark ? Colors.white.withOpacity(0.08) : Colors.grey.shade200,
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(
              color: accent.withOpacity(0.14),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 17, color: accent),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w500,
                color: isDark ? Colors.grey.shade200 : const Color(0xFF334155),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
