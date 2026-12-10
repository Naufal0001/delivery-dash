import 'package:flutter/material.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Interactive calorie estimation calculator using profile weight and duration.
class CalorieCalculatorPage extends StatefulWidget {
  const CalorieCalculatorPage({super.key, this.initialWeightKg});

  final double? initialWeightKg;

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
        showAppNotice(
          context,
          'Masukkan berat badan dan durasi yang valid (> 0).',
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
    final caloriesText = _estimatedCalories == null
        ? '--'
        : _estimatedCalories!.round().toString();

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Calorie Calculator',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: PageBody(
        children: [
          const PageHeading(
            title: 'Calorie Calculator',
            subtitle:
                'Perhitungan estimasi kalori menggunakan data profil dan durasi aktivitas.',
          ),
          InfoBanner(
            text: widget.initialWeightKg != null
                ? 'Berat badan otomatis diambil dari profil akun Anda dan dapat disesuaikan.'
                : 'Estimasi dihitung menggunakan rumus MET bersepeda berdasarkan berat badan dan durasi.',
          ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Data Profil & Aktivitas',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: ink,
                  ),
                ),
                const SizedBox(height: 14),
                const FieldLabel('Berat Badan (kg)'),
                TextField(
                  controller: _weightController,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(hintText: 'Contoh: 65'),
                ),
                const SizedBox(height: 12),
                const FieldLabel('Durasi Bersepeda (menit)'),
                TextField(
                  controller: _durationController,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(hintText: 'Contoh: 30'),
                ),
                const SizedBox(height: 12),
                const FieldLabel('Intensitas'),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'light', label: Text('Ringan')),
                    ButtonSegment(value: 'moderate', label: Text('Sedang')),
                    ButtonSegment(value: 'vigorous', label: Text('Tinggi')),
                  ],
                  selected: {_intensity},
                  onSelectionChanged: (value) {
                    setState(() => _intensity = value.first);
                    _calculate(showNotice: false);
                  },
                ),
                const SizedBox(height: 16),
                PrimaryButton(
                  label: 'Hitung Kalori',
                  onPressed: () => _calculate(showNotice: true),
                ),
              ],
            ),
          ),
          MetricCard(
            title: 'Estimasi Kalori Terbakar',
            value: caloriesText,
            unit: 'kcal',
            icon: Icons.local_fire_department_outlined,
            iconColor: amber,
          ),
        ],
      ),
    );
  }
}
