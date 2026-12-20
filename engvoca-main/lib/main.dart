import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'firebase_options.dart';
import 'app.dart';
import 'services/settings_service.dart';
import 'services/notification_service.dart';
import 'services/app_navigator.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Initialize Firebase
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );
  print('✅ Firebase initialized');

  // Initialize Settings Service
  await SettingsService.instance.init();
  print('✅ Settings Service initialized');

  // ✅ Notification Service
  try {
    NotificationService.instance.onNotificationTap = (payload) {
      final parts = payload.split('|');
      final deepLink = parts.length > 1 ? parts.sublist(1).join('|') : null;
      if (deepLink != null && deepLink.startsWith('/')) {
        appNavigatorKey.currentState?.pushNamed(deepLink);
      } else {
        appNavigatorKey.currentState?.pushNamed('/home');
      }
    };
    await NotificationService.instance.initialize();
    print('✅ Notification Service initialized');
  } catch (e) {
    print('⚠️ Notification Service failed (non-fatal): $e');
  }

  // Initialize Date Formatting for Vietnamese Locale (fl_chart)
  await initializeDateFormatting('vi_VN', null);
  print('✅ Date Formatting initialized');

  runApp(const MyApp());
}
