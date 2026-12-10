import 'dart:async';

import 'package:flutter/material.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/activity_history_page.dart';
import 'package:delivery_dash/pages/auth_page.dart';
import 'package:delivery_dash/pages/control_page.dart';
import 'package:delivery_dash/pages/dashboard_page.dart';
import 'package:delivery_dash/pages/profile_page.dart';
import 'package:delivery_dash/pages/sensor_monitor_page.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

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
    _ticker?.cancel();
    _ticker = null;
  }

  Future<void> _toggleWorkout() async {
    if (_togglingSession) return;

    if (widget.user.isPreview) {
      setState(() {
        if (_sessionActive) {
          _stopLocalTicker();
        } else {
          _startLocalTicker();
        }
      });
      showAppNotice(
        context,
        _sessionActive
            ? 'Sesi dimulai dalam mode lokal. Belum dikirim ke backend.'
            : 'Sesi pratinjau dihentikan. Riwayat belum disimpan ke server.',
      );
      return;
    }

    setState(() => _togglingSession = true);
    try {
      if (_sessionActive) {
        await ApiService.stopSession(sessionId: _activeSessionId);
        if (!mounted) return;
        setState(_stopLocalTicker);
        showAppNotice(context, 'Sesi workout berhasil diakhiri dan disimpan.');
      } else {
        final started = await ApiService.startSession();
        if (!mounted) return;
        setState(() {
          _activeSessionId = started?.id;
          _startLocalTicker();
        });
        showAppNotice(context, 'Sesi workout dimulai dan terhubung ke server.');
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      showAppNotice(context, e.message);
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
    final pages = [
      DashboardPage(
        user: widget.user,
        sessionActive: _sessionActive,
        elapsed: _elapsed,
        isBusy: _togglingSession,
        onToggleWorkout: _toggleWorkout,
      ),
      ActivityHistoryPage(isPreview: isPreview),
      SensorMonitorPage(isPreview: isPreview),
      ControlPage(isPreview: isPreview),
      ProfilePage(
        user: widget.user,
        onLogout: _logout,
      ),
    ];

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 18,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'DeliveryDash',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: ink,
              ),
            ),
            Text(
              'Bicycle activity monitor',
              style: TextStyle(fontSize: 10, color: muted),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 18),
            child: Row(
              children: [
                Icon(
                  Icons.circle,
                  color: isPreview ? amber : const Color(0xFF16A34A),
                  size: 9,
                ),
                const SizedBox(width: 6),
                Text(
                  isPreview ? 'Preview' : 'Connected',
                  style: const TextStyle(fontSize: 11, color: muted),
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
        backgroundColor: Colors.white,
        indicatorColor: lime,
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.grid_view_outlined),
            selectedIcon: Icon(Icons.grid_view_rounded),
            label: 'Home',
          ),
          NavigationDestination(icon: Icon(Icons.history), label: 'Activity'),
          NavigationDestination(
            icon: Icon(Icons.monitor_heart_outlined),
            selectedIcon: Icon(Icons.monitor_heart),
            label: 'Sensors',
          ),
          NavigationDestination(icon: Icon(Icons.tune), label: 'Control'),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person),
            label: 'Profile',
          ),
        ],
      ),
    );
  }
}
