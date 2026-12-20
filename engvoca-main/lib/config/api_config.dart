/// Cấu hình backend API.
///
/// Truyền lúc build:
///   flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
///   flutter build apk --dart-define=API_BASE_URL=https://engvoca-api.onrender.com
///
/// Lưu ý địa chỉ máy ảo:
///  - Android emulator: 10.0.2.2 = localhost của máy thật
///  - iOS simulator:    http://localhost:3000
///  - Máy thật:         http://<IP-LAN-cua-may-tinh>:3000
class ApiConfig {
  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3000',
  );

  static Uri path(String p, [Map<String, String>? query]) {
    final uri = Uri.parse('$baseUrl$p');
    if (query == null || query.isEmpty) return uri;
    return uri.replace(queryParameters: query);
  }
}
