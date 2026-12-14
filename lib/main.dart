import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:delivery_dash/app_shell.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/auth_page.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_settings.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/brand_logo.dart';

void main() => runApp(const DeliveryDashApp());

/// Root DeliveryDash Flutter application.
class DeliveryDashApp extends StatefulWidget {
  const DeliveryDashApp({super.key, this.showSplash = true});

  /// Tampilkan animasi pop-up logo di awal. Otomatis nonaktif saat flutter test.
  final bool showSplash;

  @override
  State<DeliveryDashApp> createState() => _DeliveryDashAppState();
}

class _DeliveryDashAppState extends State<DeliveryDashApp> {
  final AppSettingsController _settings = AppSettingsController();

  @override
  void dispose() {
    _settings.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppSettingsScope(
      controller: _settings,
      child: ListenableBuilder(
        listenable: _settings,
        builder: (context, _) {
          return MaterialApp(
            title: 'DeliveryDash',
            debugShowCheckedModeBanner: false,
            theme: buildAppTheme(),
            darkTheme: buildDarkAppTheme(),
            themeMode: _settings.themeMode,
            home: _AuthGate(showSplash: widget.showSplash),
          );
        },
      ),
    );
  }
}

class _AuthGate extends StatefulWidget {
  const _AuthGate({required this.showSplash});

  final bool showSplash;

  @override
  State<_AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<_AuthGate> {
  late final Future<AuthUser?> _savedUserFuture;
  late bool _splashDone;

  @override
  void initState() {
    super.initState();
    _savedUserFuture = AuthService.getSavedAuthUser();
    final inTest = !kIsWeb && Platform.environment.containsKey('FLUTTER_TEST');
    _splashDone = !widget.showSplash || inTest;
  }

  @override
  Widget build(BuildContext context) {
    if (!_splashDone) {
      return BrandSplash(onFinished: () => setState(() => _splashDone = true));
    }
    return FutureBuilder<AuthUser?>(
      future: _savedUserFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            body: Center(child: BrandLogo(size: 84)),
          );
        }

        final user = snapshot.data;
        if (user != null) {
          return AppShell(user: user);
        }
        return const AuthPage();
      },
    );
  }
}
