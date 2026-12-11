import 'dart:async';

import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/activity_history_page.dart';
import 'package:delivery_dash/pages/auth_page.dart';
import 'package:delivery_dash/pages/calorie_calculator_page.dart';
import 'package:delivery_dash/pages/dashboard_page.dart';
import 'package:delivery_dash/pages/profile_page.dart';
import 'package:delivery_dash/pages/sensor_monitor_page.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_settings.dart';
import 'package:delivery_dash/theme/app_theme.dart';

/// Main authenticated navigation shell hosting the bottom navigation tabs.
class AppShell extends StatefulWidget {
  const AppShell({super.key, required this.user});

  final AuthUser user;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _selectedIndex = 0;
  bool _sessionActive = false;
  bool _togglingSession = false;
  int? _activeSessionId;
  DateTime? _sessionStarted;
  Duration _elapsed = Duration.zero;
  String? _sessionStatusMessage;
  int _completedSessionsCount = 0;
  Timer? _ticker;

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  void _startLocalTicker() {
    _sessionActive = true;
    _sessionStarted = DateTime.now();
    _elapsed = Duration.zero;
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || _sessionStarted == null) return;
      setState(() => _elapsed = DateTime.now().difference(_sessionStarted!));
    });
  }

  void _stopLocalTicker() {
    _sessionActive = false;
    _activeSessionId = null;
    _sessionStarted = null;
    _elapsed = Duration.zero;
    _completedSessionsCount += 1;
    _ticker?.cancel();
    _ticker = null;
  }

  Future<void> _toggleWorkout() async {
    if (_togglingSession) return;
    final s = AppStrings.of(context);

    if (widget.user.isPreview) {
      setState(() {
        if (_sessionActive) {
          _stopLocalTicker();
          _sessionStatusMessage = s.tr(
            'Sesi pratinjau dihentikan. Tekan Mulai workout untuk sesi baru.',
            'Preview session ended. Tap Start workout for a new session.',
          );
        } else {
          _startLocalTicker();
          _sessionStatusMessage = s.tr(
            'Sesi dimulai dalam mode lokal.',
            'Session started in local mode.',
          );
        }
      });
      return;
    }

    setState(() {
      _togglingSession = true;
      _sessionStatusMessage = null;
    });

    try {
      if (_sessionActive) {
        try {
          await ApiService.stopSession(sessionId: _activeSessionId);
          if (!mounted) return;
          setState(() {
            _stopLocalTicker();
            _sessionStatusMessage = s.tr(
              'Sesi workout berhasil diakhiri dan disimpan.',
              'Workout session ended and saved.',
            );
          });
        } on ApiException catch (e) {
          if (!mounted) return;
          // Ensure local active state resets so the button remains usable.
          setState(() {
            _stopLocalTicker();
            _sessionStatusMessage = '${e.message} (${s.tr('Sesi lokal direset', 'Local session reset')})';
          });
        }
      } else {
        final started = await ApiService.startSession();
        if (!mounted) return;
        setState(() {
          _activeSessionId = started?.id;
          _startLocalTicker();
          _sessionStatusMessage = s.tr(
            'Sesi workout dimulai dan terhubung ke server.',
            'Workout session started and connected to server.',
          );
        });
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _sessionStatusMessage = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        if (_sessionActive) {
          _stopLocalTicker();
        }
        _sessionStatusMessage = s.tr(
          'Gagal memperbarui status sesi di server.',
          'Failed to update session status on server.',
        );
      });
    } finally {
      if (mounted) {
        setState(() => _togglingSession = false);
      }
    }
  }

  Future<void> _logout() async {
    _ticker?.cancel();
    await AuthService.logout();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const AuthPage()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    final isPreview = widget.user.isPreview;
    final palette = AppPalette.of(context);
    final settings = AppSettingsScope.maybeOf(context);
    final strings = AppStrings.of(context);
    final isEn = settings?.isEnglish ?? false;
    final isDark = settings?.isDark ?? palette.isDark;

    final pages = [
      DashboardPage(
        user: widget.user,
        sessionActive: _sessionActive,
        elapsed: _elapsed,
        isBusy: _togglingSession,
        sessionStatusMessage: _sessionStatusMessage,
        completedSessionsCount: _completedSessionsCount,
        onToggleWorkout: _toggleWorkout,
      ),
      ActivityHistoryPage(isPreview: isPreview),
      SensorMonitorPage(isPreview: isPreview),
      CalorieCalculatorPage(
        embedded: true,
        initialWeightKg: widget.user.weightKg,
      ),
      ProfilePage(
        user: widget.user,
        onLogout: _logout,
      ),
    ];

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'DeliveryDash',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: palette.ink,
              ),
            ),
            Text(
              strings.appSubtitle,
              style: TextStyle(fontSize: 10, color: palette.muted),
            ),
          ],
        ),
        actions: [
          Tooltip(
            message: strings.toggleLanguageTooltip,
            child: InkWell(
              key: const Key('language_toggle_button'),
              onTap: settings?.toggleLanguage,
              borderRadius: BorderRadius.circular(8),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                decoration: BoxDecoration(
                  color: palette.bannerBg,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: palette.line),
                ),
                child: Text(
                  isEn ? 'EN' : 'ID',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: palette.bannerFg,
                  ),
                ),
              ),
            ),
          ),
          IconButton(
            key: const Key('theme_toggle_button'),
            tooltip: strings.toggleThemeTooltip,
            visualDensity: VisualDensity.compact,
            onPressed: settings?.toggleTheme,
            icon: Icon(
              isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
              size: 20,
              color: palette.ink,
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Row(
              children: [
                Icon(
                  Icons.circle,
                  color: isPreview ? amber : const Color(0xFF16A34A),
                  size: 8,
                ),
                const SizedBox(width: 4),
                Text(
                  isPreview ? strings.preview : strings.connected,
                  style: TextStyle(fontSize: 11, color: palette.muted),
                ),
              ],
            ),
          ),
        ],
      ),
      body: IndexedStack(index: _selectedIndex, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: (index) =>
            setState(() => _selectedIndex = index),
        backgroundColor: palette.surface,
        indicatorColor: lime,
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.grid_view_outlined),
            selectedIcon: const Icon(Icons.grid_view_rounded, color: olive),
            label: strings.navHome,
          ),
          NavigationDestination(
            icon: const Icon(Icons.history),
            selectedIcon: const Icon(Icons.history, color: olive),
            label: strings.navActivity,
          ),
          NavigationDestination(
            icon: const Icon(Icons.monitor_heart_outlined),
            selectedIcon: const Icon(Icons.monitor_heart, color: olive),
            label: strings.navSensors,
          ),
          NavigationDestination(
            icon: const Icon(Icons.calculate_outlined),
            selectedIcon: const Icon(Icons.calculate, color: olive),
            label: strings.navCalculator,
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline),
            selectedIcon: const Icon(Icons.person, color: olive),
            label: strings.navProfile,
          ),
        ],
      ),
    );
  }
}
