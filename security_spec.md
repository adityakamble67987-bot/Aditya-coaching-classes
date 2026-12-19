# Security Specification & Payload-First TDD (Aditya Coaching Classes)

## 1. Data Invariants
1. **Verified Auth Gate**: Every read and write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Owner / Admin Supremacy & Safe Bootstrap**: Only the verified bootstrapped owner (`2018adityakamble@gmail.com`, case-insensitive match with `email_verified == true`) or users whose `users/{uid}.role == 'owner'` may manage institute settings, financial fee records (creating/marking paid), user role assignments, and role invites.
3. **Self-Assigned Role Escalation Prevention**: A self-registering user cannot set `role: 'owner'` or `role: 'teacher'` on `users/{uid}` unless their verified email is `2018adityakamble@gmail.com` or they hold an owner-issued invite in `invites/{emailKey}` matching that exact role. Non-owners cannot mutate `role` or `status` on update.
4. **Teacher Class & Student Scoping**:
   - Teachers can only read and modify `batches` where `teacherId == request.auth.uid`.
   - Teachers can only read, create, and update `enrollments`, `attendance`, `materials`, `timetable`, `onlineClasses`, `tests`, `testAnswerKeys`, `testAttempts`, `examResults`, and `performanceAssessments` for their assigned `assignedBatchIds` (verified against `batches/{batchId}.teacherId == request.auth.uid` on write).
   - Teachers can only read/list student profiles (`users`) where `request.auth.uid in authorizedTeacherIds`. Teachers cannot read fees, invites, or unrelated student/parent/owner records.
5. **Student & Parent Scoped Data**:
   - Students can read/list only their own `enrollments`, `attendance`, `fees`, `examResults`, `testAttempts`, `performanceAssessments`, and enrolled-batch academic items (`enrolledBatchIds` verified against their `enrollments`). They cannot mutate `score`, `rank`, or `status: 'graded' | 'evaluated'`.
   - Parents can read/list academic, attendance, communication, and fee records only for students listed in `users/{uid}.linkedStudentIds` and their enrolled batches.
6. **Strict Schema & Size Enforcement**: Every document ID matches `^[a-zA-Z0-9_-]{1,128}$`, every string is bounded in `.size()`, every array is bounded in `.size()`, and shadow keys are blocked via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation (Create)**: Unprivileged user creates `users/{uid}` with `role: 'owner'` -> DENIED.
2. **Self-Role Escalation (Update)**: Student updates `users/{uid}` adding `role: 'teacher'` -> DENIED.
3. **Unverified Email Spoofing**: User with `email: '2018adityakamble@gmail.com'` and `email_verified: false` reads `fees` -> DENIED.
4. **PII Scraping**: Student runs `list` on `/users` -> DENIED.
5. **Teacher Cross-Class Tampering**: Teacher A creates `materials` or marks `attendance` for a `batchId` assigned to Teacher B -> DENIED.
6. **Teacher Financial Access**: Teacher reads or updates `/fees/{feeId}` -> DENIED.
7. **Cross-Student Fee Read**: Student A reads Student B's `fees/{feeId}` -> DENIED.
8. **Student Forging Fee Payment**: Student updates `fees/{feeId}` setting `status: 'paid'` -> DENIED.
9. **Student Forging Test Score**: Student updates `testAttempts/{attemptId}` setting `score: 100, status: 'evaluated'` -> DENIED.
10. **Parent Accessing Unlinked Child**: Parent reads `attendance/{recId}` for `studentId` not in `linkedStudentIds` -> DENIED.
11. **Shadow Field Injection**: Teacher creates `materials/{matId}` or `messageLogs/{logId}` with extra ghost field `isAdminApproved: true` -> DENIED.
12. **ID Poisoning**: Authenticated user attempts write to `batches/{2KB_string}` or `messageCampaigns/{2KB_string}` -> DENIED.
13. **Cross-User Consent Tampering**: Student A updates `messagingConsents/{studentB}` -> DENIED.
14. **Unauthorized Bulk Fee Campaign**: Teacher or Student creates/lists `messageCampaigns` or `messageLogs` for fee reminders or unrelated batches -> DENIED.
15. **Message Log Forgery**: Unprivileged student creates `messageLogs/{logId}` claiming `status: 'delivered'` -> DENIED.

