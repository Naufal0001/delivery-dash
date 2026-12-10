import 'package:flutter/material.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/pages/admin_dashboard_page.dart';
import 'package:delivery_dash/pages/calorie_calculator_page.dart';
import 'package:delivery_dash/pages/control_page.dart';
import 'package:delivery_dash/pages/control_room_page.dart';
import 'package:delivery_dash/pages/placeholder_page.dart';
import 'package:delivery_dash/pages/report_page.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';
import 'package:delivery_dash/widgets/server_config_sheet.dart';

/// User profile page with account summary, secondary page navigation, and logout.
class ProfilePage extends StatelessWidget {
  const ProfilePage({
    super.key,
    required this.user,
    required this.onLogout,
  });

  final AuthUser user;
  final VoidCallback onLogout;

  void _pushPage(BuildContext context, Widget page) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final roleLabel = user.isPreview
        ? 'Mode Pratinjau (Offline)'
        : (user.role.isEmpty ? 'User account' : user.role.toUpperCase());

    return PageBody(
      children: [
        const PageHeading(
          title: 'My Profile',
          subtitle: 'Kelola informasi akun Anda.',
        ),
        Panel(
          child: Column(
            children: [
              const CircleAvatar(
                radius: 34,
                backgroundColor: lime,
                child: Icon(Icons.person, size: 34, color: olive),
              ),
              const SizedBox(height: 10),
              Text(
                user.displayName,
                style: const TextStyle(fontWeight: FontWeight.w800, color: ink),
              ),
              if (user.name.isNotEmpty && user.email.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  user.email,
                  style: const TextStyle(fontSize: 12, color: muted),
                ),
              ],
              const SizedBox(height: 2),
              Text(
                roleLabel,
                style: const TextStyle(fontSize: 12, color: muted),
              ),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Menu DeliveryDash',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink,
                ),
              ),
              MenuRow(
                icon: Icons.calculate_outlined,
                title: 'Calorie Calculator',
                onTap: () => _pushPage(
                  context,
                  CalorieCalculatorPage(initialWeightKg: user.weightKg),
                ),
              ),
              const Divider(height: 1, color: line),
              MenuRow(
                icon: Icons.tune,
                title: 'Device Control',
                onTap: () => _pushPage(
                  context,
                  ControlPage(showAppBar: true, isPreview: user.isPreview),
                ),
              ),
              const Divider(height: 1, color: line),
              MenuRow(
                icon: Icons.settings_remote_outlined,
                title: 'IoT Control Room',
                onTap: () => _pushPage(
                  context,
                  ControlRoomPage(isPreview: user.isPreview),
                ),
              ),
              const Divider(height: 1, color: line),
              MenuRow(
                icon: Icons.assessment_outlined,
                title: 'Reports',
                onTap: () => _pushPage(
                  context,
                  ReportPage(isPreview: user.isPreview),
                ),
              ),
              const Divider(height: 1, color: line),
              MenuRow(
                icon: Icons.admin_panel_settings_outlined,
                title: 'Admin Dashboard',
                onTap: () => _pushPage(
                  context,
                  AdminDashboardPage(isPreview: user.isPreview),
                ),
              ),
              const Divider(height: 1, color: line),
              MenuRow(
                icon: Icons.dns_outlined,
                title: 'Pengaturan Server API',
                onTap: () => showServerConfigSheet(context),
              ),
              const Divider(height: 1, color: line),
              MenuRow(
                icon: Icons.settings_outlined,
                title: 'Pengaturan akun',
                onTap: () => _pushPage(
                  context,
                  const PlaceholderPage(
                    title: 'Pengaturan akun',
                    subtitle: 'Pengaturan akun DeliveryDash.',
                    details: [
                      'Informasi profil',
                      'Ubah password',
                      'Preferensi akun',
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: onLogout,
            icon: const Icon(Icons.logout),
            label: const Text('Keluar'),
            style: OutlinedButton.styleFrom(
              foregroundColor: olive,
              side: const BorderSide(color: line),
              padding: const EdgeInsets.all(14),
            ),
          ),
        ),
      ],
    );
  }
}
