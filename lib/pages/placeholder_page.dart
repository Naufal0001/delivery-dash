import 'package:flutter/material.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Reusable placeholder screen for routes and settings panels under development.
class PlaceholderPage extends StatelessWidget {
  const PlaceholderPage({
    super.key,
    required this.title,
    this.subtitle = 'Halaman ini masih dalam tahap pengembangan.',
    this.details = const [
      'Informasi profil',
      'Ubah password',
      'Preferensi akun',
    ],
  });

  final String title;
  final String subtitle;
  final List<String> details;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Scaffold(
      appBar: AppBar(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: PageBody(
        children: [
          PageHeading(title: title, subtitle: subtitle),
          const InfoBanner(
            text:
                'Halaman ini adalah kerangka tampilan Flutter. Detail dan aksi akan diintegrasikan dari service web setelah seluruh source project tersedia.',
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
                const SizedBox(height: 10),
                ...details.map(
                  (item) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.check_circle_outline,
                          size: 18,
                          color: palette.accent,
                        ),
                        const SizedBox(width: 9),
                        Expanded(
                          child: Text(
                            item,
                            style: TextStyle(color: palette.ink, fontSize: 13),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
