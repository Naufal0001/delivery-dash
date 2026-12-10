import 'package:flutter/material.dart';
import 'package:delivery_dash/app_shell.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/auth_page.dart';
import 'package:delivery_dash/services/auth_service.dart';
import 'package:delivery_dash/theme/app_theme.dart';

void main() => runApp(const DeliveryDashApp());

/// Root DeliveryDash Flutter application.
class DeliveryDashApp extends StatelessWidget {
  const DeliveryDashApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'DeliveryDash',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      home: const _AuthGate(),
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
