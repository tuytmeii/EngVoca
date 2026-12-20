import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../services/payment_service.dart';
import 'payment_result_screen.dart';

/// Mo trang thanh toan VNPay trong WebView.
///
/// Khi VNPay redirect ve /api/payments/vnpay/return (hoac deep link
/// engvoca://payment/), ta dong WebView va chuyen sang man ket qua.
/// Man ket qua moi la noi goi API /status de biet IPN da xu ly chua.
class VnpayWebViewScreen extends StatefulWidget {
  final String payUrl;
  final String orderId;
  final String planId;
  final int months;

  const VnpayWebViewScreen({
    super.key,
    required this.payUrl,
    required this.orderId,
    required this.planId,
    required this.months,
  });

  @override
  State<VnpayWebViewScreen> createState() => _VnpayWebViewScreenState();
}

class _VnpayWebViewScreenState extends State<VnpayWebViewScreen> {
  late final WebViewController _controller;
  bool _loading = true;
  bool _left = false;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (_) {
            if (mounted) setState(() => _loading = true);
          },
          onPageFinished: (_) {
            if (mounted) setState(() => _loading = false);
          },
          onNavigationRequest: (request) {
            final url = request.url;
            final isReturn = url.contains('/api/payments/vnpay/return');
            final isDeepLink = url.startsWith('engvoca://payment/');
            if (isReturn || isDeepLink) {
              // Khong cho WebView dieu huong tiep; xu ly trong app.
              _finish();
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
          onWebResourceError: (err) {
            if (mounted) setState(() => _loading = false);
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.payUrl));
  }

  /// Dong WebView va mo man ket qua.
  void _finish() {
    if (_left || !mounted) return;
    _left = true;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => PaymentResultScreen(
          orderId: widget.orderId,
          planId: widget.planId,
          months: widget.months,
        ),
      ),
    );
  }

  Future<bool> _onBack() async {
    final canGoBack = await _controller.canGoBack();
    if (canGoBack) {
      await _controller.goBack();
      return false;
    }
    // Nguoi dung tu thoat giua chung: van mo man ket qua de kiem tra
    _finish();
    return false;
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _onBack();
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Thanh toán VNPay'),
          leading: IconButton(
            icon: const Icon(Icons.close),
            onPressed: _finish,
            tooltip: 'Đóng',
          ),
        ),
        body: Stack(
          children: [
            WebViewWidget(controller: _controller),
            if (_loading)
              const LinearProgressIndicator(minHeight: 2),
          ],
        ),
      ),
    );
  }
}
