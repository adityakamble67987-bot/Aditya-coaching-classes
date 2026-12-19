import type {
  AttendanceRecord,
  Batch,
  ExamResult,
  FeeRecord,
  Notice,
  ProgressReminder,
  SmartAlert,
  TestAttempt,
  UserProfile,
  UserRole,
} from '../types/meridian';
import { formatCurrency } from './currency';
import { getTodayIso, normalizeFeeRecord } from './feeManagement';
import {
  buildAbsenceWhatsAppText,
  buildFeeReminderWhatsAppText,
  buildProgressReminderAlertMessage,
} from './whatsapp';

function diffDaysForward(todayIso: string, targetIso: string): number {
  const start = Date.parse(`${(todayIso || '').slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${(targetIso || '').slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 9999;
  return Math.round((end - start) / 86400000);
}

export function buildSmartAlerts(params: {
  role: UserRole;
  user: UserProfile;
  users: UserProfile[];
  batches: Batch[];
  attendance: AttendanceRecord[];
  fees: FeeRecord[];
  exams: ExamResult[];
  testAttempts: TestAttempt[];
  notices: Notice[];
  progressReminders?: ProgressReminder[];
  instituteName?: string;
  currencyCode?: string;
  dailyLateFee?: number;
  todayIso?: string;
}): SmartAlert[] {
  const {
    role,
    user,
    users,
    batches,
    attendance,
    fees,
    exams,
    testAttempts,
    notices,
    progressReminders = [],
    instituteName = 'Aditya Coaching Classes',
    currencyCode = 'INR',
    dailyLateFee = 25,
    todayIso = getTodayIso(),
  } = params;

  const alerts: SmartAlert[] = [];
  const userMap = new Map(users.map((u) => [u.uid, u]));
  const batchMap = new Map(batches.map((b) => [b.id, b]));
  const linkedStudentSet = new Set(user.linkedStudentIds || []);
  const assignedBatchSet = new Set(
    batches.filter((b) => b.teacherId === user.uid).map((b) => b.id)
  );

  const findLinkedParent = (studentId: string): UserProfile | undefined =>
    users.find(
      (u) => u.role === 'parent' && (u.linkedStudentIds || []).includes(studentId)
    );

  const isRelevantStudent = (studentId: string, batchId?: string): boolean => {
    if (role === 'owner' || role === 'teacher') return true;
    if (role === 'student') return studentId === user.uid;
    if (role === 'parent') return linkedStudentSet.has(studentId);
    if (batchId && assignedBatchSet.has(batchId)) return true;
    return false;
  };

  // 1. Student Absent Alerts
  const recentAbsences = attendance
    .filter((rec) => {
      if (rec.status !== 'absent') return false;
      if (role === 'owner' || role === 'teacher') return true;
      return isRelevantStudent(rec.studentId, rec.batchId);
    })
    .sort((a, b) => (b.sessionDate || '').localeCompare(a.sessionDate || ''))
    .slice(0, role === 'owner' || role === 'teacher' ? 24 : 8);

  for (const abs of recentAbsences) {
    const stu = userMap.get(abs.studentId);
    const parent = findLinkedParent(abs.studentId);
    const stuName = abs.studentName || stu?.displayName || abs.studentId;
    const batchName = batchMap.get(abs.batchId)?.name || abs.batchId;
    const parentPhone = parent?.phone || stu?.parentPhone || '';
    const isDemoData = Boolean(stu?.isTestData || stu?.isTestAccount);
    const preparedMessage = buildAbsenceWhatsAppText({
      instituteName,
      studentName: stuName,
      batchName,
      sessionDate: abs.sessionDate,
      status: 'absent',
      parentName: parent?.displayName,
    });

    alerts.push({
      id: `alert_abs_${abs.id}`,
      category: 'absence',
      alertCategory: 'absent_alerts',
      severity: 'urgent',
      title: `Absent Alert · ${stuName}`,
      message: `${stuName} was marked ABSENT in ${batchName} on ${abs.sessionDate}.`,
      date: abs.sessionDate,
      studentId: abs.studentId,
      studentName: stuName,
      studentCode: stu?.admissionId || stu?.rollNumber,
      batchId: abs.batchId,
      batchName,
      parentName: parent?.displayName,
      parentRelationship: parent?.relationship,
      parentPhone,
      preparedMessage,
      isDemoData,
      actionTab: role === 'student' ? 'history' : 'attendance',
      actionLabel: 'View Attendance',
    });
  }

  // 1b. Student Late Arrival Alerts
  const recentLateArrivals = attendance
    .filter((rec) => {
      if (rec.status !== 'late') return false;
      if (role === 'owner' || role === 'teacher') return true;
      return isRelevantStudent(rec.studentId, rec.batchId);
    })
    .sort((a, b) => (b.sessionDate || '').localeCompare(a.sessionDate || ''))
    .slice(0, role === 'owner' || role === 'teacher' ? 24 : 8);

  for (const lateRec of recentLateArrivals) {
    const stu = userMap.get(lateRec.studentId);
    const parent = findLinkedParent(lateRec.studentId);
    const stuName = lateRec.studentName || stu?.displayName || lateRec.studentId;
    const batchName = batchMap.get(lateRec.batchId)?.name || lateRec.batchId;
    const parentPhone = parent?.phone || stu?.parentPhone || '';
    const isDemoData = Boolean(stu?.isTestData || stu?.isTestAccount);
    const preparedMessage = buildAbsenceWhatsAppText({
      instituteName,
      studentName: stuName,
      batchName,
      sessionDate: lateRec.sessionDate,
      status: 'late',
      parentName: parent?.displayName,
    });

    alerts.push({
      id: `alert_late_${lateRec.id}`,
      category: 'late_arrival',
      alertCategory: 'late_arrival_alerts',
      severity: 'warning',
      title: `Late Arrival · ${stuName}`,
      message: `${stuName} arrived LATE to ${batchName} on ${lateRec.sessionDate}.`,
      date: lateRec.sessionDate,
      studentId: lateRec.studentId,
      studentName: stuName,
      studentCode: stu?.admissionId || stu?.rollNumber,
      batchId: lateRec.batchId,
      batchName,
      parentName: parent?.displayName,
      parentRelationship: parent?.relationship,
      parentPhone,
      preparedMessage,
      isDemoData,
      actionTab: role === 'student' ? 'history' : 'attendance',
      actionLabel: 'View Attendance',
    });
  }

  // 2, 3, 4. Fee Alerts (Overdue, Late Fee, and Pending) — Available to Owner, Teacher, Student, Parent
  const scopedFees = fees.filter((f) => isRelevantStudent(f.studentId, f.batchId));
  for (const rawFee of scopedFees) {
    const norm = normalizeFeeRecord(rawFee, todayIso, userMap, dailyLateFee);
    if (norm.status === 'paid' || norm.remainingBalance <= 0) continue;

    const stu = userMap.get(rawFee.studentId);
    const parent =
      (rawFee.parentId ? userMap.get(rawFee.parentId) : undefined) ||
      findLinkedParent(rawFee.studentId);
    const stuName = rawFee.studentName || stu?.displayName || rawFee.studentId;
    const parentName = rawFee.parentName || parent?.displayName;
    const parentRelationship = rawFee.parentRelationship || parent?.relationship;
    const parentPhone = rawFee.parentPhone || parent?.phone || stu?.parentPhone || '';
    const studentCode = rawFee.studentCode || stu?.admissionId || stu?.rollNumber;
    const isDemoData = Boolean(norm.isTestData || stu?.isTestData || stu?.isTestAccount);

    if (norm.status === 'overdue') {
      const preparedMessage = buildFeeReminderWhatsAppText({
        instituteName,
        studentName: stuName,
        fee: rawFee,
        amount: norm.remainingBalance,
        lateFee: norm.lateFee,
        dueDate: rawFee.dueDate,
        currencyCode: rawFee.currencyCode || currencyCode,
        isOverdue: true,
      });

      alerts.push({
        id: `alert_overdue_${rawFee.id}`,
        category: 'overdue_fee',
        alertCategory: 'overdue_fee_alerts',
        severity: 'urgent',
        title: `Overdue Fee · ${stuName}`,
        message: `${rawFee.title}: ${formatCurrency(norm.totalPayableWithLateFee, rawFee.currencyCode || currencyCode)} overdue since ${rawFee.dueDate} (${norm.daysOverdue}d).`,
        date: rawFee.dueDate,
        studentId: rawFee.studentId,
        studentName: stuName,
        studentCode,
        batchId: rawFee.batchId,
        batchName: rawFee.batchName,
        feeId: rawFee.id,
        parentName,
        parentRelationship,
        parentPhone,
        preparedMessage,
        amountDue: norm.totalPayableWithLateFee,
        dueDate: rawFee.dueDate,
        isDemoData,
        actionTab: 'fees',
        actionLabel: 'Inspect Fee',
      });

      if (norm.lateFee > 0) {
        const preparedLateFeeMessage = buildFeeReminderWhatsAppText({
          instituteName,
          studentName: stuName,
          fee: rawFee,
          amount: norm.remainingBalance,
          lateFee: norm.lateFee,
          dueDate: rawFee.dueDate,
          currencyCode: rawFee.currencyCode || currencyCode,
          isOverdue: true,
          isLateFee: true,
        });

        alerts.push({
          id: `alert_latefee_${rawFee.id}`,
          category: 'late_fee',
          alertCategory: 'late_fee_alerts',
          severity: 'urgent',
          title: `Late Fee Added · ${stuName}`,
          message: `${formatCurrency(norm.lateFee, rawFee.currencyCode || currencyCode)} late fee added (${norm.daysOverdue}d overdue). Updated payable: ${formatCurrency(norm.totalPayableWithLateFee, rawFee.currencyCode || currencyCode)}.`,
          date: rawFee.dueDate,
          studentId: rawFee.studentId,
          studentName: stuName,
          studentCode,
          batchId: rawFee.batchId,
          batchName: rawFee.batchName,
          feeId: rawFee.id,
          parentName,
          parentRelationship,
          parentPhone,
          preparedMessage: preparedLateFeeMessage,
          amountDue: norm.totalPayableWithLateFee,
          dueDate: rawFee.dueDate,
          isDemoData,
          actionTab: 'fees',
          actionLabel: 'View Late Fee',
        });
      }
    } else {
      const daysUntilDue = diffDaysForward(todayIso, rawFee.dueDate);
      const preparedMessage = buildFeeReminderWhatsAppText({
        instituteName,
        studentName: stuName,
        fee: rawFee,
        amount: norm.remainingBalance,
        lateFee: 0,
        dueDate: rawFee.dueDate,
        currencyCode: rawFee.currencyCode || currencyCode,
        isOverdue: false,
      });

      if (daysUntilDue >= 0 && daysUntilDue <= 7) {
        alerts.push({
          id: `alert_due_soon_${rawFee.id}`,
          category: 'upcoming_due',
          alertCategory: 'pending_fee_alerts',
          severity: daysUntilDue <= 2 ? 'warning' : 'info',
          title:
            daysUntilDue === 0
              ? `Fee Due Today · ${stuName}`
              : `Pending Fee Due in ${daysUntilDue}d · ${stuName}`,
          message: `${rawFee.title} (${formatCurrency(norm.remainingBalance, rawFee.currencyCode || currencyCode)}) is due on ${rawFee.dueDate}.`,
          date: rawFee.dueDate,
          studentId: rawFee.studentId,
          studentName: stuName,
          studentCode,
          batchId: rawFee.batchId,
          batchName: rawFee.batchName,
          feeId: rawFee.id,
          parentName,
          parentRelationship,
          parentPhone,
          preparedMessage,
          amountDue: norm.remainingBalance,
          dueDate: rawFee.dueDate,
          isDemoData,
          actionTab: 'fees',
          actionLabel: 'View Due Date',
        });
      } else {
        alerts.push({
          id: `alert_pending_${rawFee.id}`,
          category: 'pending_fee',
          alertCategory: 'pending_fee_alerts',
          severity: 'info',
          title: `Pending Fee · ${stuName}`,
          message: `${rawFee.title} balance of ${formatCurrency(norm.remainingBalance, rawFee.currencyCode || currencyCode)} is due on ${rawFee.dueDate}.`,
          date: rawFee.dueDate,
          studentId: rawFee.studentId,
          studentName: stuName,
          studentCode,
          batchId: rawFee.batchId,
          batchName: rawFee.batchName,
          feeId: rawFee.id,
          parentName,
          parentRelationship,
          parentPhone,
          preparedMessage,
          amountDue: norm.remainingBalance,
          dueDate: rawFee.dueDate,
          isDemoData,
          actionTab: 'fees',
          actionLabel: 'View Fee',
        });
      }
    }
  }

  // 5. Progress Report Reminders Alerts
  const scopedReminders = progressReminders
    .filter((rem) => rem.status === 'scheduled' && isRelevantStudent(rem.studentId))
    .sort((a, b) => (a.reminderDate || '').localeCompare(b.reminderDate || ''))
    .slice(0, role === 'owner' || role === 'teacher' ? 24 : 6);

  for (const rem of scopedReminders) {
    const stu = userMap.get(rem.studentId);
    const parent = findLinkedParent(rem.studentId);
    const stuName = rem.studentName || stu?.displayName || rem.studentId;
    const parentPhone = parent?.phone || stu?.parentPhone || rem.studentPhone || '';
    const isDemoData = Boolean(rem.isTestData || stu?.isTestData || stu?.isTestAccount);
    const daysAway = diffDaysForward(todayIso, rem.reminderDate);
    alerts.push({
      id: `alert_prog_${rem.id}`,
      category: 'progress_reminder',
      alertCategory: 'progress_reminders',
      severity: daysAway <= 0 ? 'warning' : 'info',
      title: `Progress Reminder · ${stuName}`,
      message: `${rem.title} scheduled for ${rem.reminderDate}.${rem.notes ? ` ${rem.notes}` : ''}`,
      date: rem.reminderDate,
      studentId: rem.studentId,
      studentName: stuName,
      studentCode: rem.studentCode || stu?.admissionId || stu?.rollNumber,
      batchName: rem.batchName,
      parentName: parent?.displayName,
      parentRelationship: parent?.relationship,
      parentPhone,
      preparedMessage: buildProgressReminderAlertMessage(stuName),
      isDemoData,
      actionTab: 'performance',
      actionLabel: 'Open Progress',
    });
  }

  // 6. New Examination Results (General Institute Notifications)
  const scopedExams = exams
    .filter((ex) => {
      if (role === 'teacher') return assignedBatchSet.has(ex.batchId) || true;
      return isRelevantStudent(ex.studentId, ex.batchId);
    })
    .sort((a, b) => (b.examDate || '').localeCompare(a.examDate || ''))
    .slice(0, 6);

  for (const ex of scopedExams) {
    const stuName = ex.studentName || userMap.get(ex.studentId)?.displayName || ex.studentId;
    const pct = ex.maxScore > 0 ? Math.round((ex.score / ex.maxScore) * 100) : 0;
    alerts.push({
      id: `alert_exam_${ex.id}`,
      category: 'exam_result',
      alertCategory: 'general',
      severity: 'success',
      title: `Exam Result · ${ex.examTitle}`,
      message: `${stuName} scored ${ex.score}/${ex.maxScore} (${pct}% · Grade ${ex.grade}) in ${ex.subject}.`,
      date: ex.examDate,
      studentId: ex.studentId,
      studentName: stuName,
      batchId: ex.batchId,
      actionTab: role === 'owner' ? 'tests' : 'exams',
      actionLabel: 'View Results',
    });
  }

  const scopedEvaluatedAttempts = testAttempts
    .filter((att) => {
      if (att.status !== 'evaluated' || att.score === undefined) return false;
      if (role === 'teacher') return assignedBatchSet.has(att.batchId);
      return isRelevantStudent(att.studentId, att.batchId);
    })
    .slice(0, 4);

  for (const att of scopedEvaluatedAttempts) {
    const stuName = att.studentName || userMap.get(att.studentId)?.displayName || att.studentId;
    alerts.push({
      id: `alert_attempt_${att.id}`,
      category: 'exam_result',
      alertCategory: 'general',
      severity: 'success',
      title: `Test Evaluated · ${stuName}`,
      message: `Scored ${att.score}/${att.maxScore ?? 100} (${att.percentage ?? 0}%)${att.rank ? ` · Rank #${att.rank}` : ''}.`,
      date: (att.submittedAt || att.createdAt || todayIso).slice(0, 10),
      studentId: att.studentId,
      studentName: stuName,
      batchId: att.batchId,
      actionTab: role === 'owner' ? 'tests' : 'exams',
      actionLabel: 'View Score',
    });
  }

  // 7. Important Institute Announcements (General Institute Notifications)
  const audienceMatches = (audience: Notice['audience']) => {
    if (role === 'owner' || audience === 'all') return true;
    if (role === 'teacher') return audience === 'teachers';
    if (role === 'student') return audience === 'students';
    if (role === 'parent') return audience === 'parents';
    return false;
  };

  for (const notice of notices.filter((n) => audienceMatches(n.audience)).slice(0, 8)) {
    alerts.push({
      id: `alert_notice_${notice.id}`,
      category: 'announcement',
      alertCategory: 'general',
      severity:
        notice.priority === 'urgent'
          ? 'urgent'
          : notice.priority === 'important'
            ? 'warning'
            : 'info',
      title: `${notice.priority === 'urgent' ? 'URGENT · ' : ''}${notice.title}`,
      message: notice.body,
      date: (notice.createdAt || todayIso).slice(0, 10),
      actionTab:
        role === 'owner'
          ? 'notifications'
          : role === 'student'
            ? 'notices'
            : role === 'parent'
              ? 'communication'
              : 'messaging',
      actionLabel: 'Read Notice',
    });
  }

  const severityOrder: Record<SmartAlert['severity'], number> = {
    urgent: 0,
    warning: 1,
    success: 2,
    info: 3,
  };

  return alerts.sort((a, b) => {
    if (severityOrder[a.severity] !== severityOrder[b.severity]) {
      return severityOrder[a.severity] - severityOrder[b.severity];
    }
    return (b.date || '').localeCompare(a.date || '');
  });
}
