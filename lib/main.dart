import 'package:flutter/material.dart';
import 'package:delivery_dash/app_shell.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/auth_page.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_settings.dart';
import 'package:delivery_dash/theme/app_theme.dart';

void main() => runApp(const DeliveryDashApp());

/// Root DeliveryDash Flutter application.
class DeliveryDashApp extends StatefulWidget {
  const DeliveryDashApp({super.key});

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
            home: const _AuthGate(),
          );
        },
      ),
    );
  }
}

class _AuthGate extends StatefulWidget {
  const _AuthGate();

  @override
  State<_AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<_AuthGate> {
  late final Future<AuthUser?> _savedUserFuture;

  @override
  void initState() {
    super.initState();
    _savedUserFuture = AuthService.getSavedAuthUser();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<AuthUser?>(
      future: _savedUserFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            body: Center(
              child: Icon(
                Icons.pedal_bike_rounded,
                color: olive,
                size: 42,
              ),
            ),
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
