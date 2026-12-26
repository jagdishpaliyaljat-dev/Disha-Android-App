// @vitest-environment jsdom
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const FULL_USER_ID = '11111111-2222-3333-4444-555555555555';
const FULL_ADMIN_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

vi.mock('../src/lib/supabase', () => ({
  isSupabaseConfigured: () => false,
  supabase: {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null } })),
    },
    channel: () => ({
      on: function () { return this; },
      subscribe: () => ({}),
    }),
    removeChannel: vi.fn(),
  },
}));

vi.mock('../src/services/admin/studentCrmService', () => ({
  getCachedStudent360Profile: () => null,
  fetchStudent360Profile: vi.fn(async () => ({
    profile: {
      id: FULL_USER_ID,
      display_name: 'Jagdish Admin',
      email: 'jagdishpaliyaljat@gmail.com',
      phone: '9876543210',
      pii_masked: false,
      target_exam: 'RAS',
      daily_goal_questions: 30,
      streak_days: 5,
      status: 'active',
      role: 'super_admin',
      blocked: false,
      account_restricted_until: null,
      restriction_reason: null,
      suspicious_flag: false,
      suspicious_reason: null,
      session_revoked_at: null,
      deletion_requested_at: null,
      deletion_status: 'none',
      is_premium: true,
      premium_plan: 'yearly',
      premium_until: null,
      created_at: '2026-01-01T00:00:00.000Z',
      last_active_at: '2026-12-23T10:00:00.000Z',
      last_login_at: '2026-12-23T10:00:00.000Z',
    },
    sessions: [],
    activity_logs: [],
    practice_attempts: [],
    attempt_summary: { total_attempts: 0, total_correct: 0, total_questions: 0, accuracy_pct: 0 },
    mock_tests: [],
    bookmarks: [],
    subscriptions: [],
    payments: [],
    can_view_payments: true,
    support_tickets: [],
    question_reports: [],
    notifications: [],
    admin_notes: [],
    entitlement_overrides: [],
    admin_actions: [],
  })),
  manageStudentMembership: vi.fn(),
  executeStudentAccountControl: vi.fn(),
  sendDirectStudentNotification: vi.fn(),
  permanentlyDeleteStudent: vi.fn(),
  hasCrmPermission: () => true,
}));

import { StudentProfile360View } from '../src/components/admin/crm/StudentProfile360View';

describe('StudentProfile360View Complete ID & Email Display', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  test('renders full user/admin UUID, full email, mobile, role badge, and signed-in admin ID/email with copy buttons', async () => {
    await act(async () => {
      root.render(
        <StudentProfile360View
          studentId={FULL_USER_ID}
          role="super_admin"
          adminId={FULL_ADMIN_ID}
          adminEmail="operator@dishapyq.online"
          onBack={vi.fn()}
        />
      );
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.querySelector('[data-testid="profile360-user-id"]')?.textContent).toBe(FULL_USER_ID);
    expect(container.querySelector('[data-testid="profile360-user-email"]')?.textContent).toBe('jagdishpaliyaljat@gmail.com');
    expect(container.querySelector('[data-testid="profile360-user-phone"]')?.textContent).toBe('9876543210');
    expect(container.textContent?.toLowerCase()).toContain('super admin');

    const operatorStrip = container.querySelector('[data-testid="profile360-admin-operator"]');
    expect(operatorStrip?.textContent).toContain('operator@dishapyq.online');
    expect(operatorStrip?.textContent).toContain(FULL_ADMIN_ID);

    expect(container.querySelector('button[aria-label="Copy User ID"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Copy User Email"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Copy User Mobile"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Copy Admin Email"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Copy Admin ID"]')).toBeTruthy();
  });
});
