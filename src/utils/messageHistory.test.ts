import test from 'node:test';
import assert from 'node:assert/strict';
import type { CommunicationMessage, MessageLogEntry } from '../types/meridian';
import { buildUnifiedMessageHistory } from './messageHistory';

test('buildUnifiedMessageHistory merges SMS and WhatsApp logs with complete sender, receiver, phone, date, time, and status', () => {
  const comms: CommunicationMessage[] = [
    {
      id: 'comm_1',
      senderId: 'teacher_1',
      senderName: 'Priya Patil',
      senderRole: 'teacher',
      recipientId: 'par_1',
      recipientName: 'Rajesh Deshmukh',
      recipientPhone: '9579098734',
      studentId: 'stu_1',
      channel: 'whatsapp',
      deliveryStatus: 'confirmed',
      subject: 'Absence Alert',
      body: 'Dear Parent, your child Aarav Deshmukh was absent today. Please contact Aditya Coaching Classes if you have any concerns.',
      isTestAccount: true,
      createdAt: '2026-12-17T09:15:00.000Z',
    },
  ];

  const logs: MessageLogEntry[] = [
    {
      id: 'log_1',
      campaignId: 'camp_1',
      dedupKey: 'k1',
      recipientId: 'par_2',
      recipientName: 'Manoj Agarwal',
      recipientRole: 'parent',
      recipientPhone: '9579098734',
      studentId: 'stu_5',
      studentName: 'Reyansh Agarwal',
      channel: 'sms',
      category: 'fee_pending',
      subject: 'Pending Fee Reminder',
      body: 'Tuition installment reminder for Reyansh Agarwal.',
      status: 'delivered',
      attempts: 1,
      maxAttempts: 2,
      sentAt: '2026-12-17T10:30:00.000Z',
      createdAt: '2026-12-17T10:30:00.000Z',
    },
  ];

  const unified = buildUnifiedMessageHistory({
    communications: comms,
    messageLogs: logs,
    senderFallbackName: 'Aditya Kamble',
    senderFallbackRole: 'owner',
  });

  assert.equal(unified.length, 2);
  assert.equal(unified[0].channelLabel, 'SMS');
  assert.equal(unified[0].recipientName, 'Manoj Agarwal');
  assert.equal(unified[0].deliveryStatus, 'Delivered');
  assert.equal(unified[0].dateDisplay, '2026-12-17');
  assert.ok(unified[0].timeDisplay.length > 0);

  assert.equal(unified[1].channelLabel, 'WhatsApp');
  assert.equal(unified[1].senderName, 'Priya Patil');
  assert.equal(unified[1].recipientPhoneDisplay, '+91 9579098734');
  assert.equal(unified[1].deliveryStatus, 'Delivered');
});
