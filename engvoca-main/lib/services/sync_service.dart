// ============================================
// FILE: lib/services/sync_service.dart - ADVANCED QUERY + SMART SYNC
// ============================================
import 'dart:async';
import 'dart:math' as math;
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../db/database_helper.dart';
import '../firebase/firebase_service.dart';
import '../models/user_word_progress.dart';
import '../models/practice_result.dart';
import '../models/user.dart';
import '../models/study_session.dart';
import 'settings_service.dart';
import 'notification_service.dart';
import 'gamification_service.dart';
import 'subscription_service.dart';
import '../models/content_update_info.dart';

class SyncService {
  final DatabaseHelper _dbHelper = DatabaseHelper.instance;
  final FirebaseService _firebaseService = FirebaseService();

  // Chỉ chạy một content sync tại một thời điểm: init, resume và pull-to-refresh
  // có thể gọi chồng nhau, chạy song song sẽ nhân đôi delta download và checkpoint.
  Future<ContentSyncStatus>? _contentSyncInFlight;
  DateTime _lastContentSyncStart = DateTime.fromMillisecondsSinceEpoch(0);
  static const int _contentSyncMinGapMs = 5000;

  static const String _lastSyncKey = 'last_sync_timestamp';
  static const String _localWordsVersionKey = 'local_words_version';
  static const String _localTopicsVersionKey = 'local_topics_version';
  static const String _lastContentCheckKey = 'last_content_check_at';

  String _userKey(String base, [String? userId]) {
    final uid = (userId != null && userId.isNotEmpty)
        ? userId
        : (_dbHelper.currentUserId ?? 'anonymous');
    return '${base}_$uid';
  }

  Timer? _autoSyncTimer;

  // ============================================
  // ✅ UPLOAD: Push local data lên Firebase
  // ============================================

  /// Upload local data lên Firebase
  Future<void> syncData(String userId) async {
    if (userId.isEmpty) {
      print('⚠️ Invalid userId, skipping sync');
      return;
    }

    try {
      print('📤 Starting upload to Firebase for user: $userId');

      // 1. Get all word progress from local database
      final progresses = await _dbHelper.getAllWordProgress();
      print('📤 Found ${progresses.length} word progress records locally');

      // 2. Sync word progress to Firebase in smaller batches
      if (progresses.isNotEmpty) {
        const batchSize = 20;
        for (var i = 0; i < progresses.length; i += batchSize) {
          final end = (i + batchSize > progresses.length)
              ? progresses.length
              : i + batchSize;
          final batch = progresses.sublist(i, end);

          try {
            await _firebaseService.syncWordProgress(userId, batch);
            print(
                '✅ Uploaded batch ${i ~/ batchSize + 1}: ${batch.length} records');
          } catch (e) {
            print('⚠️ Batch ${i ~/ batchSize + 1} failed: $e');
            // Continue with other batches instead of stopping entirely
          }
        }
      }

      // 3. ✅ ADVANCED QUERY: Compute aggregated stats from SQLite
      final aggregatedStats = await _computeAggregatedStats();

      // 4. Update user progress and full profile
      final topics = await _dbHelper.getParentTopics();
      final totalWords = topics.fold(0, (sum, topic) => sum + topic.wordCount);
      final learnedCount =
          topics.fold(0, (sum, topic) => sum + topic.learnedCount);

      // Get local user profile to push all stats (streak, xp, level, etc.)
      final localUserMap = await _dbHelper.getLocalUser(userId);
      if (localUserMap != null) {
        final localUser = User.fromMap(localUserMap);

        // ✅ FIX: Before upload, merge streak with Firebase (LWW)
        // Prevents local stale streak from overwriting a correct Firebase streak
        int uploadStreak = localUser.currentStreak;
        int uploadLongest = localUser.longestStreak;
        bool uploadGrace = localUser.usedGracePeriod;
        String? uploadLastStudy = localUser.lastStudyDate;

        final firebaseDoc = await _firebaseService.getUserDoc(userId);
        if (firebaseDoc != null) {
          final fbStreak = (firebaseDoc['currentStreak'] as num?)?.toInt() ?? 0;
          final fbLongest =
              (firebaseDoc['longestStreak'] as num?)?.toInt() ?? 0;
          final fbLastStudy = firebaseDoc['lastStudyDate']?.toString();
          final fbGrace = firebaseDoc['usedGracePeriod'] == true;

          // LWW for currentStreak based on lastStudyDate
          if (fbLastStudy != null &&
              (uploadLastStudy == null ||
                  fbLastStudy.compareTo(uploadLastStudy) > 0)) {
            uploadStreak = fbStreak;
            uploadGrace = fbGrace;
            uploadLastStudy = fbLastStudy;
          } else if (uploadLastStudy != null &&
              fbLastStudy != null &&
              uploadLastStudy == fbLastStudy) {
            // Same date: take the higher streak (both studied same day)
            uploadStreak = math.max(uploadStreak, fbStreak);
          }
          uploadLongest = math.max(uploadLongest, fbLongest);
        }

        // Keep server-owned subscription fields out of the full learning sync.
        // They are refreshed by SubscriptionService from Firestore/IPN.
        final updatedUser = localUser.copyWith(
          totalWords: totalWords,
          learnedWords: learnedCount,
          currentStreak: uploadStreak,
          longestStreak: uploadLongest,
          usedGracePeriod: uploadGrace,
          lastStudyDate: uploadLastStudy,
          lastLoginAt: DateTime.now(),
          topicProgress: aggregatedStats['topicProgress'] as Map<String, int>,
          totalReviews: aggregatedStats['totalReviews'] as int,
          totalLapses: aggregatedStats['totalLapses'] as int,
          lastChangeSource: 'mobile',
        );

        // Push full user profile to Firebase
        await _firebaseService.updateUser(updatedUser);
        print(
            '✅ Updated full user profile (streak: ${updatedUser.currentStreak}, level: ${updatedUser.level})');
        print(
            '✅ Aggregated stats pushed: topics=${(aggregatedStats['topicProgress'] as Map).length}, '
            'reviews=${aggregatedStats['totalReviews']}, lapses=${aggregatedStats['totalLapses']}');

        // ✅ Also update local SQLite users.words_learned to stay in sync
        final db = await _dbHelper.database;
        await db.update(
          'users',
          {'words_learned': learnedCount},
          where: 'id = ?',
          whereArgs: [userId],
        );
      } else {
        // Fallback if local user not found
        await _firebaseService.updateUserProgress(
            userId, totalWords, learnedCount);
        // Still push aggregated stats separately
        await _firebaseService.updateAggregatedStats(
          userId,
          topicProgress: aggregatedStats['topicProgress'] as Map<String, int>,
          totalReviews: aggregatedStats['totalReviews'] as int,
          totalLapses: aggregatedStats['totalLapses'] as int,
        );
        print('✅ Updated progress only: $learnedCount / $totalWords');
      }

      // ✅ Push dailyWordCounts for Web Heatmap & Charts
      final dailyWordCounts = await _dbHelper.getWordsLearnedPerDay(180);
      if (dailyWordCounts.isNotEmpty) {
        await _firebaseService.updateDailyWordCounts(userId, dailyWordCounts);
      }

      // ✅ 5. Sync Practice History
      final practiceHistory = await _dbHelper.getPracticeHistory();
      if (practiceHistory.isNotEmpty) {
        for (final practice in practiceHistory) {
          await _firebaseService.syncPracticeResult(userId, practice);
        }
        print('✅ Uploaded ${practiceHistory.length} practice records');
      }

      // ✅ 6. Sync Notification Settings
      final settingsService = SettingsService.instance;
      await _firebaseService.updateNotificationSettings(userId, {
        'studyReminderEnabled': settingsService.getStudyReminderEnabled(),
        'studyReminderHour': settingsService.getStudyReminderHour(),
        'studyReminderMinute': settingsService.getStudyReminderMinute(),
        'reviewReminderEnabled': settingsService.getReviewReminderEnabled(),
        'reviewReminderHour': settingsService.getReviewReminderHour(),
        'reviewReminderMinute': settingsService.getReviewReminderMinute(),
      });
      print('✅ Uploaded notification settings');

      // ✅ 7. Sync Study Time History (local to Cloud)
      final studyHistory = await _dbHelper.getStudyTimeHistory();
      if (studyHistory.isNotEmpty) {
        for (final entry in studyHistory) {
          final date = entry['date'] as String;
          final seconds = entry['study_time_seconds'] as int;
          final goalMinutes = entry['goal_minutes'] as int;
          await _firebaseService.saveStudyTimeEntry(
              userId, date, seconds, goalMinutes);
        }
        print('✅ Uploaded ${studyHistory.length} study time entries');
      }

      // ✅ 8. Sync Badges
      final unlockedBadges = await _dbHelper.getUnlockedBadgesMap(userId);
      if (unlockedBadges.isNotEmpty) {
        await _firebaseService.syncBadges(userId, unlockedBadges);
        print('✅ Uploaded ${unlockedBadges.length} badges');
      }

      // ✅ 9. Sync Counters
      final counterKeys = ['story_count', 'chat_count', 'quiz_completed'];
      final counters = <String, int>{};
      for (final key in counterKeys) {
        counters[key] = await _dbHelper.getCounter(userId, key);
      }
      await _firebaseService.syncCounters(userId, counters);
      print('✅ Uploaded counters: $counters');

      // ✅ 10. Update sync metadata (server timestamp)
      await _firebaseService.updateSyncMetadata(userId, 'mobile');

      // Save last sync time locally
      await _saveLastSyncTime();
    } catch (e) {
      print('❌ Upload sync error: $e');
      rethrow;
    }
  }

  // ============================================
  // ✅ ADVANCED QUERY: Compute Topic Progress + Memory Stats from SQLite
  // ============================================

  /// Scan SQLite to compute absolute aggregated stats.
  /// Uses status >= 2 in user_word_progress (consistent with Web counting).
  /// Returns { topicProgress: Map<String,int>, totalReviews: int, totalLapses: int }
  Future<Map<String, dynamic>> _computeAggregatedStats() async {
    try {
      final db = await _dbHelper.database;
      final topicIdCol = _dbHelper.topicIdColumn;

      // 1. Count learned words (status >= 2) per PARENT topic
      // Join: user_word_progress → words → topics to find parent
      final topicResults = await db.rawQuery('''
        SELECT 
          COALESCE(t.parent_id, t.id) as parent_topic_id,
          COUNT(*) as learned_count
        FROM user_word_progress p
        JOIN words w ON p.word_id = w.id
        JOIN topics t ON w.$topicIdCol = t.id
        WHERE p.status >= 2
        GROUP BY parent_topic_id
      ''');

      final Map<String, int> topicProgress = {};
      for (final row in topicResults) {
        final parentId = row['parent_topic_id'] as String?;
        final count = row['learned_count'] as int? ?? 0;
        if (parentId != null && parentId.isNotEmpty) {
          topicProgress[parentId] = count;
        }
      }

      // 2. Compute total reviews and total lapses (absolute count from SQLite)
      final statsResult = await db.rawQuery('''
        SELECT 
          COALESCE(SUM(review_count), 0) as total_reviews,
          COALESCE(SUM(lapses), 0) as total_lapses
        FROM user_word_progress
      ''');

      int totalReviews = 0;
      int totalLapses = 0;
      if (statsResult.isNotEmpty) {
        totalReviews =
            (statsResult.first['total_reviews'] as num?)?.toInt() ?? 0;
        totalLapses = (statsResult.first['total_lapses'] as num?)?.toInt() ?? 0;
      }

      print(
          '📊 Aggregated stats: ${topicProgress.length} topics, $totalReviews reviews, $totalLapses lapses');
      return {
        'topicProgress': topicProgress,
        'totalReviews': totalReviews,
        'totalLapses': totalLapses,
      };
    } catch (e) {
      print('❌ Error computing aggregated stats: $e');
      return {
        'topicProgress': <String, int>{},
        'totalReviews': 0,
        'totalLapses': 0,
      };
    }
  }

  // ============================================
  // ✅ DOWNLOAD: Firebase data về local (Delta Sync)
  // ============================================

  /// Download Firebase data về local (supports Delta Sync)
  /// Sử dụng LWW (Last Write Wins) conflict resolution chuẩn.
  Future<void> downloadProgress(String userId, {bool deltaOnly = true}) async {
    if (userId.isEmpty) {
      print('⚠️ Invalid userId, skipping download');
      return;
    }

    try {
      print('📥 Starting download (delta=$deltaOnly) for user: $userId');

      // ✅ 1. Lấy user info từ Firebase và cập nhật SQLite
      final firebaseUser = await _firebaseService.getUser(userId);
      if (firebaseUser != null) {
        print(
            '📥 Firebase user data: totalWords=${firebaseUser.totalWords}, learnedWords=${firebaseUser.learnedWords}, streak=${firebaseUser.currentStreak}, longest=${firebaseUser.longestStreak}');
        final serverUserDoc = await _firebaseService.getUserDoc(userId);
        final resetRaw = serverUserDoc?['learningResetAt'];
        DateTime? serverResetAt;
        if (resetRaw is Timestamp) {
          serverResetAt = resetRaw.toDate();
        } else if (resetRaw is String) {
          serverResetAt = DateTime.tryParse(resetRaw);
        }
        final prefs = await SharedPreferences.getInstance();
        final localResetMillis = prefs.getInt('learning_reset_at_$userId') ?? 0;
        if (serverResetAt != null &&
            serverResetAt.millisecondsSinceEpoch > localResetMillis) {
          await _dbHelper.clearLearningProgress();
          await prefs.setInt('learning_reset_at_$userId',
              serverResetAt.millisecondsSinceEpoch);
          print('🧹 Applied server learning reset before merging progress');
        }

        final localUserMap = await _dbHelper.getLocalUser(userId);
        int newTotalPoints = firebaseUser.totalXp;
        int newLearnedWords = firebaseUser.learnedWords;
        int newStreak = firebaseUser.currentStreak;
        int newLongestStreak = firebaseUser.longestStreak;
        int newLevel = firebaseUser.level;

        if (localUserMap != null) {
          final localXp = localUserMap['total_points'] as int? ?? 0;
          final localLearned = localUserMap['words_learned'] as int? ?? 0;
          final localStreak = localUserMap['streak_days'] as int? ?? 0;
          final localLongest = localUserMap['longest_streak'] as int? ?? 0;
          final localLevel = localUserMap['level'] as int? ?? 1;

          // Merge to prevent local data loss (e.g., from seed data) when syncing
          newTotalPoints = math.max(localXp, firebaseUser.totalXp);
          newLearnedWords = math.max(localLearned, firebaseUser.learnedWords);

          // ✅ FIX: currentStreak uses LWW (last writer wins) based on lastStudyDate,
          // NOT math.max(). Streak CAN legitimately decrease (reset to 0).
          // longestStreak uses max() because it can only grow.
          final localLastStudy = localUserMap['last_study_date'] as String?;
          final firebaseLastStudy = firebaseUser.lastStudyDate;
          if (firebaseLastStudy != null &&
              (localLastStudy == null ||
                  firebaseLastStudy.compareTo(localLastStudy) >= 0)) {
            // Firebase has same or newer lastStudyDate → trust Firebase streak
            newStreak = firebaseUser.currentStreak;
          } else {
            // Local has newer lastStudyDate → keep local streak
            newStreak = localStreak;
          }
          newLongestStreak = math.max(localLongest, firebaseUser.longestStreak);
          newLevel = math.max(localLevel, firebaseUser.level);
        }

        // Sync user stats từ Firebase → SQLite
        await _dbHelper.upsertUser(
          id: userId,
          name: firebaseUser.displayName,
          email: firebaseUser.email,
          avatarUrl: firebaseUser.avatar,
          level: newLevel,
          totalPoints: newTotalPoints,
          wordsLearned: newLearnedWords,
          streakDays: newStreak,
          longestStreak: newLongestStreak,
          usedGracePeriod: firebaseUser.usedGracePeriod,
          learningLevel: firebaseUser.learningLevel,
          selectedTopics: firebaseUser.selectedTopics?.join(','),
          dailyGoal: firebaseUser.dailyGoal,
          isOnboarded: firebaseUser.isOnboarded,
          lastStudyDate: firebaseUser.lastStudyDate,
        );
        print(
            '✅ Synced Firebase user stats → SQLite (Merged XP: $newTotalPoints)');
      }

      // ✅ 2. Lấy word progress từ Firebase (Delta or Full)
      List<Map<String, dynamic>> cloudProgresses;
      final hasLocalProgress = await _dbHelper.hasLocalWordProgress();

      if (deltaOnly && hasLocalProgress) {
        final lastSync = await getLastSyncTime(userId: userId);
        if (lastSync != null) {
          // Delta Sync: only fetch records changed since last sync
          cloudProgresses =
              await _firebaseService.getWordProgressSince(userId, lastSync);
          print('📥 Delta sync: ${cloudProgresses.length} changed records');
        } else {
          // First time sync for this user: download everything
          cloudProgresses = await _firebaseService.getWordProgressList(userId);
          print('📥 First sync: ${cloudProgresses.length} total records');
        }
      } else {
        // Forced full download (or local progress table is empty)
        cloudProgresses = await _firebaseService.getWordProgressList(userId);
        print('📥 Full download: ${cloudProgresses.length} total records');
      }

      if (cloudProgresses.isEmpty) {
        print('⚠️ No progress found on Firebase');
        await _dbHelper.syncLearnedFlagsFromProgress();
        await _dbHelper.updateTopicCounts();
        await _saveLastSyncTime(userId: userId);
        return;
      }

      // ✅ 3. Update local database (LWW conflict resolution)
      int successCount = 0;
      int skipCount = 0;
      int errorCount = 0;
      int webXpEarnedToday = 0;
      int webWordsReviewedToday = 0;
      final now = DateTime.now();

      for (var data in cloudProgresses) {
        try {
          final wordId =
              data['word_id'] as String? ?? data['wordId'] as String?;
          if (wordId == null) continue;

          final cloudProgress = UserWordProgress.fromMap(data);
          final localProgress = await _dbHelper.getWordProgress(wordId);

          // ✅ LWW Conflict Resolution: chỉ ghi đè khi cloud mới hơn
          if (localProgress != null) {
            final localTime = localProgress.updatedAt ??
                localProgress.lastReviewDate ??
                DateTime.fromMillisecondsSinceEpoch(0);
            final cloudTime = cloudProgress.updatedAt ??
                cloudProgress.lastReviewDate ??
                DateTime.fromMillisecondsSinceEpoch(0);

            final cloudIsNewerByReviews =
                cloudProgress.reviewCount > localProgress.reviewCount;
            final cloudIsNewerByTime = cloudTime.isAfter(localTime);

            if (!cloudIsNewerByReviews && !cloudIsNewerByTime) {
              skipCount++;
              continue;
            }
          }

          // ✅ Caculate XP if activity was done today on Web
          final cloudTime = cloudProgress.updatedAt ??
              cloudProgress.lastReviewDate ??
              DateTime.fromMillisecondsSinceEpoch(0);
          final isToday = cloudTime.year == now.year &&
              cloudTime.month == now.month &&
              cloudTime.day == now.day;

          if (isToday) {
            if (localProgress == null) {
              webXpEarnedToday += (cloudProgress.status >= 2)
                  ? 15
                  : (cloudProgress.reviewCount * 3);
              webWordsReviewedToday +=
                  cloudProgress.reviewCount > 0 ? cloudProgress.reviewCount : 1;
            } else {
              if (localProgress.status < 2 && cloudProgress.status >= 2) {
                webXpEarnedToday += 15;
                webWordsReviewedToday += 1;
              } else if (cloudProgress.reviewCount >
                  localProgress.reviewCount) {
                int diff =
                    cloudProgress.reviewCount - localProgress.reviewCount;
                webXpEarnedToday += diff * 3;
                webWordsReviewedToday += diff;
              }
            }
          }

          // ✅ Handle custom words saved from Web Portal FIRST (so word exists before marking)
          if (data.containsKey('word') && data['word'] != null) {
            final wordText = data['word'] as String;
            final meaning = data['meaning'] as String? ?? 'Không có nghĩa';
            final pronunciation = data['pronunciation'] as String? ?? '';

            // Upsert into words table BEFORE marking as learned
            await _dbHelper.upsertCustomWord(
              id: wordId,
              word: wordText,
              meaning: meaning,
              pronunciation: pronunciation,
            );
          }

          // Update local with cloud progress
          await _dbHelper.upsertWordProgress(cloudProgress);
          // Đánh dấu đã học cho mọi từ có tiến độ học (status > 0 hoặc repetition > 0)
          if (cloudProgress.status > 0 || cloudProgress.repetition > 0) {
            await _dbHelper.markWordAsLearned(wordId);
          }

          successCount++;
        } catch (e) {
          errorCount++;
          print('⚠️ Error processing progress record: $e');
        }
      }

      print(
          '✅ Download complete: $successCount updated, $skipCount skipped, $errorCount errors');

      // ✅ Create a dummy StudySession to award "Today's XP" from Web activity
      if (webXpEarnedToday > 0) {
        await GamificationService()
            .addXp(userId, webXpEarnedToday, source: 'web_sync');
        await _dbHelper.insertStudySession(StudySession(
          sessionId: 'web_sync_${now.millisecondsSinceEpoch}',
          date: now,
          xpEarned: webXpEarnedToday,
          wordsReviewed: webWordsReviewedToday,
          accuracyRate: 1.0,
        ));
        print(
            '🎉 Awarded $webXpEarnedToday XP for $webWordsReviewedToday words learned/reviewed on Web today!');
      }

      // ✅ 4. Sync learned flags & update topic counts
      await _dbHelper.syncLearnedFlagsFromProgress();
      await _dbHelper.updateTopicCounts();
      print('✅ Updated local topic counts');

      // ✅ 4b. Sync users.words_learned with actual topic counts
      // Cần làm vì downloadProgress ban đầu ghi giá trị cũ từ Firebase vào SQLite
      // nhưng sau khi download progress + updateTopicCounts, số thực tế có thể khác
      final freshTopics = await _dbHelper.getParentTopics();
      final freshLearnedCount =
          freshTopics.fold(0, (sum, t) => sum + t.learnedCount);
      final db = await _dbHelper.database;
      await db.update(
        'users',
        {'words_learned': freshLearnedCount},
        where: 'id = ?',
        whereArgs: [userId],
      );
      print('✅ Synced users.words_learned = $freshLearnedCount (from topics)');

      // ✅ 5. Download & Restore Notification Settings
      final cloudSettings =
          await _firebaseService.getNotificationSettings(userId);
      if (cloudSettings != null) {
        final settingsService = SettingsService.instance;

        // Setup values
        await settingsService.setStudyReminderEnabled(
            cloudSettings['studyReminderEnabled'] ?? true);
        await settingsService.setStudyReminderTime(
          cloudSettings['studyReminderHour'] ?? 20,
          cloudSettings['studyReminderMinute'] ?? 0,
        );
        await settingsService.setReviewReminderEnabled(
            cloudSettings['reviewReminderEnabled'] ?? true);
        await settingsService.setReviewReminderTime(
          cloudSettings['reviewReminderHour'] ?? 8,
          cloudSettings['reviewReminderMinute'] ?? 0,
        );

        // Reschedule notifications base on new settings
        await NotificationService.instance.scheduleStudyReminder(
          cloudSettings['studyReminderHour'] ?? 20,
          cloudSettings['studyReminderMinute'] ?? 0,
        );
        await NotificationService.instance.scheduleReviewReminder(
          hour: cloudSettings['reviewReminderHour'] ?? 8,
          minute: cloudSettings['reviewReminderMinute'] ?? 0,
        );
        print('✅ Downloaded and restored notification settings');
      }

      // ✅ 6. Download Practice History
      final practiceRecords = await _firebaseService.getPracticeHistory(userId);
      if (practiceRecords.isNotEmpty) {
        for (final record in practiceRecords) {
          final practiceResult = PracticeResult.fromMap(record);
          await _dbHelper.savePracticeResult(practiceResult);
        }
        print(
            '✅ Downloaded ${practiceRecords.length} practice records into SQLite');
      }

      // ✅ 7. Download Study Time History
      final studyTimeRecords =
          await _firebaseService.getStudyTimeHistory(userId);
      if (studyTimeRecords.isNotEmpty) {
        for (final record in studyTimeRecords) {
          final date = record['date'] as String;
          final seconds = record['studyTimeSeconds'] as int;
          final goalMinutes = record['goalMinutes'] as int;
          await _dbHelper.saveStudyTimeEntry(date, seconds, goalMinutes);
        }
        print(
            '✅ Downloaded ${studyTimeRecords.length} study time entries into SQLite');
      }

      // ✅ 8. Download Badges
      final cloudBadges = await _firebaseService.getBadges(userId);
      if (cloudBadges.isNotEmpty) {
        for (final badge in cloudBadges) {
          final badgeId = badge['badge_id'] as String?;
          if (badgeId != null) {
            await _dbHelper.unlockBadge(userId, badgeId);
          }
        }
        print('✅ Downloaded ${cloudBadges.length} badges');
      }

      // ✅ 9. Download Counters
      final cloudCounters = await _firebaseService.getCounters(userId);
      if (cloudCounters.isNotEmpty) {
        for (final entry in cloudCounters.entries) {
          final localVal = await _dbHelper.getCounter(userId, entry.key);
          // Lấy giá trị lớn hơn (merge)
          if (entry.value > localVal) {
            // Set counter to cloud value
            for (int i = localVal; i < entry.value; i++) {
              await _dbHelper.incrementCounter(userId, entry.key);
            }
          }
        }
        print('✅ Merged counters from Firebase: $cloudCounters');
      }

      await _saveLastSyncTime(userId: userId);
    } catch (e) {
      print('❌ Download error: $e');
      rethrow;
    }
  }

  // ============================================
  // ✅ SMART SYNC: Check if Web has newer data
  // ============================================

  /// Check if there are changes from Web that need to be downloaded.
  /// Returns a SmartSyncResult with whether sync is needed and info about the source.
  /// This costs only 1 Firebase Read (getUserDoc).
  Future<SmartSyncResult> checkForWebChanges(String userId) async {
    try {
      final serverDoc = await _firebaseService.getUserDoc(userId);
      if (serverDoc == null) {
        return SmartSyncResult(needsSync: false, reason: 'No server data');
      }

      final serverSource =
          serverDoc['lastChangeSource'] as String? ?? 'unknown';

      // Parse server timestamp
      DateTime? serverSyncedAt;
      final rawTs = serverDoc['lastSyncedAt'];
      if (rawTs is Timestamp) {
        serverSyncedAt = rawTs.toDate();
      } else if (rawTs is String) {
        serverSyncedAt = DateTime.tryParse(rawTs);
      }

      if (serverSyncedAt == null) {
        return SmartSyncResult(needsSync: false, reason: 'No server timestamp');
      }

      // Compare with local last sync time
      final localSyncTime = await getLastSyncTime(userId: userId);

      if (localSyncTime == null) {
        // Never synced before → need full download
        return SmartSyncResult(
          needsSync: true,
          reason: 'First time sync',
          source: serverSource,
          serverTime: serverSyncedAt,
        );
      }

      // ✅ Only suggest sync if server is newer AND change came from web
      if (serverSyncedAt.isAfter(localSyncTime) && serverSource == 'web') {
        return SmartSyncResult(
          needsSync: true,
          reason: 'Web has newer data',
          source: serverSource,
          serverTime: serverSyncedAt,
        );
      }

      return SmartSyncResult(
          needsSync: false, reason: 'Local data is up to date');
    } catch (e) {
      print('❌ Smart sync check error: $e');
      return SmartSyncResult(needsSync: false, reason: 'Error: $e');
    }
  }

  // ============================================
  // ✅ SMART CONTENT SYNC (Phase 4)
  // ============================================

  /// Kiểm tra xem có bản cập nhật hay không và trả về quyết định UX (Patch, Minor, Major).
  /// Chỉ tốn rất ít Read (1 cho version, 2 cho count aggregation).
  Future<ContentUpdateInfo> checkContentUpdateNeeded(
      {bool force = false}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final now = DateTime.now();
      final checkKey = _userKey(_lastContentCheckKey);
      final wordsVerKey = _userKey(_localWordsVersionKey);
      final topicsVerKey = _userKey(_localTopicsVersionKey);

      // Short cooldown (60s) when not forced (e.g. app resume) so cold starts
      // with force=true always see newly published admin updates immediately.
      if (!force) {
        final lastCheckMillis = prefs.getInt(checkKey) ?? 0;
        final lastCheck = DateTime.fromMillisecondsSinceEpoch(lastCheckMillis);
        if (now.difference(lastCheck).inSeconds < 60) {
          return ContentUpdateInfo(hasUpdate: false);
        }
      }

      // 1. Get system version
      final systemVer = await _firebaseService.getSystemContentVersion();
      if (systemVer == null) return ContentUpdateInfo(hasUpdate: false);

      final serverWordsVersion = systemVer['wordsVersion'] as int? ?? 1;
      final serverTopicsVersion = systemVer['topicsVersion'] as int? ?? 1;
      final serverPlansVersion = systemVer['plansVersion'] as int? ?? 1;
      final serverSchemaVersion = systemVer['schemaVersion'] as int? ?? 1;
      final title =
          systemVer['latestUpdateTitle'] as String? ?? 'Cập nhật nội dung';

      final localPlansVersion = prefs.getInt('local_plans_version') ?? 0;
      if (serverPlansVersion > localPlansVersion) {
        SubscriptionService().invalidatePlanCache();
        await SubscriptionService().getAllAiDailyLimits(forceRefresh: true);
        await prefs.setInt('local_plans_version', serverPlansVersion);
      }

      // Fresh installs / new user DBs must compare from version zero so the
      // published releases are downloaded instead of being skipped.
      int localWordsVersion = prefs.getInt(wordsVerKey) ?? 0;
      int localTopicsVersion = prefs.getInt(topicsVerKey) ?? 0;
      int localSchemaVersion = prefs.getInt('local_schema_version') ?? 1;

      // 2. Check if we need schema migration
      if (serverSchemaVersion > localSchemaVersion) {
        return ContentUpdateInfo(
          hasUpdate: true,
          uxType: UpdateUXType.major,
          title: title,
          requiresSchemaMigration: true,
        );
      }

      // 3. Check for regular updates
      if (serverWordsVersion <= localWordsVersion &&
          serverTopicsVersion <= localTopicsVersion) {
        await prefs.setInt(checkKey, now.millisecondsSinceEpoch);
        return ContentUpdateInfo(hasUpdate: false);
      }

      // 4. Get exact delta counts
      final counts = await _firebaseService.getDeltaCounts(
          localWordsVersion, localTopicsVersion);
      final deltaWords = counts['words'] ?? 0;
      final deltaTopics = counts['topics'] ?? 0;
      final totalChanges = deltaWords + deltaTopics;

      // 5. UX Escalation Logic
      UpdateUXType uxType = UpdateUXType.patch;
      if (totalChanges > 100 || deltaTopics > 5) {
        uxType = UpdateUXType.major;
      } else if (totalChanges >= 20) {
        uxType = UpdateUXType.minor;
      } else if (totalChanges > 0) {
        uxType = UpdateUXType.patch;
      }

      return ContentUpdateInfo(
        hasUpdate: totalChanges > 0,
        uxType: uxType,
        title: title,
        deltaWords: deltaWords,
        deltaTopics: deltaTopics,
      );
    } catch (e) {
      print('⚠️ Error in checkContentUpdateNeeded: $e');
      return ContentUpdateInfo(hasUpdate: false);
    }
  }

  // ============================================
  // CONTENT SYNC (Phase 3)
  // ============================================

  /// Download and sync content delta.
  /// LƯU Ý: Không dùng force parameter nữa, hãy dùng checkContentUpdateNeeded trước.
  Future<ContentSyncStatus> syncContentData({bool force = false}) async {
    // Đóng nối các lần gọi chồng: nếu sync đang chạy và lần gọi mới trong khoảng
    // gap an toàn thì trả về future đang chạy thay vì download trùng.
    final inFlight = _contentSyncInFlight;
    final sinceLast =
        DateTime.now().difference(_lastContentSyncStart).inMilliseconds;
    if (inFlight != null && sinceLast < _contentSyncMinGapMs) {
      print('⏭️ Content sync đã đang chạy, reuse future hiện tại');
      return inFlight;
    }

    final completerSync = _runContentSync(force: force);
    _contentSyncInFlight = completerSync;
    _lastContentSyncStart = DateTime.now();
    try {
      return await completerSync;
    } finally {
      if (identical(_contentSyncInFlight, completerSync)) {
        _contentSyncInFlight = null;
      }
    }
  }

  Future<ContentSyncStatus> _runContentSync({bool force = false}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final checkKey = _userKey(_lastContentCheckKey);
      final wordsVerKey = _userKey(_localWordsVersionKey);
      final topicsVerKey = _userKey(_localTopicsVersionKey);
      final lastCheckMillis = prefs.getInt(checkKey) ?? 0;
      final now = DateTime.now();

      // 1. Short cooldown unless force=true
      if (!force && lastCheckMillis > 0) {
        final lastCheck = DateTime.fromMillisecondsSinceEpoch(lastCheckMillis);
        if (now.difference(lastCheck).inSeconds < 60) {
          return ContentSyncStatus.idle; // Chưa đến lúc
        }
      }

      print('🔄 Bắt đầu kiểm tra cập nhật nội dung (Content Sync)...');

      // 2. Fetch System Content Version
      final systemVer = await _firebaseService.getSystemContentVersion();
      if (systemVer == null) {
        return ContentSyncStatus.failed;
      }

      final serverWordsVersion = systemVer['wordsVersion'] as int? ?? 1;
      final serverTopicsVersion = systemVer['topicsVersion'] as int? ?? 1;
      final serverPlansVersion = systemVer['plansVersion'] as int? ?? 1;

      final localPlansVer = prefs.getInt('local_plans_version') ?? 0;
      if (serverPlansVersion > localPlansVer) {
        SubscriptionService().invalidatePlanCache();
        await SubscriptionService().getAllAiDailyLimits(forceRefresh: true);
        await prefs.setInt('local_plans_version', serverPlansVersion);
      }

      // Version zero is the safe baseline for a fresh install. Starting at
      // version 1 can permanently skip the first published release.
      int localWordsVersion = prefs.getInt(wordsVerKey) ?? 0;
      int localTopicsVersion = prefs.getInt(topicsVerKey) ?? 0;

      bool hasUpdates = false;

      List<Map<String, dynamic>> topicsDelta = const [];
      List<Map<String, dynamic>> wordsDelta = const [];
      if (serverTopicsVersion > localTopicsVersion) {
        hasUpdates = true;
        topicsDelta = await _firebaseService.getTopicsDelta(localTopicsVersion);
      }
      if (serverWordsVersion > localWordsVersion) {
        hasUpdates = true;
        wordsDelta = await _firebaseService.getWordsDelta(localWordsVersion);
      }

      // Apply both deltas atomically. If either upsert fails, neither
      // checkpoint is advanced and the next retry can safely replay them.
      if (topicsDelta.isNotEmpty || wordsDelta.isNotEmpty) {
        await _dbHelper.upsertContentDelta(
            topics: topicsDelta, words: wordsDelta);
      }
      if (serverTopicsVersion > localTopicsVersion) {
        await prefs.setInt(topicsVerKey, serverTopicsVersion);
        print('✅ Đồng bộ xong ${topicsDelta.length} topics');
      }
      if (serverWordsVersion > localWordsVersion) {
        await prefs.setInt(wordsVerKey, serverWordsVersion);
        print('✅ Đồng bộ xong ${wordsDelta.length} words');
      }

      // Versioned repair: run once per local database generation rather than
      // rewriting every word on every content check.
      final learnedRepairKey =
          'is_learned_repair_v1_${_dbHelper.currentUserId ?? 'anonymous'}';
      if (prefs.getBool(learnedRepairKey) != true) {
        final db = await _dbHelper.database;
        await db.transaction((txn) async {
          await txn.rawUpdate('''
            UPDATE words SET is_learned = 0
            WHERE id IN (SELECT word_id FROM user_word_progress WHERE status > 0)
          ''');
          await txn.rawUpdate('''
            UPDATE words SET is_learned = 1
            WHERE id NOT IN (SELECT word_id FROM user_word_progress WHERE status > 0)
          ''');
        });
        await prefs.setBool(learnedRepairKey, true);
      }

      // 6. Cập nhật lại số đếm sau khi sync hoặc hotfix
      if (hasUpdates || force) {
        await _dbHelper.updateTopicCounts();
      }

      // 7. Schema migration versioned: chỉ nâng schema khi server yêu cầu và
      // mọi migration step đã chạy thành công; lỗi giữ version cũ để retry.
      final serverSchemaVersion = systemVer['schemaVersion'] as int? ?? 1;
      final localSchemaVersion = prefs.getInt('local_schema_version') ?? 1;
      if (serverSchemaVersion > localSchemaVersion) {
        await _runSchemaMigrations(
            from: localSchemaVersion, to: serverSchemaVersion);
        await prefs.setInt('local_schema_version', serverSchemaVersion);
        print('✅ Schema migrated v$localSchemaVersion → v$serverSchemaVersion');
      }

      // 8. Cập nhật mốc thời gian check
      await prefs.setInt(_userKey(_lastContentCheckKey), now.millisecondsSinceEpoch);

      return hasUpdates ? ContentSyncStatus.success : ContentSyncStatus.latest;
    } catch (e) {
      print('❌ Lỗi đồng bộ nội dung: $e');
      return ContentSyncStatus.failed;
    }
  }

  /// Chạy các migration step theo thứ tự từ `from` đến `to`. Mỗi step là idempotent;
  /// thêm migration mới bằng cách thêm case với số version cao hơn.
  Future<void> _runSchemaMigrations(
      {required int from, required int to}) async {
    final db = await _dbHelper.database;
    for (var v = from + 1; v <= to; v++) {
      print('🔧 Running schema migration v$v');
      switch (v) {
        case 2:
          // v2: đảm bảo index topic_id/word và cột deleted tồn tại (idempotent).
          await db.execute(
              'CREATE INDEX IF NOT EXISTS idx_words_topic ON words(topic_id, word)');
          await db.execute(
              'CREATE INDEX IF NOT EXISTS idx_words_deleted ON words(deleted, topic_id)');
          break;
        default:
          // Migration chưa định nghĩa: không có thao tác nào nhưng vẫn ghi nhận
          // version để không chạy lại; schema hiện tại tương thích vì các bước
          // cấu trúc đã được _verifyTables/_migrateTables xử lý lúc mở DB.
          print('ℹ️ No explicit migration step for schema v$v');
          break;
      }
    }
  }

  // ============================================
  // SYNC ORCHESTRATION
  // ============================================

  /// ✅ Full sync: Upload + Download (with Delta support)
  Future<void> fullSync(String userId) async {
    if (userId.isEmpty) {
      print('⚠️ Invalid userId, skipping full sync');
      return;
    }

    try {
      print('🔄 Starting full sync for user: $userId');

      // ✅ 1. Content Sync (Topics/Words)
      await syncContentData(force: true);

      // ✅ 2. ALWAYS download user profile (streak, xp, level) — cheap: 1 Read
      await downloadProgress(userId, deltaOnly: true);

      // ✅ 3. Upload local progress to Firebase
      await syncData(userId);

      print('✅ Full sync complete');
    } catch (e) {
      print('❌ Full sync error: $e');
      rethrow;
    }
  }

  /// Get last sync time
  Future<DateTime?> getLastSyncTime({String? userId}) async {
    final prefs = await SharedPreferences.getInstance();
    final timestamp = prefs.getInt(_userKey(_lastSyncKey, userId));
    if (timestamp == null) return null;
    return DateTime.fromMillisecondsSinceEpoch(timestamp);
  }

  /// Save last sync time
  Future<void> _saveLastSyncTime({String? userId}) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(
        _userKey(_lastSyncKey, userId), DateTime.now().millisecondsSinceEpoch);
    print('💾 Saved sync timestamp');
  }

  /// Check if sync is needed
  Future<bool> needsSync() async {
    final lastSync = await getLastSyncTime();
    if (lastSync == null) return true;

    final difference = DateTime.now().difference(lastSync);
    return difference.inHours >= 1;
  }

  /// ✅ Auto sync: Smart check first, then full sync (prevent data overwrite)
  Future<void> autoSync(String userId) async {
    if (await needsSync()) {
      print('⏰ Auto sync triggered — running full sync');
      await fullSync(userId);
    } else {
      print('⏭️ Skipping auto sync (too soon)');
    }
  }

  /// Force sync (ignore time check) — still uses Delta download
  Future<void> forceSync(String userId) async {
    print('🔨 Force sync triggered');
    await fullSync(userId);
  }

  // ============================================
  // AUTO-SYNC SCHEDULING
  // ============================================

  /// Start the auto-sync timer that checks every minute
  /// if current time matches the scheduled sync time
  void startAutoSyncTimer(String userId) {
    stopAutoSyncTimer();

    final settings = SettingsService.instance;
    if (!settings.getAutoSyncEnabled()) {
      print('⏭️ Auto-sync is disabled');
      return;
    }

    print('⏰ Starting auto-sync timer for user: $userId');

    _autoSyncTimer = Timer.periodic(const Duration(minutes: 1), (timer) {
      _checkAndAutoSync(userId);
    });
  }

  /// Stop the auto-sync timer
  void stopAutoSyncTimer() {
    _autoSyncTimer?.cancel();
    _autoSyncTimer = null;
  }

  /// Check if current time matches the scheduled sync time
  Future<void> _checkAndAutoSync(String userId) async {
    final settings = SettingsService.instance;
    if (!settings.getAutoSyncEnabled()) return;

    final now = DateTime.now();
    final targetHour = settings.getAutoSyncHour();
    final targetMinute = settings.getAutoSyncMinute();

    if (now.hour == targetHour && now.minute == targetMinute) {
      // Also check we haven't synced in the last 30 minutes to avoid double sync
      final lastSync = await getLastSyncTime();
      if (lastSync != null && now.difference(lastSync).inMinutes < 30) {
        return;
      }

      print('🔄 Scheduled auto-sync triggered at ${now.hour}:${now.minute}');
      try {
        await fullSync(userId);
        print('✅ Scheduled auto-sync complete');
      } catch (e) {
        print('❌ Scheduled auto-sync failed: $e');
      }
    }
  }
}

/// Result of a Smart Sync check
class SmartSyncResult {
  final bool needsSync;
  final String reason;
  final String? source;
  final DateTime? serverTime;

  SmartSyncResult({
    required this.needsSync,
    required this.reason,
    this.source,
    this.serverTime,
  });

  @override
  String toString() =>
      'SmartSyncResult(needsSync=$needsSync, reason=$reason, source=$source)';
}
