import 'package:flutter/material.dart';
import 'package:delivery_dash/l10n/app_strings.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Interactive calorie estimation calculator using profile weight and duration.
class CalorieCalculatorPage extends StatefulWidget {
  const CalorieCalculatorPage({
    super.key,
    this.initialWeightKg,
    this.embedded = false,
  });

  final double? initialWeightKg;
  final bool embedded;

  @override
  State<CalorieCalculatorPage> createState() => _CalorieCalculatorPageState();
}

class _CalorieCalculatorPageState extends State<CalorieCalculatorPage> {
  late final TextEditingController _weightController;
  final _durationController = TextEditingController(text: '30');
  String _intensity = 'moderate';
  double? _estimatedCalories;

  static const Map<String, double> _metByIntensity = {
    'light': 4.0,
    'moderate': 6.8,
    'vigorous': 10.0,
  };

  @override
  void initState() {
    super.initState();
    final weight = widget.initialWeightKg;
    _weightController = TextEditingController(
      text: weight != null && weight > 0 ? weight.toStringAsFixed(0) : '65',
    );
    _calculate(showNotice: false);
  }

  @override
  void dispose() {
    _weightController.dispose();
    _durationController.dispose();
    super.dispose();
  }

  void _calculate({bool showNotice = true}) {
    final weight = double.tryParse(_weightController.text.trim());
    final minutes = double.tryParse(_durationController.text.trim());
    if (weight == null || weight <= 0 || minutes == null || minutes <= 0) {
      setState(() => _estimatedCalories = null);
      if (showNotice) {
        final s = AppStrings.of(context);
        showAppNotice(
          context,
          s.tr(
            'Masukkan berat badan dan durasi yang valid (> 0).',
            'Please enter valid weight and duration (> 0).',
          ),
        );
      }
      return;
    }

    final met = _metByIntensity[_intensity] ?? 6.8;
    final calories = met * weight * (minutes / 60.0);
    setState(() => _estimatedCalories = calories);
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final s = AppStrings.of(context);
    final caloriesText = _estimatedCalories == null
        ? '--'
        : _estimatedCalories!.round().toString();

    final body = PageBody(
      children: [
        PageHeading(
          title: s.tr('Calorie Calculator', 'Calorie Calculator'),
          subtitle: s.tr(
            'Perhitungan estimasi kalori menggunakan data profil dan durasi aktivitas.',
            'Estimate burned calories from your profile weight and ride duration.',
          ),
        ),
        InfoBanner(
          text: widget.initialWeightKg != null
              ? s.tr(
                  'Berat badan otomatis diambil dari profil akun Anda dan dapat disesuaikan.',
                  'Weight is pre-filled from your profile and can be adjusted.',
                )
              : s.tr(
                  'Estimasi dihitung menggunakan rumus MET bersepeda berdasarkan berat badan dan durasi.',
                  'Estimated using cycling MET values based on body weight and duration.',
                ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.tr('Data Profil & Aktivitas', 'Profile & Activity Data'),
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: palette.ink,
                ),
              ),
              const SizedBox(height: 14),
              FieldLabel(s.tr('Berat Badan (kg)', 'Weight (kg)')),
              TextField(
                controller: _weightController,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: InputDecoration(
                  hintText: s.tr('Contoh: 65', 'Example: 65'),
                ),
              ),
              const SizedBox(height: 12),
              FieldLabel(
                s.tr('Durasi Bersepeda (menit)', 'Ride Duration (minutes)'),
              ),
              TextField(
                controller: _durationController,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: InputDecoration(
                  hintText: s.tr('Contoh: 30', 'Example: 30'),
                ),
              ),
              const SizedBox(height: 12),
              FieldLabel(s.tr('Intensitas', 'Intensity')),
              SegmentedButton<String>(
                segments: [
                  ButtonSegment(
                    value: 'light',
                    label: Text(s.tr('Ringan', 'Light')),
                  ),
                  ButtonSegment(
                    value: 'moderate',
                    label: Text(s.tr('Sedang', 'Moderate')),
                  ),
                  ButtonSegment(
                    value: 'vigorous',
                    label: Text(s.tr('Tinggi', 'Vigorous')),
                  ),
                ],
                selected: {_intensity},
                onSelectionChanged: (value) {
                  setState(() => _intensity = value.first);
                  _calculate(showNotice: false);
                },
              ),
              const SizedBox(height: 16),
              PrimaryButton(
                label: s.tr('Hitung Kalori', 'Calculate Calories'),
                onPressed: () => _calculate(showNotice: true),
              ),
            ],
          ),
        ),
        MetricCard(
          title: s.tr('Estimasi Kalori Terbakar', 'Estimated Calories Burned'),
          value: caloriesText,
          unit: 'kcal',
          icon: Icons.local_fire_department_outlined,
          iconColor: amber,
        ),
      ],
    );

    if (widget.embedded) {
      return body;
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Calorie Calculator',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: body,
    );
  }
}
