import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/common_widgets.dart';

/// Custom-painted line and gradient area chart for telemetry and workout trends.
class TrendChartPanel extends StatelessWidget {
  const TrendChartPanel({
    super.key,
    required this.title,
    required this.subtitle,
    required this.values,
    required this.unit,
    required this.lineColor,
    required this.icon,
    this.badgeText,
    this.xLabels = const [],
  });

  final String title;
  final String subtitle;
  final List<double> values;
  final String unit;
  final Color lineColor;
  final IconData icon;
  final String? badgeText;
  final List<String> xLabels;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final hasValues = values.isNotEmpty;
    final latest = hasValues ? values.last : null;
    final maxVal = hasValues ? values.reduce(math.max) : null;
    final minVal = hasValues ? values.reduce(math.min) : null;

    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: lineColor),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
              ),
              if (badgeText != null)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: palette.bannerBg,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    badgeText!,
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      color: palette.bannerFg,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 3),
          Text(
            subtitle,
            style: TextStyle(fontSize: 11, color: palette.muted),
          ),
          const SizedBox(height: 12),
          Container(
            height: 135,
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(10, 12, 10, 8),
            decoration: BoxDecoration(
              color: palette.chartSurface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: palette.line),
            ),
            child: hasValues
                ? CustomPaint(
                    painter: _TrendLinePainter(
                      values: values,
                      lineColor: lineColor,
                      gridColor: palette.line,
                      labelColor: palette.muted,
                    ),
                  )
                : Center(
                    child: Icon(
                      Icons.show_chart_rounded,
                      size: 36,
                      color: palette.muted,
                    ),
                  ),
          ),
          if (xLabels.isNotEmpty) ...[
            const SizedBox(height: 6),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: xLabels
                  .map(
                    (lbl) => Text(
                      lbl,
                      style: TextStyle(fontSize: 10, color: palette.muted),
                    ),
                  )
                  .toList(),
            ),
          ],
          if (hasValues) ...[
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Min: ${minVal!.toStringAsFixed(0)} $unit',
                  style: TextStyle(fontSize: 11, color: palette.muted),
                ),
                Text(
                  'Max: ${maxVal!.toStringAsFixed(0)} $unit',
                  style: TextStyle(fontSize: 11, color: palette.muted),
                ),
                Text(
                  'Now: ${latest!.toStringAsFixed(0)} $unit',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: palette.ink,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _TrendLinePainter extends CustomPainter {
  const _TrendLinePainter({
    required this.values,
    required this.lineColor,
    required this.gridColor,
    required this.labelColor,
  });

  final List<double> values;
  final Color lineColor;
  final Color gridColor;
  final Color labelColor;

  @override
  void paint(Canvas canvas, Size size) {
    if (values.isEmpty) return;

    const leftPad = 28.0;
    const rightPad = 6.0;
    const topPad = 6.0;
    const bottomPad = 6.0;

    final chartW = math.max(1.0, size.width - leftPad - rightPad);
    final chartH = math.max(1.0, size.height - topPad - bottomPad);

    var minVal = values.reduce(math.min);
    var maxVal = values.reduce(math.max);
    if ((maxVal - minVal).abs() < 1e-6) {
      minVal = math.max(0.0, minVal - 5);
      maxVal = maxVal + 5;
    }
    final range = maxVal - minVal;

    final gridPaint = Paint()
      ..color = gridColor
      ..strokeWidth = 1;

    // Draw 3 horizontal guide lines with Y labels
    for (var i = 0; i <= 2; i++) {
      final t = i / 2.0;
      final y = topPad + chartH * (1 - t);
      canvas.drawLine(
        Offset(leftPad, y),
        Offset(size.width - rightPad, y),
        gridPaint,
      );

      final labelVal = (minVal + range * t).round().toString();
      final tp = TextPainter(
        text: TextSpan(
          text: labelVal,
          style: TextStyle(fontSize: 9, color: labelColor),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(0, y - tp.height / 2));
    }

    final points = <Offset>[];
    if (values.length == 1) {
      final y = topPad + chartH / 2;
      points.add(Offset(leftPad, y));
      points.add(Offset(leftPad + chartW, y));
    } else {
      for (var i = 0; i < values.length; i++) {
        final dx = leftPad + (chartW * i / (values.length - 1));
        final norm = (values[i] - minVal) / range;
        final dy = topPad + chartH * (1 - norm);
        points.add(Offset(dx, dy));
      }
    }

    final linePath = Path()..moveTo(points.first.dx, points.first.dy);
    for (var i = 1; i < points.length; i++) {
      final prev = points[i - 1];
      final curr = points[i];
      final midX = (prev.dx + curr.dx) / 2;
      linePath.cubicTo(midX, prev.dy, midX, curr.dy, curr.dx, curr.dy);
    }

    final fillPath = Path.from(linePath)
      ..lineTo(points.last.dx, topPad + chartH)
      ..lineTo(points.first.dx, topPad + chartH)
      ..close();

    final fillPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          lineColor.withValues(alpha: 0.28),
          lineColor.withValues(alpha: 0.02),
        ],
      ).createShader(Rect.fromLTWH(leftPad, topPad, chartW, chartH));

    canvas.drawPath(fillPath, fillPaint);

    final strokePaint = Paint()
      ..color = lineColor
      ..strokeWidth = 2.4
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;

    canvas.drawPath(linePath, strokePaint);

    final dotPaint = Paint()..color = lineColor;
    for (final pt in points) {
      canvas.drawCircle(pt, 3.0, dotPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _TrendLinePainter oldDelegate) {
    return oldDelegate.values != values ||
        oldDelegate.lineColor != lineColor ||
        oldDelegate.gridColor != gridColor ||
        oldDelegate.labelColor != labelColor;
  }
}
