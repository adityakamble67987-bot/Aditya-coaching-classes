export type UserRole = 'owner' | 'teacher' | 'student' | 'parent';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';
export type AttendanceMethod = 'manual' | 'qr' | 'biometric' | 'auto';

export interface Institute {
  id: string;
  name: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  currencyCode?: string;
  academicYear?: string;
  ownerId?: string;
  ownerEmail?: string;
  whatsappEnabled?: boolean;
  whatsappTemplatePrefix?: string;
  whatsappCloudConfigured?: boolean;
  whatsappPhoneNumberId?: string;
  smsProviderConfigured?: boolean;
  smsProviderName?: string;
  smsSenderId?: string;
  smsApiEndpoint?: string;
  overdueDailyLateFee?: number;
  logoUrl?: string;
  subjectsCatalog?: string[];
  autoAbsenceAlert?: boolean;
  autoFeeReminder?: boolean;
  twoFactorRequired?: boolean;
  sessionTimeoutMinutes?: number;
  instituteCode?: string;
  saasPlan?: 'starter' | 'growth' | 'enterprise';
  maxStudents?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type TeacherAttendanceStatus = 'present' | 'late' | 'half_day' | 'leave' | 'absent';

export interface TeacherAttendanceRecord {
  id: string;
  instituteId?: string;
  teacherId: string;
  teacherName: string;
  date: string;
  status: TeacherAttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  markedBy?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type NotificationCenterCategory =
  | 'absent_alerts'
  | 'late_arrival_alerts'
  | 'pending_fee_alerts'
  | 'overdue_fee_alerts'
  | 'late_fee_alerts'
  | 'progress_reminders'
  | 'general';

export type AlertDispatchStatus =
  | 'new'
  | 'message_prepared'
  | 'opened_whatsapp'
  | 'opened_sms'
  | 'sent'
  | 'dismissed';

export type SmartAlertCategory =
  | 'absence'
  | 'late_arrival'
  | 'overdue_fee'
  | 'pending_fee'
  | 'late_fee'
  | 'upcoming_due'
  | 'progress_reminder'
  | 'exam_result'
  | 'announcement';

export interface SmartAlert {
  id: string;
  category: SmartAlertCategory;
  alertCategory?: NotificationCenterCategory;
  severity: 'urgent' | 'warning' | 'info' | 'success';
  title: string;
  message: string;
  date: string;
  studentId?: string;
  studentName?: string;
  studentCode?: string;
  batchId?: string;
  batchName?: string;
  feeId?: string;
  parentName?: string;
  parentRelationship?: string;
  parentPhone?: string;
  preparedMessage?: string;
  amountDue?: number;
  dueDate?: string;
  isDemoData?: boolean;
  actionTab?: string;
  actionLabel?: string;
}

export type InvitationStatus = 'pending' | 'sent' | 'activated' | 'revoked';
export type UserGender = 'boy' | 'girl' | 'other';
export type AvatarType = 'boy' | 'girl' | 'teacher' | 'parent' | 'owner' | 'custom';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  role: UserRole;
  instituteId?: string;
  status?: 'active' | 'pending_verification' | 'inactive' | 'suspended';
  linkedStudentIds?: string[];
  assignedBatchIds?: string[];
  enrolledBatchIds?: string[];
  authorizedTeacherIds?: string[];
  gender?: UserGender;
  avatarType?: AvatarType;
  photoURL?: string;
  parentPhone?: string;
  parentEmail?: string;
  relationship?: string;
  subjects?: string[];
  rollNumber?: string;
  admissionId?: string;
  admissionSeq?: number;
  memberCode?: string;
  memberSeq?: number;
  course?: string;
  className?: string;
  address?: string;
  admissionDate?: string;
  otpVerified?: boolean;
  passwordSet?: boolean;
  accountActivated?: boolean;
  linkedProfileUid?: string;
  passwordResetRequestedAt?: string;
  invitationStatus?: InvitationStatus;
  invitationTokenId?: string;
  invitationSentAt?: string;
  invitationExpiresAt?: string;
  activatedAt?: string;
  notifyOnAbsence: boolean;
  notifyOnNotices: boolean;
  notifyOnFees?: boolean;
  whatsappNotifications?: boolean;
  smsNotifications?: boolean;
  twoFactorEnabled?: boolean;
  isTestAccount?: boolean;
  isTestData?: boolean;
  testLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleInvite {
  id: string;
  email: string;
  displayName: string;
  phone?: string;
  role: UserRole;
  instituteId?: string;
  linkedStudentIds?: string[];
  batchIds?: string[];
  subjects?: string[];
  rollNumber?: string;
  admissionId?: string;
  memberCode?: string;
  memberSeq?: number;
  course?: string;
  gender?: UserGender;
  preCreatedUserId?: string;
  claimedUid?: string;
  claimed?: boolean;
  invitationStatus?: InvitationStatus;
  invitationTokenId?: string;
  invitationSentAt?: string;
  invitationExpiresAt?: string;
  activatedAt?: string;
  revokedAt?: string;
  isTestAccount?: boolean;
  testLabel?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Batch {
  id: string;
  instituteId?: string;
  name: string;
  subject: string;
  schedule: string;
  room: string;
  teacherId: string;
  teacherName: string;
  standard?: string;
  academicSession?: string;
  monthlyFee?: number;
  capacity?: number;
  status?: 'active' | 'inactive' | 'archived';
  isTestAccount?: boolean;
  testLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Enrollment {
  id: string;
  instituteId?: string;
  batchId: string;
  studentId: string;
  studentName?: string;
  parentId?: string;
  status: 'active' | 'inactive' | 'completed';
  enrolledAt?: string;
  isTestAccount?: boolean;
  testLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  instituteId?: string;
  batchId: string;
  studentId: string;
  studentName?: string;
  sessionDate: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  markedBy?: string;
  markedByName?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Notice {
  id: string;
  instituteId?: string;
  title: string;
  body: string;
  audience: 'all' | 'students' | 'parents' | 'teachers';
  priority?: 'normal' | 'important' | 'urgent';
  authorId?: string;
  authorName: string;
  whatsappDispatched?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface FeePaymentEntry {
  id: string;
  amount: number;
  paidDate: string;
  paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
  receiptNo: string;
  recordedBy?: string;
  note?: string;
  isTestData?: boolean;
}

export interface FeeRecord {
  id: string;
  instituteId?: string;
  studentId: string;
  studentName?: string;
  studentCode?: string;
  studentPhone?: string;
  batchId: string;
  batchName: string;
  course?: string;
  admissionDate?: string;
  parentId?: string;
  parentName?: string;
  parentRelationship?: string;
  parentPhone?: string;
  parentContactLabel?: string;
  title: string;
  amount: number;
  discountAmount?: number;
  discountReason?: string;
  lateFee?: number;
  paidAmount?: number;
  currencyCode?: string;
  dueDate: string;
  paidDate?: string;
  paymentMethod?: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
  status: 'pending' | 'partial' | 'paid' | 'overdue';
  receiptNo?: string;
  notes?: string;
  paymentHistory?: FeePaymentEntry[];
  isTestData?: boolean;
  testLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudyMaterial {
  id: string;
  instituteId?: string;
  batchId: string;
  batchName?: string;
  title: string;
  subject: string;
  format: string;
  summary: string;
  resourceUrl?: string;
  uploadedBy?: string;
  uploadedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExamResult {
  id: string;
  instituteId?: string;
  batchId: string;
  studentId: string;
  studentName?: string;
  examTitle: string;
  subject: string;
  examDate: string;
  score: number;
  maxScore: number;
  grade: string;
  rank?: number;
  remarks: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TimetableSlot {
  id: string;
  instituteId?: string;
  batchId: string;
  subject: string;
  dayOfWeek: string;
  timeRange: string;
  room: string;
  teacherId?: string;
  teacherName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OnlineClass {
  id: string;
  instituteId?: string;
  batchId: string;
  batchName?: string;
  title: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes?: number;
  meetingUrl: string;
  platform?: string;
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  recordingUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TestQuestion {
  id: string;
  prompt: string;
  type: 'mcq' | 'short';
  options?: string[];
  marks: number;
}

export interface ExamTest {
  id: string;
  instituteId?: string;
  batchId: string;
  batchName?: string;
  title: string;
  subject: string;
  scheduledDate: string;
  startTime?: string;
  durationMinutes: number;
  totalMarks: number;
  status: 'draft' | 'scheduled' | 'published' | 'completed' | 'closed';
  instructions?: string;
  questions?: TestQuestion[];
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TestAnswerKey {
  id: string;
  testId: string;
  batchId?: string;
  published: boolean;
  answers?: Record<string, string>;
  explanations?: Record<string, string>;
  createdAt?: string;
  updatedAt?: string;
}

export interface TestAttempt {
  id: string;
  instituteId?: string;
  testId: string;
  batchId: string;
  studentId: string;
  studentName?: string;
  answers?: Record<string, string>;
  status: 'in_progress' | 'submitted' | 'evaluated';
  score?: number;
  maxScore?: number;
  percentage?: number;
  rank?: number;
  feedback?: string;
  startedAt?: string;
  submittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PerformanceAssessment {
  id: string;
  instituteId?: string;
  studentId: string;
  studentName?: string;
  batchId: string;
  subject: string;
  term: string;
  conceptMastery: number;
  studyRegularity: number;
  testAccuracy: number;
  classParticipation: number;
  overallGrade?: string;
  remarks: string;
  assessedBy?: string;
  assessedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppNotification {
  id: string;
  instituteId?: string;
  recipientUid?: string;
  recipientRole: 'all' | UserRole;
  batchId?: string;
  category: 'attendance' | 'fee' | 'exam' | 'notice' | 'message';
  title: string;
  message: string;
  senderId: string;
  senderName: string;
  whatsappReady?: boolean;
  channel?: 'in_app' | 'whatsapp' | 'sms' | 'both';
  isTestAccount?: boolean;
  readBy?: string[];
  createdAt: string;
}

export interface CommunicationMessage {
  id: string;
  instituteId?: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId: string;
  recipientName?: string;
  recipientPhone?: string;
  studentId?: string;
  batchId?: string;
  channel: 'in_app' | 'whatsapp' | 'sms' | 'both';
  deliveryStatus?: 'previewed' | 'sent' | 'blocked_unconfigured' | 'confirmed';
  subject?: string;
  body: string;
  isTestAccount?: boolean;
  read?: boolean;
  createdAt: string;
}

export interface ProgressReminder {
  id: string;
  instituteId?: string;
  studentId: string;
  studentName: string;
  studentCode?: string;
  batchId?: string;
  batchName?: string;
  parentId?: string;
  parentName?: string;
  parentPhone?: string;
  studentPhone?: string;
  title: string;
  reminderDate: string;
  recurrence: 'none' | 'monthly' | 'month_end';
  status: 'scheduled' | 'completed';
  lastTriggeredDate?: string;
  lastSharedAt?: string;
  notes?: string;
  createdBy: string;
  createdByName?: string;
  isTestData?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  instituteId?: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'attendance_update'
    | 'fee_update'
    | 'role_change'
    | 'exam_evaluation'
    | 'institute_settings'
    | 'bulk_messaging'
    | 'teacher_attendance'
    | 'progress_reminder'
    | 'backup_restore';
  entityType: string;
  entityId: string;
  summary: string;
  reason?: string;
  previousValue?: string;
  newValue?: string;
  createdAt: string;
}

export type BulkMessagingChannel = 'whatsapp' | 'sms';

export type MessageDeliveryStatus =
  | 'queued'
  | 'processing'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'manual_share_required'
  | 'blocked_unconfigured'
  | 'skipped_duplicate'
  | 'skipped_opted_out';

export type MessageCategory =
  | 'fee_pending'
  | 'fee_overdue'
  | 'fee_late'
  | 'fee_today_due'
  | 'fee_outstanding'
  | 'attendance'
  | 'general';

export interface MessageTemplate {
  id: string;
  instituteId?: string;
  name: string;
  category: MessageCategory;
  channel: BulkMessagingChannel | 'both';
  whatsappTemplateName?: string;
  whatsappLanguage?: string;
  body: string;
  variables?: string[];
  approved?: boolean;
  isSystemDefault?: boolean;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MessagingConsent {
  id: string;
  instituteId?: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  phone?: string;
  whatsappOptIn: boolean;
  smsOptIn?: boolean;
  feeAlerts: boolean;
  optOutReason?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MessageCampaign {
  id: string;
  instituteId?: string;
  title: string;
  category: MessageCategory;
  audience: 'students' | 'parents' | 'both' | 'custom';
  channel: BulkMessagingChannel;
  sourceId?: string;
  batchId?: string;
  batchName?: string;
  segment?: string;
  templateId?: string;
  createdBy: string;
  createdByName: string;
  createdByRole: UserRole;
  providerMode: 'cloud_api' | 'sms_gateway' | 'manual_fallback' | 'blocked_unconfigured';
  totalRecipients: number;
  queuedCount: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  manualShareCount: number;
  blockedCount: number;
  skippedDuplicateCount: number;
  skippedOptOutCount: number;
  isTestData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface MessageLogEntry {
  id: string;
  instituteId?: string;
  campaignId: string;
  dedupKey: string;
  recipientId: string;
  recipientName: string;
  recipientRole: UserRole;
  recipientPhone?: string;
  studentId?: string;
  studentName?: string;
  batchId?: string;
  channel: BulkMessagingChannel;
  category: MessageCategory;
  subject: string;
  body: string;
  attachmentUrl?: string;
  attachmentType?: 'pdf' | 'image' | 'link';
  whatsappTemplateName?: string;
  status: MessageDeliveryStatus;
  attempts: number;
  maxAttempts: number;
  providerMessageId?: string;
  errorReason?: string;
  manualShareUrl?: string;
  isTestData?: boolean;
  sentAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface HomeworkItem {
  id: string;
  instituteId?: string;
  batchId: string;
  batchName?: string;
  subject: string;
  title: string;
  description: string;
  assignedDate: string;
  dueDate: string;
  attachmentUrl?: string;
  assignedBy?: string;
  assignedByName?: string;
  status?: 'active' | 'closed';
  createdAt?: string;
  updatedAt?: string;
}

