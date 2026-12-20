import 'dart:async';
import 'package:flutter/material.dart';
import '../screens/subscription_screen.dart';
import '../services/app_navigator.dart';
import '../services/subscription_service.dart';

/// Tính thời điểm reset quota tiếp theo: 00:00 giờ Việt Nam (UTC+7).
/// Dùng UTC + offset cố định nên không phụ thuộc múi giờ của thiết bị.
DateTime nextQuotaResetVn([DateTime? nowUtc]) {
  final now = (nowUtc ?? DateTime.now()).toUtc();
  final vnNow = now.add(const Duration(hours: 7));
  final vnMidnightNext = DateTime.utc(vnNow.year, vnNow.month, vnNow.day)
      .add(const Duration(days: 1));
  return vnMidnightNext.subtract(const Duration(hours: 7));
}

/// Dialog hiển thị khi người dùng hết lượt AI trong ngày.
class QuotaDialog extends StatefulWidget {
  final String plan; // free | plus | premium
  final int limit;
  final int used;

  const QuotaDialog({
    super.key,
    required this.plan,
    required this.limit,
    this.used = 0,
  });

  static bool _showing = false;

  /// Hiện dialog (chống hiện chồng nhiều lần) bằng navigatorKey toàn cục.
  static Future<void> show({
    required String plan,
    required int limit,
    int used = 0,
  }) async {
    if (_showing) return;
    final ctx = appNavigatorKey.currentContext;
    if (ctx == null) return;
    _showing = true;
    try {
      await showDialog<void>(
        context: ctx,
        builder: (_) => QuotaDialog(plan: plan, limit: limit, used: used),
      );
    } finally {
      _showing = false;
    }
  }

  @override
  State<QuotaDialog> createState() => _QuotaDialogState();
}

class _QuotaDialogState extends State<QuotaDialog> {
  Timer? _timer;
  late Duration _remaining;
  int _plusLimit = 200;
  int _premiumLimit = -1;

  @override
  void initState() {
    super.initState();
    _tick();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    _loadPlanLimits();
  }

  Future<void> _loadPlanLimits() async {
    final limits = await SubscriptionService().getAllAiDailyLimits(forceRefresh: true);
    if (!mounted) return;
    setState(() {
      _plusLimit = limits[SubscriptionService.planPlus] ?? 200;
      _premiumLimit = limits[SubscriptionService.planPremium] ?? -1;
    });
  }

  void _tick() {
    final left = nextQuotaResetVn().difference(DateTime.now().toUtc());
    if (!mounted) return;
    setState(() => _remaining = left.isNegative ? Duration.zero : left);
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  String _two(int n) => n.toString().padLeft(2, '0');

  String get _countdown =>
      '${_two(_remaining.inHours)}:${_two(_remaining.inMinutes % 60)}:${_two(_remaining.inSeconds % 60)}';

  String get _planName =>
      widget.plan == 'plus' ? 'Plus' : widget.plan == 'premium' ? 'Premium' : 'Free';

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isFree = widget.plan == 'free';
    const gradientColors = [Color(0xFF6366F1), Color(0xFF8B5CF6), Color(0xFFEC4899)];

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      backgroundColor: isDark ? const Color(0xFF131B35) : Colors.white,
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: gradientColors,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
            child: Stack(
              children: [
                Positioned(
                  top: -24,
                  right: -20,
                  child: Container(
                    width: 104,
                    height: 104,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withOpacity(0.12),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(22, 18, 12, 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Container(
                            width: 50,
                            height: 50,
                            decoration: BoxDecoration(
                              color: Colors.white.withOpacity(0.22),
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: Colors.white.withOpacity(0.35)),
                            ),
                            child: const Icon(Icons.bolt_rounded, color: Colors.amberAccent, size: 28),
                          ),
                          IconButton(
                            onPressed: () => Navigator.pop(context),
                            icon: const Icon(Icons.close_rounded, color: Colors.white),
                            style: IconButton.styleFrom(
                              backgroundColor: Colors.white.withOpacity(0.18),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: Colors.white.withOpacity(0.2),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          'GÓI ${_planName.toUpperCase()} · ${widget.used}/${widget.limit} LƯỢT',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.6,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Bạn đã hết lượt AI hôm nay',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 19.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          Padding(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
            child: Column(
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 14),
                  decoration: BoxDecoration(
                    color: isDark ? const Color(0xFF0F172A) : const Color(0xFFF5F3FF),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: const Color(0xFF8B5CF6).withOpacity(0.25),
                    ),
                  ),
                  child: Column(
                    children: [
                      Text(
                        'Làm mới lượt AI lúc 00:00 (giờ Việt Nam)',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: isDark ? Colors.grey.shade300 : Colors.grey.shade700,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Còn $_countdown',
                        style: const TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF8B5CF6),
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  isFree
                      ? 'Nâng cấp VIP để mở khóa Chat AI, Tạo truyện & tăng lượt AI: Plus ${_plusLimit == -1 ? 'không giới hạn' : '$_plusLimit lượt/ngày'}, Premium ${_premiumLimit == -1 ? 'không giới hạn' : '$_premiumLimit lượt/ngày'}.'
                      : 'Nâng cấp lên Premium để dùng AI ${_premiumLimit == -1 ? 'không giới hạn' : '$_premiumLimit lượt/ngày'}.',
                  style: TextStyle(
                    fontSize: 13.5,
                    color: isDark ? Colors.grey.shade300 : Colors.grey.shade700,
                    height: 1.45,
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 18),
                Container(
                  width: double.infinity,
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(colors: [Color(0xFF3B82F6), Color(0xFF8B5CF6)]),
                    borderRadius: BorderRadius.circular(14),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF6366F1).withOpacity(0.32),
                        blurRadius: 14,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: ElevatedButton.icon(
                    onPressed: () {
                      Navigator.pop(context);
                      appNavigatorKey.currentState?.push(
                        MaterialPageRoute(builder: (_) => const SubscriptionScreen()),
                      );
                    },
                    icon: const Icon(Icons.workspace_premium_rounded, size: 19),
                    label: const Text(
                      'Nâng cấp VIP ngay',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.transparent,
                      shadowColor: Colors.transparent,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                  ),
                ),
                const SizedBox(height: 4),
                TextButton(
                  onPressed: () => Navigator.pop(context),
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
}
