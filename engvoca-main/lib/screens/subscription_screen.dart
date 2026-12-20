import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../services/payment_service.dart';
import '../services/subscription_service.dart';
import '../theme/app_theme.dart';
import '../theme/theme_extensions.dart';
import '../widgets/common/app_card.dart';
import 'payment_result_screen.dart';
import 'vnpay_webview_screen.dart';

class SubscriptionScreen extends StatefulWidget {
  const SubscriptionScreen({super.key});

  @override
  State<SubscriptionScreen> createState() => _SubscriptionScreenState();
}

class _SubscriptionScreenState extends State<SubscriptionScreen> {
  final _subscriptionService = SubscriptionService();
  final _paymentService = PaymentService();

  String _currentPlan = 'free';
  DateTime? _expiresAt;
  List<Map<String, dynamic>> _plans = [];
  bool _isLoading = true;
  bool _isProcessing = false;
  String? _processingPlanId;

  /// Kỳ hạn đang chọn cho từng gói: planId -> số tháng (1 hoặc 12)
  final Map<String, int> _monthsByPlan = {};

  @override
  void initState() {
    super.initState();
    _loadData();
    _loadPendingOrder();
  }

  Future<void> _loadPendingOrder() async {
    final prefs = await SharedPreferences.getInstance();
    final orderId = prefs.getString('pending_payment_order_id');
    final planId = prefs.getString('pending_payment_plan_id');
    final months = prefs.getInt('pending_payment_months');
    if (!mounted || orderId == null || planId == null || months == null) return;

    final shouldCheck = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Giao dịch chưa hoàn tất'),
        content: const Text('Bạn có một giao dịch đang chờ xác nhận. Kiểm tra trạng thái ngay?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Để sau')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Kiểm tra')),
        ],
      ),
    );
    if (shouldCheck != true || !mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => PaymentResultScreen(orderId: orderId, planId: planId, months: months),
      ),
    );
    await prefs.remove('pending_payment_order_id');
    await prefs.remove('pending_payment_plan_id');
    await prefs.remove('pending_payment_months');
    if (mounted) _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _isLoading = true);
    try {
      final currentPlan = await _subscriptionService.getCurrentPlan();
      final plans = await _subscriptionService.getAvailablePlans();
      // Nạp lại thông tin cá nhân để có ngày hết hạn
      await _subscriptionService.loadUserPlan();

      if (!mounted) return;
      setState(() {
        _currentPlan = currentPlan;
        _expiresAt = _subscriptionService.currentPlanExpiresAt;
        _plans = plans;
        for (final p in plans) {
          final id = p['id'] as String? ?? '';
          _monthsByPlan.putIfAbsent(id, () => 1);
        }
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _isLoading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Lỗi tải dữ liệu: $e')),
      );
    }
  }

  int _monthlyPrice(Map<String, dynamic> plan) {
    final raw = plan['price'];
    if (raw is int) return raw;
    if (raw is num) return raw.toInt();
    return 0;
  }

  int _yearlyPrice(Map<String, dynamic> plan) {
    final raw = plan['priceYearly'];
    if (raw is num && raw > 0) return raw.toInt();
    // Mặc định: trả 10 tháng
    return _monthlyPrice(plan) * 10;
  }

  int _priceFor(Map<String, dynamic> plan, int months) {
    if (months == 12) return _yearlyPrice(plan);
    return _monthlyPrice(plan);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: const Color(0xFFF8F7FF),
      appBar: AppBar(
        title: const Text('Gói thành viên'),
        centerTitle: true,
        elevation: 0,
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadData,
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    if (_currentPlan == SubscriptionService.planFree) ...[
                      _buildUpgradeHero(context),
                      const SizedBox(height: 14),
                      _buildBenefitsPreview(context),
                      const SizedBox(height: 18),
                    ],
                    _buildCurrentPlanBanner(context),
                    const SizedBox(height: 18),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: Text(
                        'Chọn gói phù hợp với cách bạn học',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w800,
                          color: context.textPrimary,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    ..._plans.map((plan) => _buildPlanCard(plan, context)),
                    const SizedBox(height: 8),
                    _buildFaq(context),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildUpgradeHero(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(20, 18, 16, 18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF6C63FF), Color(0xFF9B7CFF)],
        ),
        borderRadius: BorderRadius.circular(24),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Nâng cấp tài khoản', style: TextStyle(color: Colors.white.withOpacity(0.86), fontSize: 14)),
                const SizedBox(height: 4),
                const Text(
                  'Mở khóa toàn bộ\ntính năng cao cấp',
                  style: TextStyle(color: Colors.white, fontSize: 21, height: 1.15, fontWeight: FontWeight.w800),
                ),
              ],
            ),
          ),
          const Icon(Icons.workspace_premium_rounded, color: Colors.white, size: 64),
        ],
      ),
    );
  }

  Widget _buildBenefitsPreview(BuildContext context) {
    const benefits = ['Story Generator', 'Không quảng cáo', 'Thống kê nâng cao'];
    return AppCard(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
      borderRadius: 20,
      child: Column(
        children: benefits.map((text) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 5),
          child: Row(
            children: [
              const Icon(Icons.check_circle_rounded, color: AppTheme.greenLevel, size: 20),
              const SizedBox(width: 10),
              Text(text, style: TextStyle(color: context.textPrimary, fontWeight: FontWeight.w600)),
            ],
          ),
        )).toList(),
      ),
    );
  }
  Widget _buildCurrentPlanBanner(BuildContext context) {
    final theme = Theme.of(context);
    final planNames = {'free': 'Free', 'plus': 'Plus', 'premium': 'Premium'};
    final planColors = {
      'free': Colors.grey,
      'plus': Colors.blue,
      'premium': Colors.amber,
    };
    final color = planColors[_currentPlan] ?? AppTheme.primary;

    if (_currentPlan == SubscriptionService.planFree) return const SizedBox.shrink();

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 18),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [color.withOpacity(0.95), color.withOpacity(0.62)],
        ),
        borderRadius: BorderRadius.circular(24),
        boxShadow: [
          BoxShadow(color: color.withOpacity(0.22), blurRadius: 20, offset: const Offset(0, 10)),
        ],
      ),
      child: Column(
        children: [
          Icon(
            _currentPlan == 'premium'
                ? Icons.diamond
                : _currentPlan == 'plus'
                    ? Icons.star
                    : Icons.person,
            color: Colors.white,
            size: 36,
          ),
          const SizedBox(height: 8),
          Text(
            'Gói hiện tại: ${planNames[_currentPlan] ?? _currentPlan}',
            style: theme.textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.bold,
            ),
          ),
          if (_expiresAt != null) ...[
            const SizedBox(height: 4),
            Text(
              'Hết hạn ngày ${_formatDate(_expiresAt!)}',
              style: theme.textTheme.bodySmall?.copyWith(color: Colors.white),
            ),
          ] else if (_currentPlan != 'free') ...[
            const SizedBox(height: 4),
            Text(
              'Cảm ơn bạn đã ủng hộ EngVoca 💜',
              style: theme.textTheme.bodySmall?.copyWith(color: Colors.white),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildPlanCard(Map<String, dynamic> plan, BuildContext context) {
    final theme = Theme.of(context);
    final planId = plan['id'] as String? ?? '';
    final isCurrent = planId == _currentPlan;
    final tier = SubscriptionService.planTier[planId] ?? 0;
    final currentTier = SubscriptionService.planTier[_currentPlan] ?? 0;
    final canUpgrade = tier > currentTier;
    final canRenew = tier == currentTier && planId != 'free';

    if (planId == 'free') {
      final rawLimit = plan['aiCallsPerDay'] ??
          plan['maxAiCallsPerDay'] ??
          (plan['limitations'] is Map ? (plan['limitations'] as Map)['maxAiCallsPerDay'] : null) ??
          (plan['limitations'] is Map ? (plan['limitations'] as Map)['aiCallsPerDay'] : null) ??
          5;
      final freeLimit = rawLimit is num ? rawLimit.toInt() : int.tryParse(rawLimit.toString()) ?? 5;
      final freeQuotaLabel = freeLimit == -1 ? 'AI không giới hạn' : '$freeLimit lượt AI/ngày';
      // Gói Free không bán -> chỉ hiển thị gọn
      return AppCard(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        borderRadius: 18,
        child: Row(
          children: [
            Icon(Icons.person_outline, color: Colors.grey.shade600),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                'Free — $freeQuotaLabel',
                style: theme.textTheme.bodyMedium,
              ),
            ),
            if (isCurrent)
              Text(
                'Đang dùng',
                style: TextStyle(
                  fontSize: 12,
                  color: Colors.grey.shade600,
                  fontWeight: FontWeight.w600,
                ),
              ),
          ],
        ),
      );
    }

    final features = (plan['features'] as List?)?.cast<String>() ?? [];
    final months = _monthsByPlan[planId] ?? 1;
    final price = _priceFor(plan, months);
    final monthly = _monthlyPrice(plan);
    final yearly = _yearlyPrice(plan);
    final saving = monthly * 12 - yearly;
    final isBusy = _isProcessing && _processingPlanId == planId;

    final gradientColors = {
      'plus': [Colors.blue.shade600, Colors.blue.shade400],
      'premium': [Colors.amber.shade700, Colors.orange.shade500],
    }[planId] ??
        [Colors.grey.shade500, Colors.grey.shade400];

    final badge = plan['badge'] as String?;
    final rawAiQuota = plan['aiCallsPerDay'] ??
        plan['maxAiCallsPerDay'] ??
        (plan['limitations'] is Map ? (plan['limitations'] as Map)['maxAiCallsPerDay'] : null) ??
        (plan['limitations'] is Map ? (plan['limitations'] as Map)['aiCallsPerDay'] : null);
    final aiQuota = rawAiQuota is num
        ? rawAiQuota.toInt()
        : int.tryParse(rawAiQuota?.toString() ?? '') ?? (planId == 'premium' ? -1 : 200);
    final aiQuotaLabel = aiQuota == -1 ? '✨ AI không giới hạn' : '✨ $aiQuota lượt AI/ngày';

    return AppCard(
      padding: EdgeInsets.zero,
      borderRadius: 24,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24),
        child: Column(
          children: [
            // Header
            Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: gradientColors,
                ),
              ),
              child: Column(
                children: [
                  if (badge != null && badge.isNotEmpty)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                      margin: const EdgeInsets.only(bottom: 8),
                      decoration: BoxDecoration(
                        color: Colors.white.withOpacity(0.25),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        badge,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          letterSpacing: 0.5,
                        ),
                      ),
                    ),
                  Icon(
                    planId == 'premium' ? Icons.diamond_outlined : Icons.star_outline,
                    color: Colors.white,
                    size: 32,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    plan['name'] ?? planId.toUpperCase(),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 21,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _formatCurrency(price),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 26,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    months == 12 ? '/12 tháng' : '/tháng',
                    style: TextStyle(color: Colors.white.withOpacity(0.85), fontSize: 13),
                  ),
                  const SizedBox(height: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.22),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Text(
                      aiQuotaLabel,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (isCurrent)
                    Container(
                      margin: const EdgeInsets.only(top: 10),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                      decoration: BoxDecoration(
                        color: Colors.white.withOpacity(0.3),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Text(
                        '✓ Gói hiện tại',
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                    ),
                ],
              ),
            ),

            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  // Chọn kỳ hạn
                  Row(
                    children: [
                      Expanded(
                        child: _buildPeriodOption(
                          title: '1 tháng',
                          price: _formatCurrency(monthly),
                          selected: months == 1,
                          color: gradientColors[0],
                          onTap: () => setState(() => _monthsByPlan[planId] = 1),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _buildPeriodOption(
                          title: '12 tháng',
                          price: _formatCurrency(yearly),
                          highlight: saving > 0
                              ? 'Tiết kiệm ${_formatCurrency(saving)}'
                              : null,
                          selected: months == 12,
                          color: gradientColors[0],
                          onTap: () => setState(() => _monthsByPlan[planId] = 12),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  ...features.map(
                    (f) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 3),
                      child: Row(
                        children: [
                          Icon(Icons.check_circle, color: Colors.green.shade600, size: 18),
                          const SizedBox(width: 8),
                          Expanded(child: Text(f, style: theme.textTheme.bodyMedium)),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 18),

                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: (_isProcessing || (!canUpgrade && !canRenew))
                          ? null
                          : () => _startCheckout(plan),
                      style: FilledButton.styleFrom(
                        backgroundColor: isCurrent ? context.subtleBackground : gradientColors[0],
                        foregroundColor: isCurrent ? context.textSecondary : Colors.white,
                        disabledBackgroundColor: context.subtleBackground,
                        disabledForegroundColor: context.textTertiary,
                        padding: const EdgeInsets.symmetric(vertical: 15),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: isBusy
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text(
                              canRenew
                                  ? 'Gia hạn thêm ${months == 12 ? '12 tháng' : '1 tháng'}'
                                  : 'Mua ${months == 12 ? 'gói 12 tháng' : 'gói 1 tháng'}',
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                    ),
                  ),
                  if (tier < currentTier)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(
                        'Bạn đang dùng gói cao hơn.',
                        style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPeriodOption({
    required String title,
    required String price,
    required bool selected,
    required Color color,
    required VoidCallback onTap,
    String? highlight,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? color : Colors.grey.shade300,
            width: selected ? 2 : 1,
          ),
          color: selected ? color.withOpacity(0.06) : null,
        ),
        child: Column(
          children: [
            Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.bold,
                color: selected ? color : Colors.grey.shade700,
              ),
            ),
            const SizedBox(height: 2),
            Text(price, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            if (highlight != null)
              Text(
                highlight,
                style: TextStyle(fontSize: 10, color: Colors.green.shade700),
              ),
          ],
        ),
      ),
    );
  }

  /// Bước 1: xác nhận -> Bước 2: tạo đơn -> Bước 3: mở WebView.
  Future<void> _startCheckout(Map<String, dynamic> plan) async {
    final planId = plan['id'] as String? ?? '';
    final months = _monthsByPlan[planId] ?? 1;
    final price = _priceFor(plan, months);

    final confirmed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      backgroundColor: Theme.of(context).colorScheme.surface,

      builder: (ctx) => _ConfirmSheet(
        planName: plan['name'] as String? ?? planId,
        months: months,
        price: price,
      ),
    );
    if (confirmed != true || !mounted) return;

    setState(() {
      _isProcessing = true;
      _processingPlanId = planId;
    });

    try {
      final order = await _paymentService.createOrder(planId: planId, months: months);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('pending_payment_order_id', order.orderId);
      await prefs.setString('pending_payment_plan_id', planId);
      await prefs.setInt('pending_payment_months', months);
      if (!mounted) return;

      final result = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => VnpayWebViewScreen(
            payUrl: order.payUrl,
            orderId: order.orderId,
            planId: planId,
            months: months,
          ),
        ),
      );

      // result == true: người dùng đã xem màn kết quả -> tải lại trạng thái
      if (result == true && mounted) {
        await prefs.remove('pending_payment_order_id');
        await prefs.remove('pending_payment_plan_id');
        await prefs.remove('pending_payment_months');
        await _loadData();
      }
    } on PaymentException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.message), backgroundColor: Colors.red.shade600),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red.shade600),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _isProcessing = false;
          _processingPlanId = null;
        });
      }
    }
  }

  Widget _buildFaq(BuildContext context) {
    return AppCard(
      padding: EdgeInsets.zero,
      borderRadius: 18,
      child: ExpansionTile(
      title: const Text(
        'Câu hỏi thường gặp',
        style: TextStyle(fontWeight: FontWeight.bold),
      ),
      children: [
        _faqItem(
          'Gói kích hoạt khi nào?',
          'Ngay sau khi VNPay xác nhận thanh toán thành công về hệ thống. '
              'Thường mất dưới 1 phút sau khi bạn hoàn tất trên trang VNPay.',
        ),
        _faqItem(
          'Mua gói 12 tháng rẻ hơn bao nhiêu?',
          'Bạn chỉ trả cho 10 tháng, được dùng 12 tháng — tiết kiệm khoảng 17%.',
        ),
        _faqItem(
          'Gia hạn thì thời hạn tính thế nào?',
          'Cộng dồn vào ngày hết hạn hiện tại. Nếu gói đã hết hạn, tính từ hôm nay.',
        ),
        _faqItem(
          'Thanh toán có an toàn không?',
          'Bạn thanh toán trực tiếp trên cổng VNPay. EngVoca không lưu thông tin thẻ của bạn.',
        ),
      ],
    ));
  }

  Widget _faqItem(String question, String answer) {
    return ListTile(
      title: Text(question, style: const TextStyle(fontSize: 14)),
      subtitle: Text(answer, style: TextStyle(fontSize: 13, color: Colors.grey.shade600)),
      dense: true,
    );
  }

  String _formatCurrency(int amount) {
    if (amount == 0) return 'Miễn phí';
    final formatted = amount.toString().replaceAllMapped(
          RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
          (m) => '${m[1]}.',
        );
    return '${formatted}đ';
  }

  String _formatDate(DateTime d) {
    final local = d.toLocal();
    return '${local.day.toString().padLeft(2, '0')}/'
        '${local.month.toString().padLeft(2, '0')}/'
        '${local.year}';
  }
}

/// Bottom sheet xác nhận đơn hàng trước khi sang VNPay.
class _ConfirmSheet extends StatelessWidget {
  final String planName;
  final int months;
  final int price;

  const _ConfirmSheet({
    required this.planName,
    required this.months,
    required this.price,
  });

  String _money(int amount) {
    final s = amount.toString().replaceAllMapped(
          RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
          (m) => '${m[1]}.',
        );
    return '${s}đ';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.grey.shade300,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          const SizedBox(height: 18),
          Text(
            'Xác nhận đơn hàng',
            textAlign: TextAlign.center,
            style: theme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w800,
              color: AppTheme.textPrimaryLight,
            ),
          ),
          const SizedBox(height: 18),
          _summaryRow(Icons.workspace_premium_outlined, 'Gói', planName),
          _summaryRow(Icons.calendar_month_outlined, 'Kỳ hạn', '$months tháng'),
          const Divider(height: 24),
          _summaryRow(Icons.payments_outlined, 'Tổng thanh toán', _money(price), bold: true),
          const SizedBox(height: 20),
          Text(
            'Bạn sẽ được chuyển sang cổng thanh toán VNPay. '
            'Gói VIP chỉ được kích hoạt sau khi VNPay xác nhận thành công.',
            style: TextStyle(fontSize: 12, color: Colors.grey.shade600, height: 1.4),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: () => Navigator.pop(context, true),
            icon: const Icon(Icons.lock_rounded, size: 18),
            style: FilledButton.styleFrom(
              backgroundColor: AppTheme.primary,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 15),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
            label: const Text('Tiếp tục thanh toán', style: TextStyle(fontWeight: FontWeight.w700)),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Huỷ'),
          ),
        ],
      ),
    );
  }

  Widget _summaryRow(IconData icon, String label, String value, {bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Icon(icon, size: 18, color: AppTheme.primary),
          const SizedBox(width: 10),
          Expanded(child: Text(label, style: const TextStyle(color: AppTheme.textSecondaryLight))),
          Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w600, fontSize: bold ? 16 : 14)),
        ],
      ),
    );
  }
}
