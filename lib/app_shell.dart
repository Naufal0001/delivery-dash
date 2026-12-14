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
import 'package:delivery_dash/services/profile_photo_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/wheel_nav_bar.dart';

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
  void initState() {
    super.initState();
    ProfilePhotoService.instance.load(widget.user);
  }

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

  void _openProfile() {
    final strings = AppStrings.of(context);
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => Scaffold(
          appBar: AppBar(
            title: Text(
              strings.navProfile,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
          body: ProfilePage(user: widget.user, onLogout: _logout),
        ),
      ),
    );
  }

  Future<void> _logout() async {
    _ticker?.cancel();
    ProfilePhotoService.instance.clear();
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
    final strings = AppStrings.of(context);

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
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: IconButton(
              key: const Key('profile_button'),
              tooltip: strings.profileTooltip,
              visualDensity: VisualDensity.compact,
              onPressed: _openProfile,
              icon: ListenableBuilder(
                listenable: ProfilePhotoService.instance,
                builder: (context, _) {
                  final bytes = ProfilePhotoService.instance.bytes;
                  if (bytes == null) {
                    return Icon(
                      Icons.account_circle_outlined,
                      size: 26,
                      color: palette.ink,
                    );
                  }
                  return CircleAvatar(
                    radius: 14,
                    backgroundImage: MemoryImage(bytes),
                  );
                },
              ),
            ),
          ),
        ],
      ),
      body: IndexedStack(index: _selectedIndex, children: pages),
      bottomNavigationBar: WheelNavBar(
        selectedIndex: _selectedIndex,
        onSelected: (index) => setState(() => _selectedIndex = index),
        items: [
          WheelNavItem(
            icon: Icons.grid_view_outlined,
            selectedIcon: Icons.grid_view_rounded,
            label: strings.navHome,
          ),
          WheelNavItem(
            icon: Icons.history,
            selectedIcon: Icons.history,
            label: strings.navActivity,
          ),
          WheelNavItem(
            icon: Icons.monitor_heart_outlined,
            selectedIcon: Icons.monitor_heart,
            label: strings.navSensors,
          ),
          WheelNavItem(
            icon: Icons.calculate_outlined,
            selectedIcon: Icons.calculate,
            label: strings.navCalculator,
          ),
        ],
      ),
    );
  }
}
