import { TEST_PHONES } from './testAccounts';
import {
  buildAbsenceWhatsAppText,
  buildFeeReminderWhatsAppText,
  buildSmsLink,
  buildWhatsAppLink,
} from './whatsapp';

export const TEST_COMMUNICATION_NUMBERS = {
  studentPhone: TEST_PHONES.studentRohan,
  parentPhone: TEST_PHONES.parentRohan,
  teacherPhone: TEST_PHONES.teacherPriya,
};

export interface CommunicationPreviewWorkflow {
  id: string;
  label: string;
  channel: 'whatsapp' | 'sms';
  senderLabel: string;
  recipientLabel: string;
  recipientPhone: string;
  messageBody: string;
  whatsappUrl: string | null;
  smsUrl: string | null;
}

export function buildCommunicationWorkflowPreviews(params: {
  instituteName: string;
  teacherName: string;
  studentName: string;
  parentName: string;
  ownerName: string;
  batchName: string;
  subject: string;
  dueDate: string;
  sessionDate: string;
  studentPhone?: string;
  parentPhone?: string;
  teacherPhone?: string;
}): CommunicationPreviewWorkflow[] {
  const sPhone = params.studentPhone || TEST_COMMUNICATION_NUMBERS.studentPhone;
  const pPhone = params.parentPhone || TEST_COMMUNICATION_NUMBERS.parentPhone;
  const tPhone = params.teacherPhone || TEST_COMMUNICATION_NUMBERS.teacherPhone;

  const absMsg = buildAbsenceWhatsAppText({
    instituteName: params.instituteName,
    studentName: params.studentName,
    batchName: params.batchName,
    sessionDate: params.sessionDate,
    status: 'absent',
  });
  const overdueMsg = buildFeeReminderWhatsAppText({
    instituteName: params.instituteName,
    studentName: params.studentName,
    amount: 16000,
    dueDate: params.dueDate,
    currencyCode: 'INR',
    isOverdue: true,
  });
  const lateFeeMsg = buildFeeReminderWhatsAppText({
    instituteName: params.instituteName,
    studentName: params.studentName,
    amount: 15000,
    lateFee: 250,
    dueDate: params.dueDate,
    currencyCode: 'INR',
    isOverdue: true,
    isLateFee: true,
  });
  const ownerToParentMsg = `Dear Parent,\nDirector ${params.ownerName} (${params.instituteName}) checking in regarding ${params.studentName}'s ${params.subject} progress.\nRegards,\n${params.instituteName}.`;
  const teacherToStudentMsg = `Hello ${params.studentName}, Prof. ${params.teacherName} (${params.instituteName}) shared updated ${params.subject} notes for ${params.batchName}.`;

  return [
    {
      id: 'INDIVIDUAL_ABSENCE_WA',
      label: 'Individual Absence Alert (Parent)',
      channel: 'whatsapp',
      senderLabel: params.teacherName,
      recipientLabel: params.parentName,
      recipientPhone: pPhone,
      messageBody: absMsg,
      whatsappUrl: buildWhatsAppLink(pPhone, absMsg),
      smsUrl: buildSmsLink(pPhone, absMsg),
    },
    {
      id: 'INDIVIDUAL_OVERDUE_FEE_WA',
      label: 'Overdue Fee Reminder (Parent)',
      channel: 'whatsapp',
      senderLabel: params.ownerName,
      recipientLabel: params.parentName,
      recipientPhone: pPhone,
      messageBody: overdueMsg,
      whatsappUrl: buildWhatsAppLink(pPhone, overdueMsg),
      smsUrl: buildSmsLink(pPhone, overdueMsg),
    },
    {
      id: 'INDIVIDUAL_LATE_FEE_WA',
      label: 'Late Fee Update (Parent)',
      channel: 'whatsapp',
      senderLabel: params.ownerName,
      recipientLabel: params.parentName,
      recipientPhone: pPhone,
      messageBody: lateFeeMsg,
      whatsappUrl: buildWhatsAppLink(pPhone, lateFeeMsg),
      smsUrl: buildSmsLink(pPhone, lateFeeMsg),
    },
    {
      id: 'F_OWNER_PARENT',
      label: 'Owner → Parent Check-In',
      channel: 'whatsapp',
      senderLabel: params.ownerName,
      recipientLabel: params.parentName,
      recipientPhone: pPhone,
      messageBody: ownerToParentMsg,
      whatsappUrl: buildWhatsAppLink(pPhone, ownerToParentMsg),
      smsUrl: buildSmsLink(pPhone, ownerToParentMsg),
    },
    {
      id: 'F_TEACHER_STUDENT',
      label: 'Teacher → Student Academic Note',
      channel: 'whatsapp',
      senderLabel: params.teacherName,
      recipientLabel: params.studentName,
      recipientPhone: tPhone ? sPhone : sPhone,
      messageBody: teacherToStudentMsg,
      whatsappUrl: buildWhatsAppLink(sPhone, teacherToStudentMsg),
      smsUrl: buildSmsLink(sPhone, teacherToStudentMsg),
    },
  ];
}
