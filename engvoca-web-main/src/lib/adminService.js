/**
 * ═══════════════════════════════════════════════════════════
 * ADMIN SERVICE — All admin queries, writes, and audit logging
 * ═══════════════════════════════════════════════════════════
 *
 * Phase 1: Firebase Client SDK + Firestore Security Rules
 * All writes protected by rules checking role == "admin"
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  serverTimestamp,
  increment,
  arrayUnion,
  writeBatch,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";

// ════════════════════════════════════════════
//  IN-MEMORY TTL CACHE (tránh đọc lặp lại giữa các widget Admin)
// ════════════════════════════════════════════
const _adminCache = new Map(); // key -> { value, expiresAt }
const _adminInFlight = new Map(); // key -> Promise

async function cachedAdminFetch(key, ttlMs, fetcher) {
  const now = Date.now();
  const hit = _adminCache.get(key);
  if (hit && hit.expiresAt > now) return hit.value;
  if (_adminInFlight.has(key)) return _adminInFlight.get(key);

  const promise = (async () => {
    try {
      const value = await fetcher();
      _adminCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    } finally {
      _adminInFlight.delete(key);
    }
  })();
  _adminInFlight.set(key, promise);
  return promise;
}

function invalidateAdminCache(keyOrPrefix) {
  for (const key of _adminCache.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      _adminCache.delete(key);
    }
  }
}

async function _getUsersSampleDocs(maxCount = 200) {
  return cachedAdminFetch(`users:sample:${maxCount}`, 60_000, async () => {
    const snap = await getDocs(query(collection(db, "users"), limit(maxCount)));
    return snap.docs;
  });
}

async function _getAllUsersDocs() {
  return cachedAdminFetch("users:all", 60_000, async () => {
    const snap = await getDocs(collection(db, "users"));
    return snap.docs;
  });
}

async function _getAllPaymentsDocs() {
  return cachedAdminFetch("payments:all", 60_000, async () => {
    const snap = await getDocs(collection(db, "payments"));
    return snap.docs;
  });
}

// ════════════════════════════════════════════
//  AUDIT LOG
// ════════════════════════════════════════════

/**
 * Write an immutable audit log entry
 */
export async function writeAuditLog(adminUid, action, targetId, details = {}) {
  try {
    await addDoc(collection(db, "adminLogs"), {
      adminUid,
      action,
      targetId: targetId || null,
      details,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
    // Don't throw — audit log failure shouldn't block admin actions
  }
}

/**
 * Helper: Record a pending change for the Release Pipeline
 */
async function _recordPendingChange(type, count, summaryText) {
  const ref = doc(db, "system", "pendingRelease");
  
  // Initialize document structure using FieldValue.increment
  const updates = {
    updatedAt: serverTimestamp()
  };
  
  if (type === "topicsVersion") {
    updates.pendingTopicsCount = increment(count);
  } else if (type === "wordsVersion") {
    updates.pendingWordsCount = increment(count);
  }
  
  if (summaryText) {
    const timeString = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    updates.changesSummary = arrayUnion(`[${timeString}] ${summaryText}`);
  }
  
  await setDoc(ref, updates, { merge: true });
}

/**
 * Commit a version bump (Publish)
 */
export async function commitVersionBump(adminUid) {
  const sysRef = doc(db, "system", "contentVersion");
  const pendingRef = doc(db, "system", "pendingRelease");

  // 1. Get current versions and pending data
  const [sysDoc, pendingDoc] = await Promise.all([
    getDoc(sysRef),
    getDoc(pendingRef)
  ]);

  const pendingData = pendingDoc.exists() ? pendingDoc.data() : null;
  // Counters are only a UI hint and can become stale after retries or
  // partial writes. The draft documents are the release source of truth.
  const [draftTopicsSnap, draftWordsSnap] = await Promise.all([
    getDocs(query(collection(db, "topics"), where("contentVersion", "==", 0))),
    getDocs(query(collection(db, "words"), where("contentVersion", "==", 0))),
  ]);
  const pendingTopicsCount = draftTopicsSnap.size;
  const pendingWordsCount = draftWordsSnap.size;
  const pendingPlansMap =
    pendingData?.pendingPlans && typeof pendingData.pendingPlans === "object"
      ? pendingData.pendingPlans
      : {};
  const pendingPlansCount =
    Object.keys(pendingPlansMap).length || Number(pendingData?.pendingPlansCount || 0);

  const releaseStateRef = doc(db, "system", "releaseState");
  const existingRelease = await getDoc(releaseStateRef);
  const existingState = existingRelease.exists() ? existingRelease.data() : {};
  const activeRelease = existingState.status && existingState.status !== "completed"
    ? existingState
    : null;

  // A partially completed release may have no Draft documents left. Continue
  // recovery instead of returning early and leaving pending/system state split.
  if (!activeRelease && pendingTopicsCount === 0 && pendingWordsCount === 0 && pendingPlansCount === 0) {
    return; // Nothing to publish
  }

  const currentTopicsVer = sysDoc.exists() ? (sysDoc.data().topicsVersion || 1) : 1;
  const currentWordsVer = sysDoc.exists() ? (sysDoc.data().wordsVersion || 1) : 1;
  const currentPlansVer = sysDoc.exists() ? (sysDoc.data().plansVersion || 1) : 1;
  const newTopicsVer = activeRelease?.topicsVersionAssigned || (pendingTopicsCount > 0 ? currentTopicsVer + 1 : currentTopicsVer);
  const newWordsVer = activeRelease?.wordsVersionAssigned || (pendingWordsCount > 0 ? currentWordsVer + 1 : currentWordsVer);
  const newPlansVer = activeRelease?.plansVersionAssigned || (pendingPlansCount > 0 ? currentPlansVer + 1 : currentPlansVer);
  await setDoc(releaseStateRef, {
    status: "preparing",
    topicsVersionAssigned: newTopicsVer,
    wordsVersionAssigned: newWordsVer,
    plansVersionAssigned: newPlansVer,
    startedAt: activeRelease?.startedAt || serverTimestamp(),
    startedBy: activeRelease?.startedBy || adminUid,
  }, { merge: true });

  // 2. Batch update draft documents
  // Note: Due to 500 limit, we might need pagination if there are many docs.
  // For simplicity here, assuming < 500 edits per publish (since Firestore has limits).
  // If > 500, we should paginate. We will handle pagination for robust scale.
  const batchArray = [];
  let batch = writeBatch(db);
  let operationCounter = 0;

  const commitBatchIfNeeded = () => {
    if (operationCounter === 500) {
      batchArray.push(batch.commit());
      batch = writeBatch(db);
      operationCounter = 0;
    }
  };

  if (pendingTopicsCount > 0) {
    draftTopicsSnap.docs.forEach(docSnap => {
      batch.update(docSnap.ref, { contentVersion: newTopicsVer });
      operationCounter++;
      commitBatchIfNeeded();
    });
  }

  if (pendingWordsCount > 0) {
    draftWordsSnap.docs.forEach(docSnap => {
      batch.update(docSnap.ref, { contentVersion: newWordsVer });
      operationCounter++;
      commitBatchIfNeeded();
    });
  }

  if (operationCounter > 0) {
    batchArray.push(batch.commit());
  }

  await Promise.all(batchArray);
  invalidateAdminCache("topics:admin");
  await setDoc(releaseStateRef, { status: "documents_updated", updatedAt: serverTimestamp() }, { merge: true });

  // 3. Update system/contentVersion
  const sysUpdates = {};
  if (pendingTopicsCount > 0 || activeRelease?.topicsVersionAssigned) {
    sysUpdates.topicsVersion = newTopicsVer;
    sysUpdates.lastTopicsBumpAt = serverTimestamp();
  }
  if (pendingWordsCount > 0 || activeRelease?.wordsVersionAssigned) {
    sysUpdates.wordsVersion = newWordsVer;
    sysUpdates.lastWordsBumpAt = serverTimestamp();
  }
  if (pendingPlansCount > 0 || activeRelease?.plansVersionAssigned) {
    sysUpdates.plansVersion = newPlansVer;
    sysUpdates.lastPlansBumpAt = serverTimestamp();
  }
  sysUpdates.lastUpdatedAt = serverTimestamp();
  await setDoc(sysRef, sysUpdates, { merge: true });
  await setDoc(releaseStateRef, { status: "system_version_updated", updatedAt: serverTimestamp() }, { merge: true });

  // 4. Save Release Note
  const maxVersion = Math.max(newTopicsVer, newWordsVer, newPlansVer);
  const releaseNoteRef = doc(collection(db, "releases"), `v${maxVersion}`);
  await setDoc(releaseNoteRef, {
    ...(pendingData || {}),
    publishedAt: serverTimestamp(),
    publishedBy: adminUid,
    topicsVersionAssigned: newTopicsVer,
    wordsVersionAssigned: newWordsVer,
    plansVersionAssigned: newPlansVer,
    publishedPlans: pendingPlansMap,
  });

  // 5. Reset Pending
  await setDoc(pendingRef, {
    pendingTopicsCount: 0,
    pendingWordsCount: 0,
    pendingPlansCount: 0,
    pendingPlans: {},
    changesSummary: [],
    updatedAt: serverTimestamp()
  });
  await setDoc(releaseStateRef, { status: "completed", completedAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });

  await writeAuditLog(adminUid, "PUBLISH_RELEASE", releaseNoteRef.id, {
    topicsVersion: newTopicsVer,
    wordsVersion: newWordsVer,
    plansVersion: newPlansVer,
    topicsCount: pendingTopicsCount,
    wordsCount: pendingWordsCount,
    plansCount: pendingPlansCount,
    summary: (pendingData?.changesSummary || []).slice(-5),
  });
}

/**
 * Get recent audit logs with optional filters
 * @param {Object} options
 * @param {number} options.maxCount - Max items to return
 * @param {string} options.actionFilter - Filter by action type (e.g. "CREATE_WORD")
 * @param {Date} options.startDate - Filter logs after this date
 * @param {Date} options.endDate - Filter logs before this date
 */
export async function getAuditLogs({
  maxCount = 50,
  actionFilter = null,
  startDate = null,
  endDate = null,
} = {}) {
  // Support legacy call: getAuditLogs(20)
  if (typeof arguments[0] === "number") {
    maxCount = arguments[0];
    actionFilter = null;
    startDate = null;
    endDate = null;
  }

  let constraints = [];

  if (actionFilter) {
    constraints.push(where("action", "==", actionFilter));
  }

  if (startDate) {
    constraints.push(
      where("timestamp", ">=", Timestamp.fromDate(new Date(startDate)))
    );
  }

  if (endDate) {
    const endOfDay = new Date(endDate);
    endOfDay.setHours(23, 59, 59, 999);
    constraints.push(
      where("timestamp", "<=", Timestamp.fromDate(endOfDay))
    );
  }

  constraints.push(orderBy("timestamp", "desc"));
  constraints.push(limit(maxCount));

  const q = query(collection(db, "adminLogs"), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    timestamp: d.data().timestamp?.toDate?.()?.toISOString() || null,
  }));
}

// ════════════════════════════════════════════
//  DASHBOARD STATS
// ════════════════════════════════════════════

/**
 * Get dashboard statistics.
 * Strategy: Try precomputed analytics first (1 read), fallback to live query.
 */
export async function getDashboardStats() {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // Try precomputed stats first
  try {
    const statsDoc = await getDoc(doc(db, "analytics", `dailyStats_${today}`));
    if (statsDoc.exists()) {
      const data = statsDoc.data();
      // Ensure the cached stats include the new metrics from Phase 3, otherwise recompute
      if (data.retentionD1 !== undefined) {
        return { ...data, source: "precomputed" };
      }
    }
  } catch (err) {
    console.warn("Precomputed stats not available:", err.message);
  }

  // Fallback: compute from live data
  return computeLiveStats();
}

/**
 * Compute stats from live Firestore data (more expensive but always fresh)
 */
async function computeLiveStats() {
  const stats = {
    totalUsers: 0,
    activeToday: 0,
    newUsersWeek: 0,
    totalWords: 0,
    totalTopics: 0,
    totalReviews: 0,
    totalReviews: 0,
    avgAccuracy: 0,
    totalLearnedWords: 0,
    retentionD1: 0,
    retentionD7: 0,
    source: "live",
  };

  try {
    // Count users
    const usersSnap = await getCountFromServer(collection(db, "users"));
    stats.totalUsers = usersSnap.data().count;

    // Count words
    const wordsSnap = await getCountFromServer(collection(db, "words"));
    stats.totalWords = wordsSnap.data().count;

    // Count topics
    const topicsSnap = await getCountFromServer(collection(db, "topics"));
    stats.totalTopics = topicsSnap.data().count;

    // Active users today + new users this week (sample first 200 users)
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString();

    const usersDocsSnap = { docs: await _getUsersSampleDocs(200) };

    let totalReviewsSum = 0;
    let totalLapsesSum = 0;
    let usersWithReviews = 0;
    
    let totalLearnedWords = 0;
    let cohortD1 = 0, retainedD1 = 0;
    let cohortD7 = 0, retainedD7 = 0;
    const nowMs = Date.now();

    usersDocsSnap.docs.forEach((d) => {
      const data = d.data();
      // Active today
      if (data.lastStudyDate === today) {
        stats.activeToday++;
      }
      // New this week
      if (data.createdAt && data.createdAt >= weekAgoStr) {
        stats.newUsersWeek++;
      }
      
      // Total learned words
      const lw = data.learnedWords;
      totalLearnedWords += (Array.isArray(lw) ? lw.length : (typeof lw === 'number' ? lw : 0));

      // Retention (Approximate logic)
      const createdAtMs = data.createdAt?.toMillis ? data.createdAt.toMillis() : data.createdAt ? new Date(data.createdAt).getTime() : 0;
      if (createdAtMs) {
        const daysSinceJoin = Math.floor((nowMs - createdAtMs) / (24 * 60 * 60 * 1000));
        const lastStudyMs = data.lastStudyDate ? new Date(data.lastStudyDate).getTime() : 0;
        const daysSinceStudy = Math.floor((nowMs - lastStudyMs) / (24 * 60 * 60 * 1000));

        if (daysSinceJoin >= 1 && daysSinceJoin <= 2) {
          cohortD1++;
          if (daysSinceStudy <= 1) retainedD1++;
        }
        if (daysSinceJoin >= 7 && daysSinceJoin <= 8) {
          cohortD7++;
          if (daysSinceStudy <= 2) retainedD7++;
        }
      }
      // Aggregate reviews for accuracy
      const reviews = data.totalReviews || 0;
      const lapses = data.totalLapses || 0;
      if (reviews > 0) {
        totalReviewsSum += reviews;
        totalLapsesSum += lapses;
        usersWithReviews++;
      }
    });

    stats.totalReviews = totalReviewsSum;
    stats.avgAccuracy =
      totalReviewsSum > 0
        ? Math.round(((totalReviewsSum - totalLapsesSum) / totalReviewsSum) * 100)
        : 0;
    stats.totalLearnedWords = totalLearnedWords;
    stats.retentionD1 = cohortD1 > 0 ? Math.round((retainedD1 / cohortD1) * 100) : 0;
    stats.retentionD7 = cohortD7 > 0 ? Math.round((retainedD7 / cohortD7) * 100) : 0;
  } catch (err) {
    console.error("Error computing live stats:", err);
  }

  return stats;
}

/**
 * Save precomputed daily stats to analytics collection
 */
export async function saveDailyStats(stats) {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  try {
    await setDoc(doc(db, "analytics", `dailyStats_${today}`), {
      ...stats,
      computedAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to save daily stats:", err);
  }
}

/**
 * Fetch historical daily stats for charting
 */
export async function getDailyStatsHistory(days = 7) {
  try {
    const dateKeys = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      dateKeys.push(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
      );
    }
    const snaps = await Promise.all(
      dateKeys.map((dateStr) => getDoc(doc(db, "analytics", `dailyStats_${dateStr}`)))
    );
    return snaps
      .map((snap, idx) => (snap.exists() ? { date: dateKeys[idx], ...snap.data() } : null))
      .filter(Boolean);
  } catch (err) {
    console.error("Failed to fetch daily stats history:", err);
    return [];
  }
}

// ════════════════════════════════════════════
//  USER MANAGEMENT
// ════════════════════════════════════════════

/**
 * Get paginated user list
 */
export async function getAllUsers({
  pageSize = 20,
  cursor = null,
  sortField = "lastStudyDate",
  sortDirection = "desc",
} = {}) {
  let q = query(
    collection(db, "users"),
    orderBy(sortField, sortDirection),
    limit(pageSize)
  );

  if (cursor) {
    q = query(
      collection(db, "users"),
      orderBy(sortField, sortDirection),
      startAfter(cursor),
      limit(pageSize)
    );
  }

  const snap = await getDocs(q);
  const users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const lastDoc = snap.docs[snap.docs.length - 1] || null;

  return { users, lastDoc, hasMore: snap.docs.length === pageSize };
}

/**
 * Get a single user's full document
 */
export async function getUserDetail(uid) {
  const userDoc = await getDoc(doc(db, "users", uid));
  if (!userDoc.exists()) return null;
  return { id: userDoc.id, ...userDoc.data() };
}

/**
 * Get user subcollection with pagination (wordProgress, quizResults, etc.)
 */
export async function getUserSubcollection(
  uid,
  subcollection_name,
  { maxCount = 20, cursor = null, orderField = null, orderDirection = "desc" } = {}
) {
  const ref = collection(db, "users", uid, subcollection_name);
  let q;

  if (orderField) {
    q = cursor
      ? query(ref, orderBy(orderField, orderDirection), startAfter(cursor), limit(maxCount))
      : query(ref, orderBy(orderField, orderDirection), limit(maxCount));
  } else {
    q = cursor
      ? query(ref, startAfter(cursor), limit(maxCount))
      : query(ref, limit(maxCount));
  }

  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const lastDoc = snap.docs[snap.docs.length - 1] || null;

  return { items, lastDoc, hasMore: snap.docs.length === maxCount };
}

export async function resetUserLearningProgress(adminUid, uid) {
  const userRef = doc(db, "users", uid);
  const before = await getUserDetail(uid);
  if (!before) throw new Error("User không tồn tại");

  const progressSnap = await getDocs(collection(db, "users", uid, "wordProgress"));
  const batchSize = 450;
  for (let i = 0; i < progressSnap.docs.length; i += batchSize) {
    const batch = writeBatch(db);
    progressSnap.docs.slice(i, i + batchSize).forEach((progressDoc) => {
      batch.delete(progressDoc.ref);
    });
    await batch.commit();
  }

  const resetVersion = Number(before.learningResetVersion || 0) + 1;
  await setDoc(userRef, {
    learnedWords: 0,
    topicProgress: {},
    totalReviews: 0,
    totalLapses: 0,
    dailyWordCounts: {},
    dailyStats: {},
    learningResetAt: serverTimestamp(),
    learningResetVersion: resetVersion,
    lastChangeSource: "admin",
    lastSyncedAt: serverTimestamp(),
  }, { merge: true });

  await writeAuditLog(adminUid, "RESET_LEARNING_PROGRESS", uid, {
    before: {
      learnedWords: before.learnedWords || 0,
      topicProgress: before.topicProgress || {},
      totalReviews: before.totalReviews || 0,
      totalLapses: before.totalLapses || 0,
      wordProgressCount: progressSnap.size,
    },
    after: { learnedWords: 0, topicProgress: {}, totalReviews: 0, totalLapses: 0 },
    resetVersion,
  });
  return { resetVersion, deletedProgress: progressSnap.size };
}

/**
 * Update specific admin-allowed fields on a user
 */
export async function updateUserField(adminUid, uid, field, value) {
  const allowedFields = [
    "role", "currentStreak", "longestStreak", "learnedWords",
    "totalXp", "totalReviews", "totalLapses", "topicProgress", "premium",
    "isBanned", "dailyGoal", "learningLevel", "forceSyncRequested"
  ];

  if (!allowedFields.includes(field)) {
    throw new Error(`Field "${field}" is not admin-editable`);
  }

  const before = await getUserDetail(uid);
  await updateDoc(doc(db, "users", uid), { [field]: value });

  await writeAuditLog(adminUid, "UPDATE_USER", uid, {
    field,
    before: before?.[field],
    after: value,
  });
}

// ════════════════════════════════════════════
//  VOCABULARY CMS (Words)
// ════════════════════════════════════════════

/**
 * Get paginated words list. Fetches up to `maxDocs` ordered by word and
 * filters deleted client-side, so hiding deleted words cannot silently drop
 * live records the way a plain `limit(pageSize)` + post-filter would.
 */
export async function getAllWordsAdmin({
  pageSize = 50,
  cursor = null,
  topicFilter = null,
  includeDeleted = false,
} = {}) {
  let constraints = [];

  if (topicFilter) {
    // Topic filter chọn parent vẫn phải bao gồm words của child topics.
    // Firestore `in` giới hạn 10 giá trị; nếu vượt, gộp parent + 9 child đầu
    // để query vẫn hợp lệ (topic tree hiếm khi vượt ngưỡng này).
    let topicIds = [topicFilter];
    try {
      const allTopics = await getTopicsAdmin();
      const selected = allTopics.find((t) => t.id === topicFilter);
      if (selected) {
        for (const t of allTopics) {
          const parentId = t.parent_id || t.parentId;
          if (parentId && parentId === topicFilter) topicIds.push(t.id);
        }
      }
    } catch (err) {
      console.warn("Failed to expand child topics, falling back to exact topic:", err);
    }
    constraints.push(where("topic_id", "in", topicIds.slice(0, 10)));
  }

  constraints.push(orderBy("word", "asc"));

  if (cursor) {
    constraints.push(startAfter(cursor));
  }

  // Khi ẩn deleted, lấy dư hệ số 2 để sau khi lọc client-side vẫn đủ pageSize.
  const fetchLimit = includeDeleted ? pageSize : pageSize * 2;
  constraints.push(limit(fetchLimit));

  const q = query(collection(db, "words"), ...constraints);
  const snap = await getDocs(q);
  let words = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Client-side filter for deleted
  if (!includeDeleted) {
    words = words.filter((w) => !w.deleted);
  }

  const lastDoc = snap.docs[snap.docs.length - 1] || null;
  return { words, lastDoc, hasMore: snap.docs.length === fetchLimit };
}

/**
 * Create a new word
 */
export async function createWord(adminUid, wordData) {
  const data = {
    word: wordData.word?.trim() || "",
    pronunciation: wordData.pronunciation?.trim() || "",
    meaning: wordData.meaning?.trim() || "",
    example: wordData.example?.trim() || "",
    topic_id: wordData.topic_id || "",
    pos: wordData.pos || "",
    difficulty_level: wordData.difficulty_level || 1,
    image_url: wordData.image_url || null,
    audio_url: wordData.audio_url || null,
    is_learned: 1, // 1 = chưa học (mobile inverted logic)
    is_favorite: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    contentVersion: 0,
  };

  const ref = await addDoc(collection(db, "words"), data);
  await _recordPendingChange("wordsVersion", 1, `➕ Thêm từ mới: ${data.word}`);

  // Increment topic word count + content version
  if (data.topic_id) {
    try {
      await updateDoc(doc(db, "topics", data.topic_id), {
        total_words: increment(1),
      });
    } catch (err) {
      console.warn("Could not update topic word count:", err);
    }
  }

  await writeAuditLog(adminUid, "CREATE_WORD", ref.id, { word: data.word, meaning: data.meaning, topic_id: data.topic_id, pos: data.pos });
  return { id: ref.id, ...data };
}

/**
 * Update an existing word
 */
export async function updateWord(adminUid, wordId, changes) {
  const before = await getDoc(doc(db, "words", wordId));
  const beforeData = before.exists() ? before.data() : {};

  await updateDoc(doc(db, "words", wordId), {
    ...changes,
    updated_at: new Date().toISOString(),
    contentVersion: 0
  });

  await _recordPendingChange("wordsVersion", 1, `✏️ Sửa từ vựng`);

  // Build before/after diff for audit log
  const changedFields = Object.keys(changes);
  const diff = {};
  changedFields.forEach((field) => {
    diff[field] = { before: beforeData[field] ?? null, after: changes[field] ?? null };
  });

  await writeAuditLog(adminUid, "UPDATE_WORD", wordId, {
    word: beforeData.word,
    changedFields,
    diff,
  });
}

/**
 * Soft delete a word
 */
export async function softDeleteWord(adminUid, wordId) {
  const before = await getDoc(doc(db, "words", wordId));
  const beforeData = before.exists() ? before.data() : {};

  await updateDoc(doc(db, "words", wordId), {
    deleted: true,
    deletedAt: new Date().toISOString(),
    deletedBy: adminUid,
    contentVersion: 0
  });
  await _recordPendingChange("wordsVersion", 1, `🗑️ Xoá từ vựng`);

  // Decrement topic word count
  if (beforeData.topic_id) {
    try {
      await updateDoc(doc(db, "topics", beforeData.topic_id), {
        total_words: increment(-1),
      });
    } catch (err) {
      console.warn("Could not update topic word count:", err);
    }
  }

  await writeAuditLog(adminUid, "SOFT_DELETE_WORD", wordId, {
    word: beforeData.word,
  });
}

/**
 * Restore a soft-deleted word
 */
export async function restoreWord(adminUid, wordId) {
  await updateDoc(doc(db, "words", wordId), {
    deleted: false,
    deletedAt: null,
    deletedBy: null,
    contentVersion: 0,
  });
  await _recordPendingChange("wordsVersion", 1, `♻️ Khôi phục từ vựng`);

  const wordDoc = await getDoc(doc(db, "words", wordId));
  const wordData = wordDoc.data();

  if (wordData?.topic_id) {
    try {
      await updateDoc(doc(db, "topics", wordData.topic_id), {
        total_words: increment(1),
      });
    } catch (err) {
      console.warn("Could not update topic word count:", err);
    }
  }

  await writeAuditLog(adminUid, "RESTORE_WORD", wordId, {
    word: wordData?.word,
  });
}

/**
 * Batch import words (chunked, max 300 per batch)
 */
export async function batchImportWords(adminUid, wordsArray) {
  const MAX_PER_BATCH = 300;
  const MAX_TOTAL = 1000;

  if (wordsArray.length > MAX_TOTAL) {
    throw new Error(`Tối đa ${MAX_TOTAL} từ mỗi lần import. Bạn đang import ${wordsArray.length} từ.`);
  }

  const results = { imported: 0, errors: [] };
  const topicIncrements = {};

  const updateType = wordsArray.length > 500 ? 'major' : 'minor';
  await _recordPendingChange("wordsVersion", wordsArray.length, `🚀 Import ${wordsArray.length} từ vựng`);

  for (let i = 0; i < wordsArray.length; i += MAX_PER_BATCH) {
    const chunk = wordsArray.slice(i, i + MAX_PER_BATCH);
    const batch = writeBatch(db);

    chunk.forEach((word, idx) => {
      try {
        if (!word.topic_id) {
          throw new Error(`Từ "${word.word || 'N/A'}" thiếu Chủ đề (topic_id). Không thể import từ mồ côi!`);
        }

        const ref = doc(collection(db, "words"));
        batch.set(ref, {
          word: word.word?.trim() || "",
          pronunciation: word.pronunciation?.trim() || "",
          meaning: word.meaning?.trim() || "",
          example: word.example?.trim() || "",
          topic_id: word.topic_id,
          pos: word.pos || "",
          difficulty_level: word.difficulty_level || 1,
          image_url: word.image_url || null,
          audio_url: word.audio_url || null,
          is_learned: 1,
          is_favorite: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          contentVersion: 0,
          deleted: false,
        });

        topicIncrements[word.topic_id] = (topicIncrements[word.topic_id] || 0) + 1;
      } catch (err) {
        results.errors.push({ index: i + idx, word: word.word, error: err.message });
      }
    });

    try {
      await batch.commit();
      results.imported += chunk.length - results.errors.filter(e => e.index >= i && e.index < i + MAX_PER_BATCH).length;
    } catch (err) {
      results.errors.push({ batch: Math.floor(i / MAX_PER_BATCH), error: err.message });
    }

    // 500ms delay between batches to avoid rate limiting
    if (i + MAX_PER_BATCH < wordsArray.length) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  // Update topic word counts
  for (const [topicId, count] of Object.entries(topicIncrements)) {
    try {
      await updateDoc(doc(db, "topics", topicId), {
        total_words: increment(count),
      });
    } catch (err) {
      console.warn(`Could not update word count for topic ${topicId}:`, err);
    }
  }

  await writeAuditLog(adminUid, "BATCH_IMPORT", null, {
    imported: results.imported,
    errors: results.errors.length,
    topics: Object.keys(topicIncrements),
    topicCounts: topicIncrements,
  });

  return results;
}

// ════════════════════════════════════════════
//  TOPIC MANAGEMENT
// ════════════════════════════════════════════

/**
 * Get all topics (small collection, no pagination needed)
 */
export async function getTopicsAdmin() {
  return cachedAdminFetch("topics:admin", 2 * 60_000, async () => {
    const q = query(collection(db, "topics"), orderBy("order_index", "asc"));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((t) => !t.deleted);
  });
}

/**
 * Create a new topic
 */
export async function createTopic(adminUid, topicData) {
  const data = {
    name: topicData.name?.trim() || "",
    description: topicData.description?.trim() || "",
    icon_url: topicData.icon_url || "",
    color_hex: topicData.color_hex || "#3b82f6",
    total_words: 0,
    order_index: topicData.order_index || 0,
    parent_id: topicData.parent_id || null,
    is_unlocked: 1,
    image_url: topicData.image_url || null,
    status: topicData.status || "published",
    requiredPlan: ["free", "plus", "premium"].includes(topicData.requiredPlan) ? topicData.requiredPlan : "free",
    contentVersion: 0,
  };

  const ref = await addDoc(collection(db, "topics"), data);
  invalidateAdminCache("topics:admin");
  await _recordPendingChange("topicsVersion", 1, `➕ Thêm chủ đề: ${topicData.name}`);

  await writeAuditLog(adminUid, "CREATE_TOPIC", ref.id, { name: data.name, parent_id: data.parent_id || null, icon_url: data.icon_url || null });
  return { id: ref.id, ...data };
}

/**
 * Update a topic
 */
export async function updateTopic(adminUid, topicId, changes) {
  await updateDoc(doc(db, "topics", topicId), {
    ...changes,
    contentVersion: 0
  });
  invalidateAdminCache("topics:admin");
  await _recordPendingChange("topicsVersion", 1, `✏️ Sửa chủ đề`);

  await writeAuditLog(adminUid, "UPDATE_TOPIC", topicId, {
    changedFields: Object.keys(changes),
    changes: Object.fromEntries(Object.entries(changes).filter(([k]) => k !== 'contentVersion')),
  });
}

/**
 * Delete a topic
 */
export async function deleteTopic(adminUid, topicId, topicName) {
  // Tombstone cascade: soft-delete topic + mọi child topics + mọi words thuộc
  // topic này. Mỗi document được đưa về Draft (contentVersion: 0) để publish
  // cấp version mới, và mobile nhận deletion qua delta (deleted: true → xoá local).
  const childrenSnap = await getDocs(
    query(collection(db, "topics"), where("parent_id", "==", topicId))
  );
  const childIds = childrenSnap.docs.map((d) => d.id);
  const allTopicIds = [topicId, ...childIds];

  // Words thuộc topic và các child topics (Firestore `in` giới hạn 10).
  const wordsSnaps = [];
  for (let i = 0; i < allTopicIds.length; i += 10) {
    const chunk = allTopicIds.slice(i, i + 10);
    wordsSnaps.push(await getDocs(query(collection(db, "words"), where("topic_id", "in", chunk))));
  }

  const batchArray = [];
  let batch = writeBatch(db);
  let operationCounter = 0;
  const commitBatchIfNeeded = () => {
    if (operationCounter === 450) {
      batchArray.push(batch.commit());
      batch = writeBatch(db);
      operationCounter = 0;
    }
  };

  const markDeleted = (docRef, extra = {}) => {
    batch.update(docRef, {
      deleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: adminUid,
      contentVersion: 0,
      ...extra,
    });
    operationCounter++;
    commitBatchIfNeeded();
  };

  markDeleted(doc(db, "topics", topicId));
  for (const child of childrenSnap.docs) {
    markDeleted(child.ref);
  }
  for (const snap of wordsSnaps) {
    for (const wordDoc of snap.docs) {
      if (wordDoc.data().deleted === true) continue;
      markDeleted(wordDoc.ref);
    }
  }
  if (operationCounter > 0) {
    batchArray.push(batch.commit());
  }
  await Promise.all(batchArray);
  invalidateAdminCache("topics:admin");

  await _recordPendingChange(
    "topicsVersion",
    1 + childIds.length,
    `🗑️ Xoá chủ đề: ${topicName}${childIds.length ? ` (+${childIds.length} chủ đề con)` : ""}`
  );
  if (wordsSnaps.some((s) => !s.empty)) {
    const deletedWords = wordsSnaps.reduce((sum, s) => sum + s.docs.filter((d) => d.data().deleted !== true).length, 0);
    if (deletedWords > 0) {
      await _recordPendingChange("wordsVersion", deletedWords, `🗑️ Xoá ${deletedWords} từ thuộc chủ đề ${topicName}`);
    }
  }

  await writeAuditLog(adminUid, "DELETE_TOPIC", topicId, {
    name: topicName,
    childrenDeleted: childIds.length,
    tombstone: true,
  });
}

/**
 * Reorder topics (batch update order_index)
 */
export async function reorderTopics(adminUid, orderedIds) {
  const batch = writeBatch(db);
  orderedIds.forEach((id, index) => {
    batch.update(doc(db, "topics", id), { order_index: index, contentVersion: 0 });
  });
  await batch.commit();
  invalidateAdminCache("topics:admin");
  await _recordPendingChange("topicsVersion", orderedIds.length, `🔃 Sắp xếp lại ${orderedIds.length} chủ đề`);

  await writeAuditLog(adminUid, "REORDER_TOPICS", null, {
    count: orderedIds.length,
  });
}

// ════════════════════════════════════════════
//  SYNC MONITORING
// ════════════════════════════════════════════

/**
 * Get sync overview — users sorted by lastSyncedAt
 */
export async function getSyncOverview({ pageSize = 20, cursor = null } = {}) {
  let q = query(
    collection(db, "users"),
    orderBy("lastSyncedAt", "desc"),
    limit(pageSize)
  );

  if (cursor) {
    q = query(
      collection(db, "users"),
      orderBy("lastSyncedAt", "desc"),
      startAfter(cursor),
      limit(pageSize)
    );
  }

  const snap = await getDocs(q);
  const users = snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      displayName: data.displayName || "Unknown",
      email: data.email || "",
      lastSyncedAt: data.lastSyncedAt?.toDate?.()?.toISOString() || data.lastSyncedAt || null,
      lastChangeSource: data.lastChangeSource || "unknown",
      learnedWords: data.learnedWords || 0,
      totalXp: data.totalXp || 0,
    };
  });

  const lastDoc = snap.docs[snap.docs.length - 1] || null;
  return { users, lastDoc, hasMore: snap.docs.length === pageSize };
}

// ════════════════════════════════════════════
//  CHART DATA
// ════════════════════════════════════════════

/**
 * Get streak distribution from user sample
 */
export async function getStreakDistribution() {
  const docs = await _getUsersSampleDocs(200);

  const buckets = { "0": 0, "1-7": 0, "8-30": 0, "30+": 0 };

  docs.forEach((d) => {
    const streak = d.data().currentStreak || 0;
    if (streak === 0) buckets["0"]++;
    else if (streak <= 7) buckets["1-7"]++;
    else if (streak <= 30) buckets["8-30"]++;
    else buckets["30+"]++;
  });

  return Object.entries(buckets).map(([name, value]) => ({ name, value }));
}

/**
 * Get top topics by total words
 */
export async function getTopTopics() {
  const topics = await getTopicsAdmin();
  return topics
    .filter((t) => !t.parent_id) // Only parent topics
    .sort((a, b) => (b.total_words || 0) - (a.total_words || 0))
    .slice(0, 8)
    .map((t) => ({
      name: t.name,
      words: t.total_words || 0,
      color: t.color_hex || "#3b82f6",
    }));
}

/**
 * Get pending release data
 */
export async function getPendingRelease() {
  try {
    const snap = await getDoc(doc(db, "system", "pendingRelease"));
    if (snap.exists()) {
      const data = snap.data();
      return {
        pendingWordsCount: 0,
        pendingTopicsCount: 0,
        pendingPlansCount: 0,
        pendingPlans: {},
        changesSummary: [],
        ...data,
      };
    }
    return { pendingWordsCount: 0, pendingTopicsCount: 0, pendingPlansCount: 0, pendingPlans: {}, changesSummary: [] };
  } catch (err) {
    console.error("Failed to get pending release:", err);
    return { pendingWordsCount: 0, pendingTopicsCount: 0, pendingPlansCount: 0, pendingPlans: {}, changesSummary: [] };
  }
}

/**
 * Get actual draft items (contentVersion == 0) + pending plan updates for detail view
 */
export async function getDraftItems() {
  try {
    const [topicsSnap, wordsSnap, pendingSnap] = await Promise.all([
      getDocs(query(collection(db, "topics"), where("contentVersion", "==", 0))),
      getDocs(query(collection(db, "words"), where("contentVersion", "==", 0), limit(200))),
      getDoc(doc(db, "system", "pendingRelease")),
    ]);

    const draftTopics = topicsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const draftWords = wordsSnap.docs.map(d => ({ id: d.id, word: d.data().word, meaning: d.data().meaning, topic_id: d.data().topic_id }));
    const pendingPlansObj = pendingSnap.exists() ? (pendingSnap.data()?.pendingPlans || {}) : {};
    const draftPlans = Object.values(pendingPlansObj);

    return { draftTopics, draftWords, draftPlans };
  } catch (err) {
    console.error("Failed to get draft items:", err);
    return { draftTopics: [], draftWords: [], draftPlans: [] };
  }
}

/**
 * Get XP distribution from user sample
 */
export async function getXpDistribution() {
  const docs = await _getUsersSampleDocs(200);

  const buckets = { "0-100": 0, "100-500": 0, "500-1000": 0, "1000-5000": 0, "5000+": 0 };

  docs.forEach((d) => {
    const xp = d.data().totalXp || 0;
    if (xp < 100) buckets["0-100"]++;
    else if (xp < 500) buckets["100-500"]++;
    else if (xp < 1000) buckets["500-1000"]++;
    else if (xp < 5000) buckets["1000-5000"]++;
    else buckets["5000+"]++;
  });

  return Object.entries(buckets).map(([name, value]) => ({ name, value }));
}

// ════════════════════════════════════════════
//  SYSTEM SETTINGS
// ════════════════════════════════════════════

/**
 * Get current content version from system/contentVersion doc
 */
export async function getContentVersion() {
  try {
    const snap = await getDoc(doc(db, "system", "contentVersion"));
    if (snap.exists()) {
      const data = snap.data();
      return {
        wordsVersion: data.wordsVersion || 0,
        topicsVersion: data.topicsVersion || 0,
        plansVersion: data.plansVersion || 0,
        lastUpdatedAt: data.lastUpdatedAt?.toDate?.()?.toISOString() || null,
      };
    }
    return { wordsVersion: 0, topicsVersion: 0, plansVersion: 0, lastUpdatedAt: null };
  } catch (err) {
    console.error("Failed to get content version:", err);
    return { wordsVersion: 0, topicsVersion: 0, plansVersion: 0, lastUpdatedAt: null };
  }
}

/**
 * Manually bump content version (force mobile clients to sync)
 * @param {string} adminUid - Admin performing the action
 * @param {string} type - "words" or "topics" or "both"
 */
export async function bumpContentVersion(adminUid, type = "both") {
  const updates = { lastUpdatedAt: serverTimestamp() };

  if (type === "words" || type === "both") {
    updates.wordsVersion = increment(1);
  }
  if (type === "topics" || type === "both") {
    updates.topicsVersion = increment(1);
  }

  await setDoc(doc(db, "system", "contentVersion"), updates, { merge: true });

  await writeAuditLog(adminUid, "BUMP_VERSION", null, { type });
}

/**
 * Get all users who have an admin-level role (superadmin, admin, editor)
 */
export async function getAdminUsers() {
  const roles = ["superadmin", "admin", "editor"];
  const admins = [];

  for (const role of roles) {
    try {
      const q = query(collection(db, "users"), where("role", "==", role));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        admins.push({ id: d.id, ...d.data() });
      });
    } catch (err) {
      console.warn(`Failed to query role ${role}:`, err);
    }
  }

  return admins;
}

// ════════════════════════════════════════════
//  DASHBOARD WIDGETS
// ════════════════════════════════════════════

/**
 * Get recently active users (by lastStudyDate)
 */
export async function getRecentActiveUsers(count = 5) {
  const q = query(
    collection(db, "users"),
    orderBy("lastStudyDate", "desc"),
    limit(count)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      displayName: data.displayName || "Unknown",
      email: data.email || "",
      totalXp: data.totalXp || 0,
      lastStudyDate: data.lastStudyDate || null,
      lastChangeSource: data.lastChangeSource || "unknown",
      currentStreak: data.currentStreak || 0,
    };
  });
}

/**
 * Get all-time top learners by XP
 */
export async function getTopLearners(count = 5) {
  const q = query(
    collection(db, "users"),
    orderBy("totalXp", "desc"),
    limit(count)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      displayName: data.displayName || "Unknown",
      email: data.email || "",
      totalXp: data.totalXp || 0,
      currentStreak: data.currentStreak || 0,
      learnedWords: data.learnedWords || 0,
    };
  });
}

// ════════════════════════════════════════════
//  DUPLICATE DETECTION
// ════════════════════════════════════════════

/**
 * Check for duplicate words in Firestore
 * Queries by normalized (lowercase, trimmed) word values
 * @param {string[]} wordsList - Array of words to check
 * @returns {Object} Map of normalizedWord → existing word doc
 */
export async function checkDuplicateWords(wordsList) {
  if (!wordsList || wordsList.length === 0) return {};

  // Normalize input
  const normalized = wordsList.map((w) => w.trim().toLowerCase()).filter(Boolean);
  const unique = [...new Set(normalized)];

  const duplicates = {};

  // Firestore `in` max 10 items per query
  for (let i = 0; i < unique.length; i += 10) {
    const chunk = unique.slice(i, i + 10);
    try {
      const q = query(
        collection(db, "words"),
        where("word", "in", chunk)
      );
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const word = d.data().word;
        const key = word?.trim().toLowerCase();
        if (key) duplicates[key] = { id: d.id, ...d.data() };
      });
    } catch (err) {
      console.warn("Duplicate check chunk failed:", err);
    }
  }

  return duplicates;
}

// ════════════════════════════════════════════
//  ADMIN ROLE MANAGEMENT (RBAC)
// ════════════════════════════════════════════

// (getAdminUsers is defined above in ADMIN section)

/**
 * Change a user's admin role (superadmin only)
 */
export async function changeUserRole(adminUid, targetUid, newRole) {
  const validRoles = ["superadmin", "admin", "editor", "user"];
  if (!validRoles.includes(newRole)) {
    throw new Error(`Invalid role: ${newRole}`);
  }

  const before = await getUserDetail(targetUid);
  await updateDoc(doc(db, "users", targetUid), { role: newRole });

  await writeAuditLog(adminUid, "CHANGE_ROLE", targetUid, {
    field: "role",
    before: before?.role,
    after: newRole,
    targetName: before?.displayName || targetUid,
  });
}

// ════════════════════════════════════════════
//  FEATURE FLAGS
// ════════════════════════════════════════════

const FLAGS_DOC = "config/featureFlags";

/**
 * Get all feature flags
 */
export async function getFeatureFlags() {
  try {
    const snap = await getDoc(doc(db, FLAGS_DOC));
    if (snap.exists()) {
      return snap.data();
    }
    return { flags: {}, updatedAt: null, updatedBy: null };
  } catch (err) {
    console.error("Failed to get feature flags:", err);
    return { flags: {}, updatedAt: null, updatedBy: null };
  }
}

function normalizeFeatureFlagKey(flagKey) {
  const key = String(flagKey || "").trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,63}$/.test(key) || key.includes(".")) {
    throw new Error("Flag key phải bắt đầu bằng chữ, chỉ gồm a-z, 0-9, _ và dài 2-64 ký tự");
  }
  return key;
}

/**
 * Toggle a single feature flag
 */
export async function toggleFeatureFlag(adminUid, flagKey, enabled) {
  const key = normalizeFeatureFlagKey(flagKey);
  const current = await getFeatureFlags();
  const before = current.flags?.[key]?.enabled === true;
  if (!(key in (current.flags || {}))) {
    throw new Error(`Feature flag "${key}" không tồn tại`);
  }

  // Use nested object with merge:true — setDoc does NOT expand dot-notation keys.
  await setDoc(doc(db, FLAGS_DOC), {
    flags: {
      [key]: {
        enabled: Boolean(enabled),
      },
    },
    updatedAt: serverTimestamp(),
    updatedBy: adminUid,
  }, { merge: true });

  await writeAuditLog(adminUid, "TOGGLE_FLAG", key, {
    flag: key,
    before,
    after: Boolean(enabled),
  });
}

/**
 * Create a new feature flag
 */
export async function createFeatureFlag(adminUid, flagKey, label, description) {
  const key = normalizeFeatureFlagKey(flagKey);
  const current = await getFeatureFlags();
  if (current.flags?.[key]) {
    throw new Error(`Feature flag "${key}" đã tồn tại`);
  }

  await setDoc(doc(db, FLAGS_DOC), {
    flags: {
      [key]: {
        enabled: false,
        label: String(label || "").trim(),
        description: String(description || "").trim(),
        createdAt: new Date().toISOString(),
      },
    },
    updatedAt: serverTimestamp(),
    updatedBy: adminUid,
  }, { merge: true });

  await writeAuditLog(adminUid, "CREATE_FLAG", key, { label: String(label || "").trim(), after: false });
}

/**
 * Delete a feature flag
 */
export async function deleteFeatureFlag(adminUid, flagKey) {
  // We need to read current flags, remove the key, and write back
  const current = await getFeatureFlags();
  const flags = { ...current.flags };
  delete flags[flagKey];

  await setDoc(doc(db, FLAGS_DOC), {
    flags,
    updatedAt: serverTimestamp(),
    updatedBy: adminUid,
  });

  await writeAuditLog(adminUid, "DELETE_FLAG", flagKey, { flag: flagKey });
}

// ════════════════════════════════════════════
//  ANNOUNCEMENTS
// ════════════════════════════════════════════

/**
 * Get all announcements sorted by priority
 */
export async function getAnnouncements({ includeDeleted = false } = {}) {
  const q = query(collection(db, "announcements"), orderBy("priority", "asc"));
  const snap = await getDocs(q);
  let items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (!includeDeleted) {
    items = items.filter(a => !a.deleted);
  }
  return items;
}

/**
 * Create a new announcement
 */
export async function createAnnouncement(adminUid, data) {
  const docData = {
    ...data,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, "announcements"), docData);
  await writeAuditLog(adminUid, "CREATE_ANNOUNCEMENT", ref.id, { title: data.title });
  return ref.id;
}

/**
 * Update an announcement
 */
export async function updateAnnouncement(adminUid, id, data) {
  await updateDoc(doc(db, "announcements", id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(adminUid, "UPDATE_ANNOUNCEMENT", id, { title: data.title });
}

/**
 * Soft-delete an announcement (preserves data for recovery)
 */
export async function deleteAnnouncement(adminUid, id) {
  const before = await getDoc(doc(db, "announcements", id));
  const beforeData = before.exists() ? before.data() : {};

  await updateDoc(doc(db, "announcements", id), {
    deleted: true,
    deletedAt: new Date().toISOString(),
    deletedBy: adminUid,
    isActive: false,
  });

  await writeAuditLog(adminUid, "DELETE_ANNOUNCEMENT", id, {
    title: beforeData.title,
    message: beforeData.message?.substring(0, 100),
  });
}

/**
 * Restore a soft-deleted announcement
 */
export async function restoreAnnouncement(adminUid, id) {
  await updateDoc(doc(db, "announcements", id), {
    deleted: false,
    deletedAt: null,
    deletedBy: null,
    isActive: true,
  });
  await writeAuditLog(adminUid, "RESTORE_ANNOUNCEMENT", id, {});
}

/**
 * Restore a soft-deleted topic
 */
export async function restoreTopic(adminUid, topicId) {
  await updateDoc(doc(db, "topics", topicId), {
    deleted: false,
    deletedAt: null,
    deletedBy: null,
    contentVersion: 0,
  });
  invalidateAdminCache("topics:admin");
  await _recordPendingChange("topicsVersion", 1, `♻️ Khôi phục chủ đề`);
  await writeAuditLog(adminUid, "RESTORE_TOPIC", topicId, {});
}

// ════════════════════════════════════════════
//  TRASH — Centralized deleted items management
// ════════════════════════════════════════════

/**
 * Get all soft-deleted items across collections for the Trash page
 */
export async function getDeletedItems() {
  const results = { words: [], topics: [], announcements: [] };

  try {
    // Deleted words
    const wordsQ = query(collection(db, "words"), where("deleted", "==", true), limit(200));
    const wordsSnap = await getDocs(wordsQ);
    results.words = wordsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("Failed to fetch deleted words:", err);
  }

  try {
    // Deleted topics
    const topicsQ = query(collection(db, "topics"), orderBy("order_index", "asc"));
    const topicsSnap = await getDocs(topicsQ);
    results.topics = topicsSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(t => t.deleted === true);
  } catch (err) {
    console.warn("Failed to fetch deleted topics:", err);
  }

  try {
    // Deleted announcements
    const annQ = query(collection(db, "announcements"), orderBy("priority", "asc"));
    const annSnap = await getDocs(annQ);
    results.announcements = annSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(a => a.deleted === true);
  } catch (err) {
    console.warn("Failed to fetch deleted announcements:", err);
  }

  return results;
}

/**
 * Permanently delete a word (irreversible)
 */
export async function permanentDeleteWord(adminUid, wordId) {
  const before = await getDoc(doc(db, "words", wordId));
  await deleteDoc(doc(db, "words", wordId));
  await writeAuditLog(adminUid, "PERMANENT_DELETE_WORD", wordId, {
    word: before.data()?.word,
  });
}

/**
 * Permanently delete a topic (irreversible)
 */
export async function permanentDeleteTopic(adminUid, topicId) {
  const before = await getDoc(doc(db, "topics", topicId));
  await deleteDoc(doc(db, "topics", topicId));
  await writeAuditLog(adminUid, "PERMANENT_DELETE_TOPIC", topicId, {
    name: before.data()?.name,
  });
}

/**
 * Permanently delete an announcement (irreversible)
 */
export async function permanentDeleteAnnouncement(adminUid, annId) {
  const before = await getDoc(doc(db, "announcements", annId));
  await deleteDoc(doc(db, "announcements", annId));
  await writeAuditLog(adminUid, "PERMANENT_DELETE_ANNOUNCEMENT", annId, {
    title: before.data()?.title,
  });
}

// ════════════════════════════════════════════
//  FEEDBACK & SUPPORT
// ════════════════════════════════════════════

/**
 * Get feedback tickets with optional filters
 */
export async function getFeedbackTickets({ type, status, pageSize = 50 } = {}) {
  let q;
  const constraints = [collection(db, "feedback")];

  if (type && status) {
    q = query(...constraints, where("type", "==", type), where("status", "==", status), orderBy("createdAt", "desc"), limit(pageSize));
  } else if (type) {
    q = query(...constraints, where("type", "==", type), orderBy("createdAt", "desc"), limit(pageSize));
  } else if (status) {
    q = query(...constraints, where("status", "==", status), orderBy("createdAt", "desc"), limit(pageSize));
  } else {
    q = query(...constraints, orderBy("createdAt", "desc"), limit(pageSize));
  }

  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Get count of new (unresolved) feedback tickets
 */
export async function getNewFeedbackCount() {
  try {
    const q = query(collection(db, "feedback"), where("status", "==", "new"));
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch {
    return 0;
  }
}

/**
 * Update feedback ticket status, admin note, and priority
 */
export async function updateFeedbackTicket(adminUid, ticketId, { status, adminNote, priority }) {
  const updates = { updatedAt: serverTimestamp() };
  if (status) {
    updates.status = status;
    updates.resolvedBy = adminUid;
  }
  if (adminNote !== undefined) {
    updates.adminNote = adminNote;
  }
  if (priority !== undefined) {
    updates.priority = priority;
  }

  await updateDoc(doc(db, "feedback", ticketId), updates);

  await writeAuditLog(adminUid, "UPDATE_FEEDBACK", ticketId, {
    status,
    priority,
    adminNote: adminNote?.substring(0, 100),
  });
}

/**
 * Soft delete a feedback ticket
 */
export async function softDeleteFeedback(adminUid, ticketId) {
  await updateDoc(doc(db, "feedback", ticketId), {
    deleted: true,
    deletedAt: serverTimestamp(),
    deletedBy: adminUid,
  });
  await writeAuditLog(adminUid, "DELETE_FEEDBACK", ticketId, {});
}


// ════════════════════════════════════════════
//  PLANS & REVENUE
// ════════════════════════════════════════════

/**
 * Get all subscription plans
 */
export async function getPlans() {
  const snap = await getDocs(query(collection(db, "plans"), orderBy("order")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Update a plan
 */
export async function updatePlan(adminUid, planId, changes) {
  const planRef = doc(db, "plans", planId);
  await updateDoc(planRef, {
    ...changes,
    updatedAt: serverTimestamp(),
  });

  // Record plan change into Pending Release so Admin can see & Publish it to clients
  try {
    const [updatedSnap, pendingSnap] = await Promise.all([
      getDoc(planRef),
      getDoc(doc(db, "system", "pendingRelease")),
    ]);
    const planData = updatedSnap.exists() ? updatedSnap.data() : changes;
    const prevPending = pendingSnap.exists() ? pendingSnap.data() : {};
    const nextPlansMap = {
      ...(prevPending.pendingPlans && typeof prevPending.pendingPlans === "object"
        ? prevPending.pendingPlans
        : {}),
      [planId]: {
        id: planId,
        name: planData?.name || planId,
        price: Number(planData?.price ?? 0),
        priceYearly: planData?.priceYearly ?? null,
        aiCallsPerDay:
          planData?.aiCallsPerDay ??
          planData?.limitations?.maxAiCallsPerDay ??
          0,
        isActive: planData?.isActive !== false,
      },
    };
    const quotaText =
      Number(nextPlansMap[planId].aiCallsPerDay) === -1
        ? "AI không giới hạn"
        : `${nextPlansMap[planId].aiCallsPerDay} lượt AI/ngày`;
    const priceText =
      nextPlansMap[planId].price === 0
        ? "Miễn phí"
        : `${Number(nextPlansMap[planId].price).toLocaleString("vi-VN")}đ/tháng`;
    const timeString = new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    await setDoc(
      doc(db, "system", "pendingRelease"),
      {
        pendingPlans: nextPlansMap,
        pendingPlansCount: Object.keys(nextPlansMap).length,
        changesSummary: arrayUnion(
          `[${timeString}] 💎 Cập nhật gói ${nextPlansMap[planId].name}: ${priceText} · ${quotaText}`
        ),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Failed to record pending plan release:", err);
  }

  await writeAuditLog(adminUid, "UPDATE_PLAN", planId, { changedFields: Object.keys(changes) });
}

/**
 * Get revenue statistics
 */
export async function getRevenueStats() {
  const paymentDocs = await _getAllPaymentsDocs();
  const payments = paymentDocs.map((d) => ({ id: d.id, ...d.data() }));

  const completed = payments.filter((p) => p.status === "completed");
  const totalRevenue = completed.reduce((sum, p) => sum + (p.amount || 0), 0);

  // This month
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  const thisMonth = completed.filter((p) => {
    const d = p.createdAt?.toDate ? p.createdAt.toDate() : new Date(p.createdAt);
    return d >= startOfMonth;
  });
  const lastMonth = completed.filter((p) => {
    const d = p.createdAt?.toDate ? p.createdAt.toDate() : new Date(p.createdAt);
    return d >= startOfLastMonth && d <= endOfLastMonth;
  });

  const thisMonthRevenue = thisMonth.reduce((sum, p) => sum + (p.amount || 0), 0);
  const lastMonthRevenue = lastMonth.reduce((sum, p) => sum + (p.amount || 0), 0);
  const growthPercent = lastMonthRevenue > 0
    ? Math.round(((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100)
    : thisMonthRevenue > 0 ? 100 : 0;

  // Active subscriptions
  const activeSubscriptions = completed.filter((p) => {
    if (!p.expiresAt) return false;
    const exp = p.expiresAt?.toDate ? p.expiresAt.toDate() : new Date(p.expiresAt);
    return exp > now;
  }).length;

  // Count unique users with a currently active paid entitlement.
  const activeUserIds = new Set();
  completed.forEach((p) => {
    const exp = p.expiresAt?.toDate ? p.expiresAt.toDate() : new Date(p.expiresAt || 0);
    if (exp > now && p.userId) activeUserIds.add(p.userId);
  });

  return {
    totalRevenue,
    thisMonthRevenue,
    lastMonthRevenue,
    growthPercent,
    totalTransactions: payments.length,
    successfulTransactions: completed.length,
    failedTransactions: payments.filter((p) => p.status === "failed").length,
    activeSubscriptions: activeUserIds.size,  };
}

/**
 * Get revenue by month (for chart)
 */
export async function getRevenueByMonth(months = 6) {
  const paymentDocs = await _getAllPaymentsDocs();
  const completed = paymentDocs
    .map((d) => d.data())
    .filter((p) => p.status === "completed");

  const monthlyData = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
    const label = start.toLocaleDateString("vi-VN", { month: "short", year: "2-digit" });
    const monthPayments = completed.filter((p) => {
      const d = p.createdAt?.toDate ? p.createdAt.toDate() : new Date(p.createdAt);
      return d >= start && d <= end;
    });
    monthlyData.push({
      month: label,
      revenue: monthPayments.reduce((sum, p) => sum + (p.amount || 0), 0),
      transactions: monthPayments.length,
    });
  }
  return monthlyData;
}

/**
 * Get revenue breakdown by plan
 */
export async function getRevenueByPlan() {
  const paymentDocs = await _getAllPaymentsDocs();
  const completed = paymentDocs
    .map((d) => d.data())
    .filter((p) => p.status === "completed");

  const byPlan = { plus: { revenue: 0, count: 0 }, premium: { revenue: 0, count: 0 } };
  completed.forEach((p) => {
    const plan = p.plan || p.planId;
    if (!byPlan[plan]) return;
    byPlan[plan].revenue += Number(p.amount) || 0;
    byPlan[plan].count++;
  });

  return Object.entries(byPlan)
    .filter(([, data]) => data.count > 0)
    .map(([name, data]) => ({
    name: name.charAt(0).toUpperCase() + name.slice(1),
    value: data.revenue,
    count: data.count,
  }));
}

/**
 * Get payment method distribution
 */
export async function getPaymentMethodStats() {
  const paymentDocs = await _getAllPaymentsDocs();
  const completed = paymentDocs
    .map((d) => d.data())
    .filter((p) => p.status === "completed");

  const byMethod = {};
  completed.forEach((p) => {
    const method = String(p.method || (p.provider === "VNPAY" ? "vnpay" : "unknown")).toLowerCase();
    if (method === "unknown") return;
    if (!byMethod[method]) byMethod[method] = 0;
    byMethod[method]++;
  });

  const labels = {
    momo: "MoMo",
    vnpay: "VNPay",
    bank_transfer: "Chuyển khoản",
    demo: "Demo",
  };

  return Object.entries(byMethod)
    .filter(([method]) => method !== "unknown")
    .map(([method, count]) => ({
      name: labels[method] || "Không xác định",
      value: count,
    }));
}

/**
 * Get recent payments (for table)
 */
export async function getPaymentHistory({ pageSize = 20 } = {}) {
  const q = query(
    collection(db, "payments"),
    orderBy("createdAt", "desc"),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      plan: data.plan || data.planId || "unknown",
      method: String(data.method || (data.provider === "VNPAY" ? "vnpay" : "unknown")).toLowerCase(),
      userName: data.userName || null,
      userEmail: data.userEmail || null,
      createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
      completedAt: data.completedAt?.toDate ? data.completedAt.toDate().toISOString() : data.completedAt,
      expiresAt: data.expiresAt?.toDate ? data.expiresAt.toDate().toISOString() : data.expiresAt,
    };
  });

  const missingUserIds = [...new Set(rows.filter((r) => !r.userName && r.userId).map((r) => r.userId))];
  if (missingUserIds.length) {
    const userDocs = await Promise.all(missingUserIds.map((uid) => getDoc(doc(db, "users", uid))));
    const users = new Map(userDocs.map((snap) => [snap.id, snap.exists() ? snap.data() : {}]));
    rows.forEach((row) => {
      const user = users.get(row.userId);
      if (user) {
        row.userName = user.displayName || user.name || user.email || "Unknown";
        row.userEmail = user.email || row.userEmail || "";
      }
    });
  }
  return rows;
}

/**
 * Get user plan distribution (for pie chart)
 */
export async function getPlanDistribution() {
  const userDocs = await _getAllUsersDocs();
  const dist = { free: 0, plus: 0, premium: 0 };
  userDocs.forEach((d) => {
    const plan = d.data().plan || "free";
    if (dist[plan] !== undefined) dist[plan]++;
    else dist.free++;
  });
  return Object.entries(dist).map(([name, value]) => ({
    name: name.charAt(0).toUpperCase() + name.slice(1),
    value,
  }));
}

// ===== PHASE 2: ENHANCED ADMIN STATS =====

function toMillis(v) {
  if (!v) return 0;
  if (typeof v.toMillis === "function") return v.toMillis();
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/**
 * User growth by month (new users + cumulative)
 */
export async function getUserGrowthByMonth(months = 6) {
  const userDocs = await _getAllUsersDocs();
  const now = new Date();
  const buckets = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      name: `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`,
      newUsers: 0,
      total: 0,
    });
  }
  const startMs = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1).getTime();
  let before = 0;
  userDocs.forEach((docSnap) => {
    const ms = toMillis(docSnap.data().createdAt);
    if (!ms) return;
    if (ms < startMs) {
      before++;
      return;
    }
    const d = new Date(ms);
    const b = buckets.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (b) b.newUsers++;
  });
  let running = before;
  buckets.forEach((b) => {
    running += b.newUsers;
    b.total = running;
  });
  return buckets.map(({ name, newUsers, total }) => ({ name, newUsers, total }));
}

/**
 * Conversion funnel: All users -> Paid (Plus+Premium) -> Premium
 */
export async function getConversionFunnel() {
  const userDocs = await _getAllUsersDocs();
  let total = 0, plus = 0, premium = 0;
  userDocs.forEach((d) => {
    total++;
    const plan = d.data().plan || "free";
    if (plan === "plus") plus++;
    else if (plan === "premium") premium++;
  });
  const paid = plus + premium;
  const pct = (n, base) => (base > 0 ? Math.round((n / base) * 1000) / 10 : 0);
  return {
    steps: [
      { name: "Tổng users", value: total, rate: 100 },
      { name: "Trả phí (Plus+Premium)", value: paid, rate: pct(paid, total) },
      { name: "Premium", value: premium, rate: pct(premium, total) },
    ],
    freeToPlus: pct(plus, total),
    plusToPremium: pct(premium, paid),
  };
}

/**
 * Topic learning stats: aggregate users.topicProgress by parent topic.
 * topicProgress stores learned-word counts, while topic totals come from the
 * catalog tree (parent + children). This avoids relying on optional denormalized
 * learner_count/avg_completion fields that are absent on older topics.
 */
export async function getTopicLearningStats() {
  const allTopics = await getTopicsAdmin();
  const parents = allTopics.filter((topic) => !topic.parent_id && !topic.parentId);
  const childrenByParent = new Map();

  for (const topic of allTopics) {
    const parentId = topic.parent_id || topic.parentId;
    if (!parentId) continue;
    const children = childrenByParent.get(parentId) || [];
    children.push(topic);
    childrenByParent.set(parentId, children);
  }

  const userDocs = await _getAllUsersDocs();
  const userCount = userDocs.length;
  return parents
    .map((topic) => {
      const topicId = topic.id;
      const children = childrenByParent.get(topicId) || [];
      const topicIds = [topicId, ...children.map((child) => child.id)];
      const words = topicIds.reduce((sum, id) => {
        const catalogTopic = allTopics.find((item) => item.id === id);
        return sum + Number(catalogTopic?.total_words || 0);
      }, 0);

      let learners = 0;
      let completionSum = 0;
      userDocs.forEach((userDoc) => {
        const progress = userDoc.data().topicProgress || {};
        const learned = topicIds.reduce((sum, id) => sum + Number(progress[id] || 0), 0);
        if (learned > 0) learners++;
        if (words > 0) completionSum += Math.min(100, (learned / words) * 100);
      });

      return {
        name: topic.name,
        words,
        learners,
        completionRate: userCount > 0 && words > 0
          ? Math.round(completionSum / userCount)
          : 0,
        color: topic.color_hex || "#3b82f6",
      };
    })
    .sort((a, b) => b.learners - a.learners || b.words - a.words)
    .slice(0, 8);
}

// ════════════════════════════════════════════
//  AI USAGE STATS (Phase 3.4) — doc ai_logs, 7 ngay
// ════════════════════════════════════════════

/**
 * Thong ke Local AI tu collection ai_logs.
 * ai_logs: { uid, feature, source: "ollama"|"cache", ok, reason, latencyMs, createdAt }
 */
export async function getAiUsageStats(days = 7) {
  return cachedAdminFetch(`aiUsage:${days}`, 60_000, async () => {
    const since = Timestamp.fromDate(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
    const snap = await getDocs(
      query(
        collection(db, "ai_logs"),
        where("createdAt", ">=", since),
        orderBy("createdAt", "desc"),
        limit(1000)
      )
    );

    const total = snap.size;
    let okCount = 0, cacheCount = 0, ollamaOk = 0, failCount = 0;
    let latencySum = 0, latencyN = 0;
    const byReason = {};
    const byFeature = {};
    const byDay = {};

    snap.forEach((d) => {
      const x = d.data();
      const feature = x.feature || "unknown";
      byFeature[feature] = (byFeature[feature] || 0) + 1;

      const created = x.createdAt?.toDate ? x.createdAt.toDate() : null;
      if (created) {
        const key = created.toISOString().slice(0, 10);
        byDay[key] = (byDay[key] || 0) + 1;
      }

      if (x.ok) {
        okCount++;
        if (x.source === "cache") cacheCount++;
        else ollamaOk++;
      } else {
        failCount++;
        const r = x.reason || "unknown";
        byReason[r] = (byReason[r] || 0) + 1;
      }

      // Do tre TB chi tinh request that su qua Ollama (khong tinh cache)
      if (x.ok && x.source !== "cache" && typeof x.latencyMs === "number") {
        latencySum += x.latencyMs;
        latencyN++;
      }
    });

    const pct = (n) => (total ? Math.round((n / total) * 1000) / 10 : 0);
    return {
      days,
      total,
      okCount,
      ollamaOk,
      cacheCount,
      failCount,
      ollamaPct: pct(ollamaOk),
      cachePct: pct(cacheCount),
      fallbackPct: pct(failCount), // request ma app phai fallback sang cloud
      avgLatencyMs: latencyN ? Math.round(latencySum / latencyN) : 0,
      byReason: Object.entries(byReason).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
      byFeature: Object.entries(byFeature).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
      byDay: Object.entries(byDay).map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)),
      truncated: total >= 1000,
    };
  });
}
