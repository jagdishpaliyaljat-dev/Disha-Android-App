// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { handleHardwareBackAction } from '../src/utils/hardwareBackButton';
import { createGuestUserProfile, isGuestSession } from '../src/utils/guestManager';
import fs from 'node:fs';
import path from 'node:path';

describe('Task 1: Native Android Stability', () => {
  describe('Hardware Back Button Handler', () => {
    it('closes active modal first if a modal is open', () => {
      const onCloseModal = vi.fn();
      const onCloseDrawer = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      const handled = handleHardwareBackAction({
        activeModal: 'session',
        isDrawerOpen: false,
        activeTab: 'topics',
        onCloseModal,
        onCloseDrawer,
        onNavigateHome,
        onExitApp,
      });

      expect(handled).toBe(true);
      expect(onCloseModal).toHaveBeenCalledWith('session');
      expect(onCloseDrawer).not.toHaveBeenCalled();
      expect(onNavigateHome).not.toHaveBeenCalled();
      expect(onExitApp).not.toHaveBeenCalled();
    });

    it('closes drawer if drawer is open and no modal is open', () => {
      const onCloseModal = vi.fn();
      const onCloseDrawer = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      const handled = handleHardwareBackAction({
        activeModal: null,
        isDrawerOpen: true,
        activeTab: 'topics',
        onCloseModal,
        onCloseDrawer,
        onNavigateHome,
        onExitApp,
      });

      expect(handled).toBe(true);
      expect(onCloseDrawer).toHaveBeenCalledTimes(1);
      expect(onCloseModal).not.toHaveBeenCalled();
      expect(onNavigateHome).not.toHaveBeenCalled();
    });

    it('navigates to home if on another tab and no modal/drawer is open', () => {
      const onCloseModal = vi.fn();
      const onCloseDrawer = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      const handled = handleHardwareBackAction({
        activeModal: null,
        isDrawerOpen: false,
        activeTab: 'topics',
        onCloseModal,
        onCloseDrawer,
        onNavigateHome,
        onExitApp,
      });

      expect(handled).toBe(true);
      expect(onNavigateHome).toHaveBeenCalledTimes(1);
      expect(onExitApp).not.toHaveBeenCalled();
    });

    it('triggers exit logic when already on home tab with no open overlays', () => {
      const onCloseModal = vi.fn();
      const onCloseDrawer = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      const handled = handleHardwareBackAction({
        activeModal: null,
        isDrawerOpen: false,
        activeTab: 'home',
        onCloseModal,
        onCloseDrawer,
        onNavigateHome,
        onExitApp,
      });

      expect(handled).toBe(true);
      expect(onExitApp).toHaveBeenCalledTimes(1);
    });

    it('navigates back within hierarchical subview before touching tab or app exit', () => {
      const onCloseModal = vi.fn();
      const onCloseDrawer = vi.fn();
      const onBackSubView = vi.fn(() => true);
      const onNavigateBackTab = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      const handled = handleHardwareBackAction({
        activeModal: null,
        isDrawerOpen: false,
        activeTab: 'topics',
        hasSubView: true,
        canGoBackTab: true,
        onCloseModal,
        onCloseDrawer,
        onBackSubView,
        onNavigateBackTab,
        onNavigateHome,
        onExitApp,
      });

      expect(handled).toBe(true);
      expect(onBackSubView).toHaveBeenCalledTimes(1);
      expect(onNavigateBackTab).not.toHaveBeenCalled();
      expect(onNavigateHome).not.toHaveBeenCalled();
      expect(onExitApp).not.toHaveBeenCalled();
    });

    it('navigates back in tab history when no subview is open', () => {
      const onCloseModal = vi.fn();
      const onCloseDrawer = vi.fn();
      const onBackSubView = vi.fn();
      const onNavigateBackTab = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      const handled = handleHardwareBackAction({
        activeModal: null,
        isDrawerOpen: false,
        activeTab: 'profile',
        hasSubView: false,
        canGoBackTab: true,
        onCloseModal,
        onCloseDrawer,
        onBackSubView,
        onNavigateBackTab,
        onNavigateHome,
        onExitApp,
      });

      expect(handled).toBe(true);
      expect(onNavigateBackTab).toHaveBeenCalledTimes(1);
      expect(onNavigateHome).not.toHaveBeenCalled();
      expect(onExitApp).not.toHaveBeenCalled();
    });
  });

  describe('Guest Onboarding profile generator', () => {
    it('creates a valid guest user profile that is identified by isGuestSession', () => {
      const guest = createGuestUserProfile();
      expect(guest.id).toBe('guest');
      expect(guest.name).toContain('अतिथि');
      expect(isGuestSession(guest)).toBe(true);
    });

    it('renders English-only "Continue as Guest" button in LoginPage source code', () => {
      const loginPath = path.resolve(import.meta.dirname, '../src/components/LoginPage.tsx');
      const content = fs.readFileSync(loginPath, 'utf8');
      expect(content).toContain('Continue as Guest');
      expect(content).not.toContain('बिना लॉगिन जारी रखें');
    });

    it('wires PASSWORD_RECOVERY handling in App.tsx and complete auth stubs in supabase.ts', () => {
      const appPath = path.resolve(import.meta.dirname, '../src/hooks/app/useAuthAndRoleSync.ts');
      const appContent = fs.readFileSync(appPath, 'utf8');
      expect(appContent).toContain('PASSWORD_RECOVERY');
      expect(appContent).toContain('update-password');

      const supabasePath = path.resolve(import.meta.dirname, '../src/lib/supabase.ts');
      const supabaseContent = fs.readFileSync(supabasePath, 'utf8');
      expect(supabaseContent).toContain('updateUser:');
      expect(supabaseContent).toContain('user: null, session: null');
    });
  });

  describe('Deep Linking and Manifest Configuration', () => {
    it('includes dishapyq.online in AndroidManifest.xml intent-filter', () => {
      const manifestPath = path.resolve(import.meta.dirname, '../android/app/src/main/AndroidManifest.xml');
      const manifest = fs.readFileSync(manifestPath, 'utf8');
      expect(manifest).toContain('android:host="dishapyq.online"');
      expect(manifest).toContain('android:host="www.dishapyq.online"');
    });

    it('includes dishapyq.online in capacitor.config.ts allowNavigation', () => {
      const configPath = path.resolve(import.meta.dirname, '../capacitor.config.ts');
      const config = fs.readFileSync(configPath, 'utf8');
      expect(config).toContain('dishapyq.online');
      expect(config).toContain('www.dishapyq.online');
    });

    it('keeps Google OAuth bottom picker removed and preserves native PasswordVault flow', () => {
      const mobileAuthPath = path.resolve(import.meta.dirname, '../src/utils/mobileAuthService.ts');
      const content = fs.readFileSync(mobileAuthPath, 'utf8');
      expect(content).toContain('PasswordVault');
      expect(content).not.toContain("style: 'bottom'");
    });
  });
});
