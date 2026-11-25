import 'package:flutter/material.dart';
import '../services/subscription_service.dart';
import '../services/payment_service.dart';
import '../theme/theme_extensions.dart';

class SubscriptionScreen extends StatefulWidget {
  const SubscriptionScreen({super.key});

  @override
  State<SubscriptionScreen> createState() => _SubscriptionScreenState();
}

class _SubscriptionScreenState extends State<SubscriptionScreen> {
  final _subscriptionService = SubscriptionService();
  final _paymentService = PaymentService();

  String _currentPlan = 'free';
  List<Map<String, dynamic>> _plans = [];
  bool _isLoading = true;
  bool _isProcessing = false;
  String? _selectedPlanId;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _isLoading = true);
    try {
      final currentPlan = await _subscriptionService.getCurrentPlan();
      final plans = await _subscriptionService.getAvailablePlans();
      if (mounted) {
        setState(() {
          _currentPlan = currentPlan;
          _plans = plans;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isLoading = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Lỗi tải dữ liệu: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Nâng cấp tài khoản'),
        centerTitle: true,
        elevation: 0,
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  // Current plan indicator
                  _buildCurrentPlanBanner(theme),
                  const SizedBox(height: 24),

                  // Plan cards
                  ..._plans.map((plan) => _buildPlanCard(plan, theme)),

                  const SizedBox(height: 16),

                  // FAQ section
                  _buildFAQ(theme),
                ],
              ),
            ),
    );
  }

  Widget _buildCurrentPlanBanner(ThemeData theme) {
    final planNames = {'free': 'Free', 'plus': 'Plus', 'premium': 'Premium'};
    final planColors = {
      'free': Colors.grey,
      'plus': Colors.blue,
      'premium': Colors.amber,
    };

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [
            planColors[_currentPlan]!.withOpacity(0.8),
            planColors[_currentPlan]!.withOpacity(0.5),
          ],
        ),
        borderRadius: BorderRadius.circular(16),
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
            size: 40,
          ),
          const SizedBox(height: 8),
          Text(
            'Gói hiện tại: ${planNames[_currentPlan]}',
            style: theme.textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.bold,
            ),
          ),
          if (_currentPlan != 'free') ...[
            const SizedBox(height: 4),
            Text(
              'Cảm ơn bạn đã ủng hộ EngVoca! 💜',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: Colors.white.withOpacity(0.9),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildPlanCard(Map<String, dynamic> plan, ThemeData theme) {
    final planId = plan['id'] as String;
    final isCurrentPlan = planId == _currentPlan;
    final canUpgrade = (SubscriptionService.planTier[planId] ?? 0) >
        (SubscriptionService.planTier[_currentPlan] ?? 0);
    final price = plan['price'] as int? ?? 0;
    final features = (plan['features'] as List?)?.cast<String>() ?? [];

    final gradientColors = {
      'free': [Colors.grey.shade400, Colors.grey.shade300],
      'plus': [Colors.blue.shade600, Colors.blue.shade400],
      'premium': [Colors.amber.shade700, Colors.orange.shade500],
    };

    final icons = {
      'free': Icons.person_outline,
      'plus': Icons.star_outline,
      'premium': Icons.diamond_outlined,
    };

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        border: isCurrentPlan
            ? Border.all(color: theme.colorScheme.primary, width: 2)
            : Border.all(color: theme.dividerColor),
        boxShadow: canUpgrade
            ? [
                BoxShadow(
                  color: gradientColors[planId]![0].withOpacity(0.2),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ]
            : null,
      ),
      child: Column(
        children: [
          // Header
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: gradientColors[planId] ?? [Colors.grey, Colors.grey.shade300],
              ),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(14)),
            ),
            child: Column(
              children: [
                Icon(icons[planId] ?? Icons.card_membership, color: Colors.white, size: 36),
                const SizedBox(height: 8),
                Text(
                  plan['name'] ?? planId.toUpperCase(),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 22,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  price == 0 ? 'Miễn phí' : '${_formatCurrency(price)}/tháng',
                  style: TextStyle(
                    color: Colors.white.withOpacity(0.9),
                    fontSize: 16,
                  ),
                ),
                if (isCurrentPlan)
                  Container(
                    margin: const EdgeInsets.only(top: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.3),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Text(
                      '✓ Gói hiện tại',
                      style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                    ),
                  ),
              ],
            ),
          ),

          // Features
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                ...features.map((feature) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(
                        children: [
                          Icon(Icons.check_circle, color: Colors.green.shade600, size: 20),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              feature,
                              style: theme.textTheme.bodyMedium,
                            ),
                          ),
                        ],
                      ),
                    )),

                const SizedBox(height: 16),

                // Action button
                if (canUpgrade)
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _isProcessing ? null : () => _showPaymentDialog(plan),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: gradientColors[planId]![0],
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      child: _isProcessing && _selectedPlanId == planId
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text(
                              'Nâng cấp lên ${plan['name']}',
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                    ),
                  ),
                if (isCurrentPlan && planId != 'free')
                  Text(
                    'Đang sử dụng',
                    style: TextStyle(
                      color: theme.colorScheme.primary,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  void _showPaymentDialog(Map<String, dynamic> plan) {
    final planId = plan['id'] as String;
    final price = plan['price'] as int? ?? 0;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return Padding(
          padding: EdgeInsets.fromLTRB(
            24,
            24,
            24,
            24 + MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.grey.shade300,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'Thanh toán ${plan['name']}',
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 8),
              Text(
                _formatCurrency(price),
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.bold,
                  color: Theme.of(context).colorScheme.primary,
                ),
              ),
              const SizedBox(height: 24),
              const Text(
                'Chọn phương thức thanh toán:',
                style: TextStyle(fontSize: 16),
              ),
              const SizedBox(height: 16),

              // MoMo
              _buildPaymentOption(
                icon: '💜',
                title: 'Ví MoMo',
                subtitle: 'Thanh toán qua ví MoMo',
                color: const Color(0xFFAE2070),
                onTap: () {
                  Navigator.pop(ctx);
                  _processPayment(planId, price, PaymentMethod.momo);
                },
              ),
              const SizedBox(height: 12),

              // VNPay
              _buildPaymentOption(
                icon: '🏦',
                title: 'VNPay',
                subtitle: 'Thanh toán qua VNPay (ATM/Visa/QR)',
                color: const Color(0xFF005BAA),
                onTap: () {
                  Navigator.pop(ctx);
                  _processPayment(planId, price, PaymentMethod.vnpay);
                },
              ),
              const SizedBox(height: 12),

              // Demo mode
              _buildPaymentOption(
                icon: '🧪',
                title: 'Demo (Test)',
                subtitle: 'Kích hoạt ngay không cần thanh toán',
                color: Colors.green,
                onTap: () {
                  Navigator.pop(ctx);
                  _processPayment(planId, price, PaymentMethod.demo);
                },
              ),
              const SizedBox(height: 24),
            ],
          ),
        );
      },
    );
  }

  Widget _buildPaymentOption({
    required String icon,
    required String title,
    required String subtitle,
    required Color color,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          border: Border.all(color: color.withOpacity(0.3)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            Text(icon, style: const TextStyle(fontSize: 28)),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: color,
                    ),
                  ),
                  Text(
                    subtitle,
                    style: TextStyle(
                      fontSize: 13,
                      color: Colors.grey.shade600,
                    ),
                  ),
                ],
              ),
            ),
            Icon(Icons.arrow_forward_ios, size: 16, color: color),
          ],
        ),
      ),
    );
  }

  Future<void> _processPayment(String planId, int amount, PaymentMethod method) async {
    setState(() {
      _isProcessing = true;
      _selectedPlanId = planId;
    });

    try {
      final result = await _paymentService.initiatePayment(
        planId: planId,
        amount: amount,
        method: method,
      );

      if (method == PaymentMethod.demo) {
        // Demo mode — immediately show result
        if (result.success) {
          await _loadData(); // Refresh plan
          if (mounted) {
            _showSuccessDialog(planId);
          }
        } else {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(result.errorMessage ?? 'Thanh toán thất bại'),
                backgroundColor: Colors.red,
              ),
            );
          }
        }
      } else {
        // MoMo/VNPay — redirect to payment gateway
        if (result.success) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Đang chuyển đến trang thanh toán...'),
                duration: Duration(seconds: 3),
              ),
            );
          }
        } else {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(result.errorMessage ?? 'Không thể tạo đơn thanh toán'),
                backgroundColor: Colors.red,
              ),
            );
          }
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Lỗi: $e'),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _isProcessing = false;
          _selectedPlanId = null;
        });
      }
    }
  }

  void _showSuccessDialog(String planId) {
    final planNames = {'plus': 'Plus', 'premium': 'Premium'};
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, color: Colors.green, size: 64),
            const SizedBox(height: 16),
            Text(
              'Nâng cấp thành công! 🎉',
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              'Bạn đã kích hoạt gói ${planNames[planId] ?? planId}.\nHãy tận hưởng các tính năng mới!',
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.grey.shade600),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Tuyệt vời!'),
          ),
        ],
      ),
    );
  }

  Widget _buildFAQ(ThemeData theme) {
    return ExpansionTile(
      title: const Text(
        'Câu hỏi thường gặp',
        style: TextStyle(fontWeight: FontWeight.bold),
      ),
      children: [
        _faqItem('Tôi có thể hủy gói bất cứ lúc nào không?',
            'Có, bạn có thể hủy bất cứ lúc nào. Gói sẽ hoạt động đến hết thời hạn đã thanh toán.'),
        _faqItem('Thanh toán có an toàn không?',
            'Hoàn toàn an toàn! Chúng tôi sử dụng cổng thanh toán MoMo và VNPay được bảo mật theo tiêu chuẩn quốc tế.'),
        _faqItem('Nếu không hài lòng thì sao?',
            'Liên hệ hỗ trợ trong 7 ngày đầu để được hoàn tiền 100%.'),
        _faqItem('Gói Plus và Premium khác nhau thế nào?',
            'Premium có AI không giới hạn, chủ đề tùy chỉnh và hỗ trợ ưu tiên. Plus giới hạn 30 lượt AI/ngày.'),
      ],
    );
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
      (Match m) => '${m[1]}.',
    );
    return '${formatted}đ';
  }
}

