import 'dart:async';

import 'package:flutter/material.dart';

import '../services/payment_service.dart';
import '../services/subscription_service.dart';
import '../theme/app_theme.dart';
import '../theme/theme_extensions.dart';
import '../widgets/common/app_card.dart';

/// Man hinh ket qua thanh toan.
///
/// KHONG bao gio ket luan thanh cong dua vao URL return cua VNPay.
/// Luon hoi lai backend (/api/payments/status/{orderId}), vi backend chi
/// cap VIP khi nhan duoc IPN hop le.
class PaymentResultScreen extends StatefulWidget {
  final String orderId;
  final String planId;
  final int months;

  const PaymentResultScreen({
    super.key,
    required this.orderId,
    required this.planId,
    required this.months,
  });

  @override
  State<PaymentResultScreen> createState() => _PaymentResultScreenState();
}

class _PaymentResultScreenState extends State<PaymentResultScreen> {
  final _paymentService = PaymentService();

  PaymentStatus? _status;
  String? _error;
  bool _checking = true;

  static const _maxAttempts = 15;
  static const _interval = Duration(seconds: 3);

  @override
  void initState() {
    super.initState();
    _poll();
  }

  Future<void> _poll() async {
    setState(() {
      _checking = true;
      _error = null;
    });

    for (var i = 0; i < _maxAttempts; i++) {
      if (!mounted) return;
      try {
        final st = await _paymentService.getStatus(widget.orderId);
        if (!mounted) return;
        setState(() => _status = st);
        if (!st.isPending) {
          if (st.isCompleted) {
            await SubscriptionService().loadUserPlan();
            SubscriptionService.onPlanChanged?.call();
          }
          setState(() => _checking = false);
          return;
        }
      } on PaymentException catch (e) {
        if (!mounted) return;
        setState(() {
          _error = e.message;
          _checking = false;
        });
        return;
      } catch (e) {
        if (!mounted) return;
        setState(() {
          _error = 'Lỗi kiểm tra giao dịch: $e';
          _checking = false;
        });
        return;
      }
      await Future.delayed(_interval);
    }

    if (mounted) setState(() => _checking = false);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF8F7FF),
      appBar: AppBar(
        title: const Text('Kết quả thanh toán'),
        automaticallyImplyLeading: false,
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              _buildStatusHero(theme),
              const SizedBox(height: 24),
              _buildInfoBox(theme),
              const SizedBox(height: 24),
              _buildActions(theme),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStatusHero(ThemeData theme) {
    final color = _checking
        ? AppTheme.primary
        : _error != null
            ? Colors.orange.shade600
            : _status?.isCompleted == true
                ? AppTheme.greenLevel
                : _status?.isFailed == true
                    ? AppTheme.redLevel
                    : AppTheme.accentColor;

    return Column(
      children: [
        Container(
          width: 128,
          height: 128,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: color.withOpacity(0.08),
            border: Border.all(color: color.withOpacity(0.12), width: 12),
          ),
          child: Container(
            margin: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: color.withOpacity(0.18),
            ),
            child: _checking
                ? Padding(
                    padding: const EdgeInsets.all(30),
                    child: CircularProgressIndicator(strokeWidth: 4, color: color),
                  )
                : Icon(_statusIcon(), size: 58, color: color),
          ),
        ),
        const SizedBox(height: 20),
        Text(
          _title(),
          textAlign: TextAlign.center,
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w800,
            color: context.textPrimary,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          _description(),
          textAlign: TextAlign.center,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: context.textSecondary,
            height: 1.55,
          ),
        ),
      ],
    );
  }

  IconData _statusIcon() {
    if (_error != null) return Icons.wifi_off_rounded;
    if (_status?.isCompleted == true) return Icons.check_rounded;
    if (_status?.isFailed == true) return Icons.close_rounded;
    return Icons.hourglass_top_rounded;
  }

  String _title() {
    if (_checking) return 'Đang xác nhận thanh toán...';
    if (_error != null) return 'Chưa kiểm tra được giao dịch';
    final st = _status;
    if (st != null && st.isCompleted) return 'Thanh toán thành công 🎉';
    if (st != null && st.isFailed) return 'Thanh toán không thành công';
    return 'Đang chờ xác nhận từ VNPay';
  }

  String _description() {
    if (_checking) {
      return 'Vui lòng đợi trong giây lát, hệ thống đang kiểm tra với VNPay.';
    }
    if (_error != null) return _error!;

    final st = _status;
    if (st != null && st.isCompleted) {
      final planName = {'plus': 'Plus', 'premium': 'Premium'}[st.planId] ?? 'VIP';
      final exp = st.planExpiresAt;
      final expText = exp == null
          ? ''
          : '\nHạn dùng đến ${_formatDate(exp)}.';
      return 'Gói $planName đã được kích hoạt.$expText';
    }
    if (st != null && st.isFailed) {
      return PaymentService.vnpayErrorMessage(st.responseCode);
    }
    return 'Giao dịch có thể đang được VNPay xử lý. '
        'Thường mất dưới 1 phút. Bạn có thể bấm "Kiểm tra lại" sau ít phút.';
  }

  Widget _buildInfoBox(ThemeData theme) {
    final st = _status;
    return AppCard(
      padding: const EdgeInsets.all(18),
      borderRadius: 20,
      child: Column(
        children: [
          _row('Mã đơn hàng', widget.orderId, icon: Icons.receipt_long_rounded),
          if (st != null) _row('Số tiền', _formatCurrency(st.amount), icon: Icons.payments_rounded),
          if (st != null) _row('Kỳ hạn', '${st.months} tháng', icon: Icons.calendar_month_rounded),
          if (st != null && st.status.isNotEmpty)
            _row('Trạng thái', _statusLabel(st.status), icon: Icons.verified_rounded),
        ],
      ),
    );
  }

  Widget _row(String label, String value, {required IconData icon}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Icon(icon, size: 18, color: AppTheme.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Text(label, style: TextStyle(fontSize: 13, color: context.textSecondary)),
          ),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: context.textPrimary),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildActions(ThemeData theme) {
    final st = _status;
    final done = !_checking && st != null && !st.isPending;

    return Column(
      children: [
        if (!done)
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: _checking ? null : _poll,
              icon: _checking
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : const Icon(Icons.refresh),
              label: Text(_checking ? 'Đang kiểm tra...' : 'Kiểm tra lại'),
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.primary,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ),
            ),
          ),
        if (!done) const SizedBox(height: 12),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.primary,
              side: BorderSide(color: AppTheme.primary.withOpacity(0.35)),
              padding: const EdgeInsets.symmetric(vertical: 16),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
            child: const Text('Về trang gói VIP'),
          ),
        ),
      ],
    );
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'completed':
        return 'Thành công';
      case 'failed':
        return 'Thất bại';
      case 'pending':
        return 'Đang chờ';
      default:
        return status;
    }
  }

  String _formatCurrency(int amount) {
    final s = amount.toString().replaceAllMapped(
          RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
          (m) => '${m[1]}.',
        );
    return '${s}đ';
  }

  String _formatDate(DateTime d) {
    final local = d.toLocal();
    return '${local.day.toString().padLeft(2, '0')}/'
        '${local.month.toString().padLeft(2, '0')}/'
        '${local.year}';
  }
}
