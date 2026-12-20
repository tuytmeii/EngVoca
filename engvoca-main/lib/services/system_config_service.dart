import 'dart:async';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'notification_service.dart';

class SystemConfigService extends ChangeNotifier {
  final FirebaseFirestore _db = FirebaseFirestore.instance;

  Map<String, dynamic> _featureFlags = {};
  List<Map<String, dynamic>> _activeAnnouncements = [];
  List<Map<String, dynamic>> _inboxAnnouncements = [];
  List<Map<String, dynamic>> _userNotifications = [];
  Set<String> _readAnnouncementIds = {};
  String? _boundUid;
  StreamSubscription<User?>? _authSub;
  StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? _userNotifSub;

  // Track dismissed announcement IDs for popup/bottom_sheet so they show only once per session
  final Set<String> _sessionDismissed = {};

  Map<String, dynamic> get featureFlags => _featureFlags;
  List<Map<String, dynamic>> get activeAnnouncements => _activeAnnouncements;

  List<Map<String, dynamic>> get inboxNotifications {
    final combined = <Map<String, dynamic>>[
      ..._userNotifications.map((item) => {
            ...item,
            'source': 'user',
            'isRead': item['read'] == true,
          }),
      ..._inboxAnnouncements.map((item) => {
            ...item,
            'source': 'announcement',
            'isRead': _readAnnouncementIds.contains(item['id']),
          }),
    ];
    combined.sort((a, b) {
      final readA = a['isRead'] == true ? 1 : 0;
      final readB = b['isRead'] == true ? 1 : 0;
      if (readA != readB) return readA.compareTo(readB);
      final pA = (a['priority'] as num?)?.toInt() ?? 0;
      final pB = (b['priority'] as num?)?.toInt() ?? 0;
      return pA.compareTo(pB);
    });
    return combined;
  }

  int get unreadNotificationCount =>
      inboxNotifications.where((n) => n['isRead'] != true).length;

  SystemConfigService() {
    _initListeners();
  }

  void _initListeners() {
    // 1. Lắng nghe Feature Flags
    _db.collection('config').doc('featureFlags').snapshots().listen((snapshot) {
      if (snapshot.exists && snapshot.data() != null) {
        _featureFlags = snapshot.data()!['flags'] ?? {};
        notifyListeners();
      }
    });

    // 2. Lắng nghe Announcements
    _db
        .collection('announcements')
        .where('isActive', isEqualTo: true)
        .snapshots()
        .listen((snapshot) async {
      final today = DateTime.now();
      final todayStr =
          "${today.year}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}";
      final prefs = await SharedPreferences.getInstance();

      final currentLevel = await _currentUserLevel();
      final activeList = <Map<String, dynamic>>[];
      final inboxList = <Map<String, dynamic>>[];

      for (final doc in snapshot.docs) {
        final ann = <String, dynamic>{...doc.data(), 'id': doc.id};
        if (ann['deleted'] == true) continue;
        if (!_matchesScheduleAndAudience(ann, todayStr, currentLevel)) continue;

        inboxList.add(ann);

        // Deliver as native OS notification (once per announcement ID on mobile)
        if (!kIsWeb) {
          unawaited(
            NotificationService.instance.deliverAnnouncementNotification(
              announcementId: doc.id,
              title: (ann['title'] as String?) ?? 'Thông báo EngVoca',
              body: (ann['message'] as String?) ?? '',
              deepLink: ann['deepLink']?.toString(),
            ),
          );
        }

        if (_canPresentInApp(ann, prefs)) {
          activeList.add(ann);
        }
      }

      int byPriority(Map<String, dynamic> a, Map<String, dynamic> b) {
        final pA = (a['priority'] as num?)?.toInt() ?? 0;
        final pB = (b['priority'] as num?)?.toInt() ?? 0;
        return pA.compareTo(pB);
      }

      activeList.sort(byPriority);
      inboxList.sort(byPriority);

      _activeAnnouncements = activeList;
      _inboxAnnouncements = inboxList;
      notifyListeners();
    });

    // 3. Lắng nghe user notifications theo tài khoản đang đăng nhập
    _authSub = FirebaseAuth.instance.authStateChanges().listen((user) {
      _bindUserNotifications(user?.uid);
    });
    _bindUserNotifications(FirebaseAuth.instance.currentUser?.uid);
  }

  Future<void> _bindUserNotifications(String? uid) async {
    if (_boundUid == uid) return;
    _boundUid = uid;
    await _userNotifSub?.cancel();
    _userNotifSub = null;

    if (uid == null || uid.isEmpty) {
      _userNotifications = [];
      _readAnnouncementIds = {};
      notifyListeners();
      return;
    }

    final prefs = await SharedPreferences.getInstance();
    final savedRead = prefs.getStringList('read_anns_$uid') ?? const [];
    _readAnnouncementIds = savedRead.toSet();
    notifyListeners();

    _userNotifSub = _db
        .collection('users')
        .doc(uid)
        .collection('notifications')
        .limit(20)
        .snapshots()
        .listen((snapshot) {
      _userNotifications = snapshot.docs
          .map((doc) => <String, dynamic>{...doc.data(), 'id': doc.id})
          .toList();
      notifyListeners();
    }, onError: (_) {
      _userNotifications = [];
    });
  }

  bool _matchesScheduleAndAudience(
    Map<String, dynamic> ann,
    String todayStr,
    int currentLevel,
  ) {
    final startDate = ann['startDate'] as String?;
    final endDate = ann['endDate'] as String?;
    if (startDate != null && startDate.compareTo(todayStr) > 0) return false;
    if (endDate != null && endDate.compareTo(todayStr) < 0) return false;

    final targetPlatform =
        (ann['targetPlatform'] as String? ?? 'all').toLowerCase();
    if (targetPlatform != 'all' && !kIsWeb) {
      if (targetPlatform == 'android' &&
          defaultTargetPlatform != TargetPlatform.android) return false;
      if (targetPlatform == 'ios' &&
          defaultTargetPlatform != TargetPlatform.iOS) return false;
      if (targetPlatform == 'web') return false;
    }

    if (currentLevel < _parseTargetLevel(ann['targetMinLevel'])) return false;
    return true;
  }

  bool _canPresentInApp(Map<String, dynamic> ann, SharedPreferences prefs) {
    final showOnlyOnce = ann['showOnlyOnce'] == true;
    if (showOnlyOnce && prefs.getBool('dismissed_ann_${ann['id']}') == true) {
      return false;
    }
    if (!showOnlyOnce) {
      final cooldownHours = (ann['cooldownHours'] as num?)?.toInt() ?? 0;
      final lastDismiss = prefs.getInt('dismiss_time_${ann['id']}') ?? 0;
      if (cooldownHours > 0 &&
          lastDismiss > 0 &&
          DateTime.now().millisecondsSinceEpoch - lastDismiss <
              cooldownHours * 3600 * 1000) {
        return false;
      }
    }
    return true;
  }

  int _parseTargetLevel(dynamic value) {
    if (value is num) return value.toInt().clamp(1, 100);
    final parsed = int.tryParse(value?.toString() ?? '');
    return (parsed ?? 1).clamp(1, 100);
  }

  Future<int> _currentUserLevel() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return 1;
    try {
      final snapshot = await _db.collection('users').doc(user.uid).get();
      final value = snapshot.data()?['level'];
      if (value is num) return value.toInt().clamp(1, 100);
      return int.tryParse(value?.toString() ?? '')?.clamp(1, 100) ?? 1;
    } catch (_) {
      return 1;
    }
  }

  /// Returns whether an announcement targets a given app screen.
  bool matchesScreen(Map<String, dynamic> announcement, String screen) {
    final raw = announcement['targetScreens'];
    if (raw == null) return true;
    final screens = raw is List
        ? raw.map((item) => item.toString().toLowerCase()).toSet()
        : raw
            .toString()
            .split(',')
            .map((item) => item.trim().toLowerCase())
            .toSet();
    return screens.isEmpty ||
        screens.contains('all') ||
        screens.contains(screen.toLowerCase());
  }

  Future<void> dismissAnnouncement(String announcementId) async {
    _sessionDismissed.add(announcementId);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('dismissed_ann_$announcementId', true);
    await prefs.setInt(
        'dismiss_time_$announcementId', DateTime.now().millisecondsSinceEpoch);
    await _markAnnouncementReadInternal(announcementId, prefs);
    // Remove from active popup list (stays in inboxNotifications)
    _activeAnnouncements.removeWhere((a) => a['id'] == announcementId);
    notifyListeners();
  }

  Future<void> _markAnnouncementReadInternal(
      String announcementId, SharedPreferences prefs) async {
    final uid = FirebaseAuth.instance.currentUser?.uid ?? 'guest';
    if (_readAnnouncementIds.add(announcementId)) {
      await prefs.setStringList('read_anns_$uid', _readAnnouncementIds.toList());
    }
  }

  Future<void> markNotificationRead(Map<String, dynamic> item) async {
    final id = item['id']?.toString() ?? '';
    if (id.isEmpty) return;
    if (item['source'] == 'announcement') {
      final prefs = await SharedPreferences.getInstance();
      await _markAnnouncementReadInternal(id, prefs);
      notifyListeners();
    } else {
      final uid = FirebaseAuth.instance.currentUser?.uid;
      if (uid != null && item['read'] != true) {
        try {
          await _db
              .collection('users')
              .doc(uid)
              .collection('notifications')
              .doc(id)
              .update({'read': true});
        } catch (_) {}
      }
    }
  }

  Future<void> markAllNotificationsRead() async {
    final prefs = await SharedPreferences.getInstance();
    final uid = FirebaseAuth.instance.currentUser?.uid;
    for (final ann in _inboxAnnouncements) {
      final id = ann['id']?.toString();
      if (id != null && id.isNotEmpty) {
        _readAnnouncementIds.add(id);
      }
    }
    await prefs.setStringList(
        'read_anns_${uid ?? 'guest'}', _readAnnouncementIds.toList());
    if (uid != null) {
      for (final item in _userNotifications) {
        if (item['read'] != true && item['id'] != null) {
          try {
            await _db
                .collection('users')
                .doc(uid)
                .collection('notifications')
                .doc(item['id'].toString())
                .update({'read': true});
          } catch (_) {}
        }
      }
    }
    notifyListeners();
  }

  /// Check if an announcement was dismissed this session (for popup/sheet)
  bool isDismissedThisSession(String announcementId) {
    return _sessionDismissed.contains(announcementId);
  }

  /// Kiểm tra xem một cờ tính năng có được bật không
  bool isFeatureEnabled(String flagKey, {bool defaultValue = false}) {
    if (_featureFlags.containsKey(flagKey)) {
      final entry = _featureFlags[flagKey];
      if (entry is Map) return entry['enabled'] == true;
      return entry == true;
    }
    return defaultValue;
  }

  @override
  void dispose() {
    _authSub?.cancel();
    _userNotifSub?.cancel();
    super.dispose();
  }
}
