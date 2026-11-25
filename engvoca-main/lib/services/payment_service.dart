import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';
import 'subscription_service.dart';

/// Payment Service - Tích hợp MoMo & VNPay Sandbox
class PaymentService {
  static final PaymentService _instance = PaymentService._internal();
  factory PaymentService() => _instance;
  PaymentService._internal();

  final SubscriptionService _subscriptionService = SubscriptionService();

  // ==========================================
  // MOMO SANDBOX CONFIG
  // Docs: https://developers.momo.vn/v3/docs/payment/onboarding/test-instructions/
  // ==========================================
  static const String _momoPartnerCode = 'MOMOBKUN20180529';
  static const String _momoAccessKey = 'klm05TvNBzhg7h7j';
  static const String _momoSecretKey = 'at67qH6mk8w5Y1nAyMoYKMWACiEi2bsa';
  static const String _momoEndpoint = 'https://test-payment.momo.vn/v2/gateway/api/create';
  static const String _momoRedirectUrl = 'engvoca://payment/momo/callback';
  static const String _momoIpnUrl = 'https://us-central1-eng-voca-f9777.cloudfunctions.net/momoCallback';

  // ==========================================
  // VNPAY SANDBOX CONFIG
  // Docs: https://sandbox.vnpayment.vn/
  // ==========================================
  static const String _vnpayTmnCode = 'ENGVOCA01';
  static const String _vnpayHashSecret = 'NGUYENTUYTMEI2024ENGVOCATEST1234';
  static const String _vnpayUrl = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  static const String _vnpayReturnUrl = 'engvoca://payment/vnpay/callback';

  // ==========================================
  // PUBLIC METHODS
  // ==========================================

  /// Initiate payment for a plan
  Future<PaymentResult> initiatePayment({
    required String planId,
    required int amount,
    required PaymentMethod method,
    int durationMonths = 1,
  }) async {
    final orderId = _generateOrderId();
    final orderInfo = 'EngVoca ${planId.toUpperCase()} - $durationMonths tháng';

    try {
      switch (method) {
        case PaymentMethod.momo:
          return await _createMomoPayment(
            orderId: orderId,
            amount: amount,
            orderInfo: orderInfo,
            planId: planId,
            durationMonths: durationMonths,
          );
        case PaymentMethod.vnpay:
          return await _createVNPayPayment(
            orderId: orderId,
            amount: amount,
            orderInfo: orderInfo,
            planId: planId,
            durationMonths: durationMonths,
          );
        case PaymentMethod.demo:
          return await _createDemoPayment(
            orderId: orderId,
            amount: amount,
            planId: planId,
            durationMonths: durationMonths,
          );
      }
    } catch (e) {
      return PaymentResult(
        success: false,
        orderId: orderId,
        errorMessage: 'Lỗi thanh toán: $e',
      );
    }
  }

  /// Handle payment callback (deep link)
  Future<PaymentResult> handleCallback({
    required PaymentMethod method,
    required Map<String, String> params,
  }) async {
    switch (method) {
      case PaymentMethod.momo:
        return _handleMomoCallback(params);
      case PaymentMethod.vnpay:
        return _handleVNPayCallback(params);
      case PaymentMethod.demo:
        return PaymentResult(success: true, orderId: params['orderId'] ?? '');
    }
  }

  // ==========================================
  // MOMO PAYMENT
  // ==========================================

  Future<PaymentResult> _createMomoPayment({
    required String orderId,
    required int amount,
    required String orderInfo,
    required String planId,
    required int durationMonths,
  }) async {
    final requestId = orderId;
    final extraData = base64Encode(utf8.encode(jsonEncode({
      'planId': planId,
      'durationMonths': durationMonths,
    })));

    // Create HMAC SHA256 signature
    final rawSignature =
        'accessKey=$_momoAccessKey'
        '&amount=$amount'
        '&extraData=$extraData'
        '&ipnUrl=$_momoIpnUrl'
        '&orderId=$orderId'
        '&orderInfo=$orderInfo'
        '&partnerCode=$_momoPartnerCode'
        '&redirectUrl=$_momoRedirectUrl'
        '&requestId=$requestId'
        '&requestType=captureWallet';

    final signature = _hmacSHA256(_momoSecretKey, rawSignature);

    final body = {
      'partnerCode': _momoPartnerCode,
      'partnerName': 'EngVoca',
      'storeId': 'EngVocaStore',
      'requestId': requestId,
      'amount': amount,
      'orderId': orderId,
      'orderInfo': orderInfo,
      'redirectUrl': _momoRedirectUrl,
      'ipnUrl': _momoIpnUrl,
      'lang': 'vi',
      'extraData': extraData,
      'requestType': 'captureWallet',
      'signature': signature,
    };

    try {
      final response = await http.post(
        Uri.parse(_momoEndpoint),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(body),
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data['resultCode'] == 0) {
          final payUrl = data['payUrl'] as String;

          // Open MoMo payment page
          if (await canLaunchUrl(Uri.parse(payUrl))) {
            await launchUrl(
              Uri.parse(payUrl),
              mode: LaunchMode.externalApplication,
            );
          }

          return PaymentResult(
            success: true,
            orderId: orderId,
            payUrl: payUrl,
            transactionId: data['requestId'],
          );
        } else {
          return PaymentResult(
            success: false,
            orderId: orderId,
            errorMessage: data['message'] ?? 'MoMo error: ${data['resultCode']}',
          );
        }
      } else {
        return PaymentResult(
          success: false,
          orderId: orderId,
          errorMessage: 'HTTP Error: ${response.statusCode}',
        );
      }
    } catch (e) {
      return PaymentResult(
        success: false,
        orderId: orderId,
        errorMessage: 'Network error: $e',
      );
    }
  }

  Future<PaymentResult> _handleMomoCallback(Map<String, String> params) async {
    final resultCode = int.tryParse(params['resultCode'] ?? '') ?? -1;
    final orderId = params['orderId'] ?? '';
    final transactionId = params['transId'] ?? '';

    if (resultCode == 0) {
      // Payment successful — extract plan info from extraData
      final extraData = params['extraData'];
      if (extraData != null && extraData.isNotEmpty) {
        try {
          final decoded = jsonDecode(utf8.decode(base64Decode(extraData)));
          final planId = decoded['planId'] as String;
          final durationMonths = decoded['durationMonths'] as int;
          final amount = int.tryParse(params['amount'] ?? '0') ?? 0;

          // Activate the plan
          await _subscriptionService.activatePlan(
            planId: planId,
            durationMonths: durationMonths,
            amountPaid: amount,
            paymentMethod: 'momo',
            transactionId: transactionId,
          );
        } catch (e) {
          print('PaymentService: Error parsing MoMo callback: $e');
        }
      }

      return PaymentResult(
        success: true,
        orderId: orderId,
        transactionId: transactionId,
      );
    } else {
      return PaymentResult(
        success: false,
        orderId: orderId,
        errorMessage: params['message'] ?? 'Thanh toán MoMo thất bại',
      );
    }
  }

  // ==========================================
  // VNPAY PAYMENT
  // ==========================================

  Future<PaymentResult> _createVNPayPayment({
    required String orderId,
    required int amount,
    required String orderInfo,
    required String planId,
    required int durationMonths,
  }) async {
    final now = DateTime.now();
    final createDate = _formatVNPayDate(now);
    final expireDate = _formatVNPayDate(now.add(const Duration(minutes: 15)));

    // VNPay requires amount in VND * 100
    final vnpAmount = amount * 100;

    final params = <String, String>{
      'vnp_Version': '2.1.0',
      'vnp_Command': 'pay',
      'vnp_TmnCode': _vnpayTmnCode,
      'vnp_Locale': 'vn',
      'vnp_CurrCode': 'VND',
      'vnp_TxnRef': orderId,
      'vnp_OrderInfo': orderInfo,
      'vnp_OrderType': 'other',
      'vnp_Amount': vnpAmount.toString(),
      'vnp_ReturnUrl': _vnpayReturnUrl,
      'vnp_IpAddr': '127.0.0.1',
      'vnp_CreateDate': createDate,
      'vnp_ExpireDate': expireDate,
    };

    // Sort params alphabetically and create query string
    final sortedKeys = params.keys.toList()..sort();
    final queryParts = sortedKeys.map((k) => '$k=${Uri.encodeComponent(params[k]!)}');
    final queryString = queryParts.join('&');

    // Create HMAC SHA512 hash
    final secureHash = _hmacSHA512(_vnpayHashSecret, queryString);
    final payUrl = '$_vnpayUrl?$queryString&vnp_SecureHash=$secureHash';

    // Store plan info locally for callback
    _pendingPayments[orderId] = {
      'planId': planId,
      'durationMonths': durationMonths,
      'amount': amount,
    };

    // Open VNPay payment page
    try {
      if (await canLaunchUrl(Uri.parse(payUrl))) {
        await launchUrl(
          Uri.parse(payUrl),
          mode: LaunchMode.externalApplication,
        );
      }

      return PaymentResult(
        success: true,
        orderId: orderId,
        payUrl: payUrl,
      );
    } catch (e) {
      return PaymentResult(
        success: false,
        orderId: orderId,
        errorMessage: 'Không thể mở trang thanh toán VNPay: $e',
      );
    }
  }

  Future<PaymentResult> _handleVNPayCallback(Map<String, String> params) async {
    final responseCode = params['vnp_ResponseCode'] ?? '';
    final orderId = params['vnp_TxnRef'] ?? '';
    final transactionId = params['vnp_TransactionNo'] ?? '';

    if (responseCode == '00') {
      // Payment successful
      final pendingInfo = _pendingPayments.remove(orderId);
      if (pendingInfo != null) {
        await _subscriptionService.activatePlan(
          planId: pendingInfo['planId'] as String,
          durationMonths: pendingInfo['durationMonths'] as int,
          amountPaid: pendingInfo['amount'] as int,
          paymentMethod: 'vnpay',
          transactionId: transactionId,
        );
      }

      return PaymentResult(
        success: true,
        orderId: orderId,
        transactionId: transactionId,
      );
    } else {
      return PaymentResult(
        success: false,
        orderId: orderId,
        errorMessage: _vnpayErrorMessage(responseCode),
      );
    }
  }

  // ==========================================
  // DEMO PAYMENT (For testing without gateway)
  // ==========================================

  Future<PaymentResult> _createDemoPayment({
    required String orderId,
    required int amount,
    required String planId,
    required int durationMonths,
  }) async {
    // Simulate payment delay
    await Future.delayed(const Duration(seconds: 2));

    // Auto-activate plan (demo mode)
    final success = await _subscriptionService.activatePlan(
      planId: planId,
      durationMonths: durationMonths,
      amountPaid: amount,
      paymentMethod: 'demo',
      transactionId: 'DEMO_$orderId',
    );

    return PaymentResult(
      success: success,
      orderId: orderId,
      transactionId: 'DEMO_$orderId',
    );
  }

  // ==========================================
  // HELPERS
  // ==========================================

  /// Pending payment info (stored in memory for callback matching)
  final Map<String, Map<String, dynamic>> _pendingPayments = {};

  String _generateOrderId() {
    final timestamp = DateTime.now().millisecondsSinceEpoch;
    final random = Random().nextInt(9999).toString().padLeft(4, '0');
    return 'EV${timestamp}$random';
  }

  String _hmacSHA256(String key, String data) {
    final hmac = Hmac(sha256, utf8.encode(key));
    final digest = hmac.convert(utf8.encode(data));
    return digest.toString();
  }

  String _hmacSHA512(String key, String data) {
    final hmac = Hmac(sha512, utf8.encode(key));
    final digest = hmac.convert(utf8.encode(data));
    return digest.toString();
  }

  String _formatVNPayDate(DateTime date) {
    return '${date.year}'
        '${date.month.toString().padLeft(2, '0')}'
        '${date.day.toString().padLeft(2, '0')}'
        '${date.hour.toString().padLeft(2, '0')}'
        '${date.minute.toString().padLeft(2, '0')}'
        '${date.second.toString().padLeft(2, '0')}';
  }

  String _vnpayErrorMessage(String code) {
    switch (code) {
      case '07': return 'Trừ tiền thành công. Giao dịch bị nghi ngờ.';
      case '09': return 'Thẻ/Tài khoản chưa đăng ký Internet Banking.';
      case '10': return 'Xác thực thông tin thẻ/tài khoản không đúng quá 3 lần.';
      case '11': return 'Đã hết hạn chờ thanh toán.';
      case '12': return 'Thẻ/Tài khoản bị khóa.';
      case '13': return 'Mã OTP không chính xác.';
      case '24': return 'Khách hàng hủy giao dịch.';
      case '51': return 'Tài khoản không đủ số dư.';
      case '65': return 'Tài khoản đã vượt quá hạn mức giao dịch trong ngày.';
      case '75': return 'Ngân hàng thanh toán đang bảo trì.';
      case '79': return 'Nhập sai mật khẩu quá số lần quy định.';
      case '99': return 'Lỗi không xác định.';
      default: return 'Thanh toán thất bại (Mã: $code)';
    }
  }
}

// ==========================================
// DATA MODELS
// ==========================================

enum PaymentMethod {
  momo,
  vnpay,
  demo, // For testing
}

class PaymentResult {
  final bool success;
  final String orderId;
  final String? transactionId;
  final String? payUrl;
  final String? errorMessage;

  PaymentResult({
    required this.success,
    required this.orderId,
    this.transactionId,
    this.payUrl,
    this.errorMessage,
  });

  @override
  String toString() => 'PaymentResult(success: $success, orderId: $orderId, '
      'transactionId: $transactionId, error: $errorMessage)';
}

