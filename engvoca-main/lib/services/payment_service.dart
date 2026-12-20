import 'dart:async';
import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

import '../config/api_config.dart';

/// Trạng thái một đơn thanh toán, lấy từ backend (nguồn sự thật là IPN VNPay).
class PaymentStatus {
  final String orderId;
  final String status; // pending | completed | failed
  final String? planId;
  final int amount;
  final int months;
  final String? responseCode;
  final String? plan; // gói hiện tại của user
  final DateTime? planExpiresAt;

  const PaymentStatus({
    required this.orderId,
    required this.status,
    this.planId,
    this.amount = 0,
    this.months = 1,
    this.responseCode,
    this.plan,
    this.planExpiresAt,
  });

  bool get isCompleted => status == 'completed';
  bool get isPending => status == 'pending';
  bool get isFailed => status == 'failed';

  factory PaymentStatus.fromJson(Map<String, dynamic> j) {
    DateTime? exp;
    final raw = j['planExpiresAt'];
    if (raw is String && raw.isNotEmpty) exp = DateTime.tryParse(raw);
    return PaymentStatus(
      orderId: (j['orderId'] ?? '') as String,
      status: (j['status'] ?? 'pending') as String,
      planId: j['planId'] as String?,
      amount: (j['amount'] as num?)?.toInt() ?? 0,
      months: (j['months'] as num?)?.toInt() ?? 1,
      responseCode: j['responseCode'] as String?,
      plan: j['plan'] as String?,
      planExpiresAt: exp,
    );
  }
}

/// Lỗi khi tạo đơn thanh toán.
class PaymentException implements Exception {
  final String reason;
  final String message;

  PaymentException(this.reason, this.message);

  @override
  String toString() => message;
}

/// Client gọi backend EngVoca.
/// TUYỆT ĐỐI không chứa hashSecret / partnerKey. Việc ký nằm ở server.
class PaymentService {
  static final PaymentService _instance = PaymentService._internal();
  factory PaymentService() => _instance;
  PaymentService._internal();

  Future<String?> _idToken() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return null;
    return user.getIdToken();
  }

  Map<String, String> _headers(String token) => {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      };

  String _messageForReason(String reason) {
    switch (reason) {
      case 'unauthorized':
        return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      case 'plan_not_found':
        return 'Không tìm thấy gói này.';
      case 'plan_inactive':
        return 'Gói này hiện không được bán.';
      case 'invalid_price':
        return 'Giá gói chưa được cấu hình. Vui lòng thử lại sau.';
      case 'payment_not_configured':
        return 'Cổng thanh toán chưa được cấu hình. Vui lòng thử lại sau.';
      case 'bad_request':
        return 'Yêu cầu không hợp lệ.';
      default:
        return 'Không tạo được đơn thanh toán. Vui lòng thử lại.';
    }
  }

  /// Tao don thanh toan. Server tu doc gia tu Firestore.
  Future<({String orderId, String payUrl, int amount, int months})> createOrder({
    required String planId,
    required int months,
  }) async {
    final token = await _idToken();
    if (token == null) {
      throw PaymentException('unauthorized', 'Bạn cần đăng nhập để thanh toán.');
    }

    late http.Response res;
    try {
      res = await http
          .post(
            ApiConfig.path('/api/payments/create'),
            headers: _headers(token),
            body: jsonEncode({'planId': planId, 'months': months}),
          )
          .timeout(const Duration(seconds: 25));
    } catch (e) {
      throw PaymentException('network', 'Không kết nối được máy chủ: $e');
    }

    Map<String, dynamic> data;
    try {
      data = jsonDecode(res.body) as Map<String, dynamic>;
    } catch (_) {
      throw PaymentException('server_error', 'Phản hồi máy chủ không hợp lệ.');
    }

    if (res.statusCode != 200 || data['ok'] != true) {
      final reason = (data['reason'] ?? 'server_error') as String;
      throw PaymentException(reason, _messageForReason(reason));
    }

    return (
      orderId: data['orderId'] as String,
      payUrl: data['payUrl'] as String,
      amount: (data['amount'] as num?)?.toInt() ?? 0,
      months: (data['months'] as num?)?.toInt() ?? months,
    );
  }

  /// Doc trang thai don hang. Dung de polling sau khi dong WebView.
  Future<PaymentStatus> getStatus(String orderId) async {
    final token = await _idToken();
    if (token == null) {
      throw PaymentException('unauthorized', 'Bạn cần đăng nhập.');
    }

    late http.Response res;
    try {
      res = await http
          .get(
            ApiConfig.path('/api/payments/status/$orderId'),
            headers: _headers(token),
          )
          .timeout(const Duration(seconds: 20));
    } catch (e) {
      throw PaymentException('network', 'Không kết nối được máy chủ: $e');
    }

    final data = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200 || data['ok'] != true) {
      final reason = (data['reason'] ?? 'server_error') as String;
      throw PaymentException(reason, _messageForReason(reason));
    }
    return PaymentStatus.fromJson(data);
  }

  /// Polling toi khi co ket qua cuoi cung (completed/failed) hoac het thoi gian.
  /// IPN co the den truoc hoac sau khi WebView dong.
  Future<PaymentStatus> waitForResult(
    String orderId, {
    Duration timeout = const Duration(seconds: 60),
    Duration interval = const Duration(seconds: 3),
  }) async {
    final deadline = DateTime.now().add(timeout);
    PaymentStatus last = PaymentStatus(orderId: orderId, status: 'pending');

    while (DateTime.now().isBefore(deadline)) {
      try {
        last = await getStatus(orderId);
        if (!last.isPending) return last;
      } on PaymentException catch (e) {
        if (e.reason == 'unauthorized') rethrow;
      }
      await Future.delayed(interval);
    }
    return last;
  }

  /// Thong diep tieng Viet cho ma loi VNPay.
  static String vnpayErrorMessage(String? code) {
    switch (code) {
      case '07':
        return 'Trừ tiền thành công nhưng giao dịch bị nghi ngờ gian lận.';
      case '09':
        return 'Thẻ/Tài khoản chưa đăng ký dịch vụ Internet Banking.';
      case '10':
        return 'Xác thực thông tin thẻ/tài khoản sai quá 3 lần.';
      case '11':
        return 'Đã hết thời gian chờ thanh toán.';
      case '12':
        return 'Thẻ/Tài khoản bị khoá.';
      case '13':
        return 'Mã OTP không chính xác.';
      case '24':
        return 'Bạn đã huỷ giao dịch.';
      case '51':
        return 'Tài khoản không đủ số dư.';
      case '65':
        return 'Tài khoản vượt quá hạn mức giao dịch trong ngày.';
      case '75':
        return 'Ngân hàng thanh toán đang bảo trì.';
      case '79':
        return 'Nhập sai mật khẩu quá số lần quy định.';
      case '99':
        return 'Lỗi không xác định.';
      case null:
      case '':
        return 'Giao dịch chưa hoàn tất.';
      default:
        return 'Thanh toán thất bại (mã $code).';
    }
  }
}
