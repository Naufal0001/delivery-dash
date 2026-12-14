import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:delivery_dash/theme/app_theme.dart';

/// Scroll bar berbentuk roda sepeda.
///
/// Roda berjalan turun di sepanjang "jalan" di tepi kanan sesuai posisi
/// scroll, dan BERPUTAR mengikuti jarak scroll (seperti menggelinding).
/// Muncul saat scroll, lalu memudar saat diam. Tidak menangkap sentuhan,
/// jadi tidak mengganggu isi halaman.
class WheelScrollbar extends StatefulWidget {
  const WheelScrollbar({super.key, required this.child, this.wheelSize = 30});

  final Widget child;
  final double wheelSize;

  @override
  State<WheelScrollbar> createState() => _WheelScrollbarState();
}

class _WheelState {
  const _WheelState({
    this.fraction = 0,
    this.angle = 0,
    this.visible = false,
    this.scrollable = false,
  });

  final double fraction; // 0..1 posisi scroll
  final double angle; // radian putaran roda
  final bool visible;
  final bool scrollable;
}

class _WheelScrollbarState extends State<WheelScrollbar> {
  final ValueNotifier<_WheelState> _state =
      ValueNotifier<_WheelState>(const _WheelState());
  Timer? _hideTimer;

  @override
  void dispose() {
    _hideTimer?.cancel();
    _state.dispose();
    super.dispose();
  }

  bool _onScroll(ScrollNotification n) {
    if (n.depth != 0 || n.metrics.axis != Axis.vertical) return false;
    final m = n.metrics;
    if (m.maxScrollExtent <= 0) {
      if (_state.value.scrollable) _state.value = const _WheelState();
      return false;
    }

    _state.value = _WheelState(
      fraction: (m.pixels / m.maxScrollExtent).clamp(0.0, 1.0).toDouble(),
      // Menggelinding: busur = jari-jari x sudut.
      angle: m.pixels / (widget.wheelSize / 2),
      visible: true,
      scrollable: true,
    );

    _hideTimer?.cancel();
    _hideTimer = Timer(const Duration(milliseconds: 1400), () {
      if (!mounted) return;
      final v = _state.value;
      _state.value = _WheelState(
        fraction: v.fraction,
        angle: v.angle,
        visible: false,
        scrollable: v.scrollable,
      );
    });
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final size = widget.wheelSize;

    return NotificationListener<ScrollNotification>(
      onNotification: _onScroll,
      child: Stack(
        children: [
          widget.child,
          Positioned(
            top: 4,
            bottom: 4,
            right: 1,
            width: size,
            child: IgnorePointer(
              child: ValueListenableBuilder<_WheelState>(
                valueListenable: _state,
                builder: (context, v, _) {
                  return AnimatedOpacity(
                    opacity: v.visible && v.scrollable ? 1 : 0,
                    duration: const Duration(milliseconds: 250),
                    child: LayoutBuilder(
                      builder: (context, c) {
                        final travel = math.max(0.0, c.maxHeight - size);
                        return Stack(
                          children: [
                            // Jalan
                            Positioned.fill(
                              child: Center(
                                child: Container(
                                  width: 2,
                                  decoration: BoxDecoration(
                                    color: palette.line,
                                    borderRadius: BorderRadius.circular(1),
                                  ),
                                ),
                              ),
                            ),
                            // Roda
                            Positioned(
                              top: v.fraction * travel,
                              left: 0,
                              right: 0,
                              height: size,
                              child: CustomPaint(
                                painter: BikeWheelPainter(
                                  angle: v.angle,
                                  tire: palette.accent,
                                  fill: palette.surface,
                                  reflector: amber,
                                ),
                              ),
                            ),
                          ],
                        );
                      },
                    ),
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Roda sepeda yang bisa dipakai ulang (scrollbar, navbar).
class BikeWheel extends StatelessWidget {
  const BikeWheel({
    super.key,
    required this.size,
    required this.angle,
    required this.tire,
    required this.fill,
    required this.reflector,
  });

  final double size;
  final double angle;
  final Color tire;
  final Color fill;
  final Color reflector;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: BikeWheelPainter(
          angle: angle,
          tire: tire,
          fill: fill,
          reflector: reflector,
        ),
      ),
    );
  }
}

class BikeWheelPainter extends CustomPainter {
  BikeWheelPainter({
    required this.angle,
    required this.tire,
    required this.fill,
    required this.reflector,
  });

  final double angle;
  final Color tire;
  final Color fill;
  final Color reflector;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final r = math.min(size.width, size.height) / 2 - 1.5;

    // Latar agar roda terbaca di atas konten
    canvas.drawCircle(
      center,
      r,
      Paint()..color = fill.withValues(alpha: 0.92),
    );

    // Ban
    canvas.drawCircle(
      center,
      r,
      Paint()
        ..color = tire
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3,
    );
    // Velg
    canvas.drawCircle(
      center,
      r * 0.74,
      Paint()
        ..color = tire.withValues(alpha: 0.45)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1,
    );

    // Jari-jari (berputar)
    final spoke = Paint()
      ..color = tire.withValues(alpha: 0.8)
      ..strokeWidth = 1.2
      ..strokeCap = StrokeCap.round;
    const spokes = 8;
    for (var i = 0; i < spokes; i++) {
      final a = angle + i * (2 * math.pi / spokes);
      canvas.drawLine(
        center,
        center + Offset(math.cos(a), math.sin(a)) * (r * 0.74),
        spoke,
      );
    }

    // Reflektor (penanda satu titik agar putaran terlihat jelas)
    final ra = angle;
    canvas.drawCircle(
      center + Offset(math.cos(ra), math.sin(ra)) * (r * 0.9),
      2.2,
      Paint()..color = reflector,
    );

    // As roda
    canvas.drawCircle(center, 2.2, Paint()..color = tire);
  }

  @override
  bool shouldRepaint(covariant BikeWheelPainter old) =>
      old.angle != angle || old.tire != tire || old.fill != fill;
}
