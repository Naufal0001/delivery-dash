import 'dart:async';

import 'package:flutter/material.dart';
import 'package:delivery_dash/theme/app_theme.dart';

/// Logo DeliveryDash: sepeda + headset VR digabung jadi satu.
///
/// Pengendara digambar sebagai stick-figure yang "kepalanya" adalah headset
/// VR, sedang mengayuh sepeda. Digambar dengan [CustomPainter] sehingga tajam
/// di semua ukuran dan tidak butuh file aset.
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, this.size = 62});

  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: olive,
        borderRadius: BorderRadius.circular(size * 0.29),
      ),
      padding: EdgeInsets.all(size * 0.1),
      child: CustomPaint(painter: _MergedLogoPainter()),
    );
  }
}

class _MergedLogoPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width;
    Offset p(double x, double y) => Offset(x * s, y * s);

    final line = Paint()
      ..color = lime
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.05
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    // Roda
    final rear = p(0.22, 0.76);
    final front = p(0.78, 0.76);
    final r = s * 0.17;
    canvas.drawCircle(rear, r, line);
    canvas.drawCircle(front, r, line);

    // Rangka sepeda
    final bb = p(0.48, 0.76); // bottom bracket (pedal)
    final seat = p(0.40, 0.56);
    final head = p(0.70, 0.56);
    final frame = Path()
      ..moveTo(rear.dx, rear.dy)
      ..lineTo(bb.dx, bb.dy)
      ..lineTo(head.dx, head.dy)
      ..lineTo(seat.dx, seat.dy)
      ..lineTo(rear.dx, rear.dy)
      ..moveTo(seat.dx, seat.dy)
      ..lineTo(bb.dx, bb.dy)
      ..moveTo(head.dx, head.dy)
      ..lineTo(front.dx, front.dy);
    canvas.drawPath(frame, line);

    // Sadel & stang
    canvas.drawLine(p(0.34, 0.53), p(0.46, 0.53), line);
    canvas.drawLine(p(0.70, 0.56), p(0.66, 0.47), line);
    canvas.drawLine(p(0.66, 0.47), p(0.74, 0.47), line);

    // Pengendara: badan -> sadel, lengan -> stang
    final body = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.05
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(p(0.47, 0.36), p(0.41, 0.53), body);
    canvas.drawLine(p(0.47, 0.38), p(0.67, 0.47), body);

    // Kepala = headset VR
    final visor = RRect.fromRectAndRadius(
      Rect.fromCenter(center: p(0.50, 0.24), width: s * 0.50, height: s * 0.22),
      Radius.circular(s * 0.07),
    );
    canvas.drawRRect(visor, Paint()..color = Colors.white);
    // strap
    canvas.drawLine(
      p(0.25, 0.24),
      p(0.19, 0.24),
      body..strokeWidth = s * 0.04,
    );
    // lensa
    final lens = Paint()..color = olive;
    canvas.drawCircle(p(0.41, 0.24), s * 0.05, lens);
    canvas.drawCircle(p(0.59, 0.24), s * 0.05, lens);
    // pantulan kecil di lensa
    final glint = Paint()..color = lime;
    canvas.drawCircle(p(0.395, 0.225), s * 0.014, glint);
    canvas.drawCircle(p(0.575, 0.225), s * 0.014, glint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Animasi pop-up pembuka: ikon sepeda dan ikon game VR meluncur dari kiri &
/// kanan, bertabrakan di tengah, lalu "pop" menjadi satu logo [BrandLogo].
class BrandSplash extends StatefulWidget {
  const BrandSplash({super.key, required this.onFinished});

  /// Dipanggil setelah animasi selesai.
  final VoidCallback onFinished;

  @override
  State<BrandSplash> createState() => _BrandSplashState();
}

class _BrandSplashState extends State<BrandSplash>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3000),
  );
  Timer? _finishTimer;

  @override
  void initState() {
    super.initState();
    _c.forward().whenComplete(() {
      _finishTimer = Timer(const Duration(milliseconds: 350), () {
        if (mounted) widget.onFinished();
      });
    });
  }

  @override
  void dispose() {
    _finishTimer?.cancel();
    _c.dispose();
    super.dispose();
  }

  static double _seg(double t, double a, double b, Curve curve) =>
      curve.transform(((t - a) / (b - a)).clamp(0.0, 1.0).toDouble());

  static double _lerp(double a, double b, double t) => a + (b - a) * t;

  Widget _chip(IconData icon, double opacity, double scale) {
    return Opacity(
      opacity: opacity.clamp(0.0, 1.0).toDouble(),
      child: Transform.scale(
        scale: scale,
        child: Container(
          width: 68,
          height: 68,
          decoration: BoxDecoration(
            color: olive,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Icon(icon, color: lime, size: 38),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Scaffold(
      backgroundColor: palette.pageBg,
      body: Center(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final t = _c.value;
            final enter = _seg(t, 0.00, 0.35, Curves.easeOutCubic);
            final merge = _seg(t, 0.35, 0.55, Curves.easeInCubic);
            final fadeOut = _seg(t, 0.50, 0.58, Curves.linear);
            final pop = _seg(t, 0.52, 0.82, Curves.elasticOut);
            final ring = _seg(t, 0.52, 0.92, Curves.easeOut);
            final text = _seg(t, 0.76, 1.00, Curves.easeOut);

            // Jarak ikon dari tengah: mulai jauh, mendekat, lalu menempel.
            final dist = _lerp(_lerp(170, 58, enter), 0, merge);
            final chipOpacity = enter * (1 - fadeOut);
            final chipScale = _lerp(0.7, 1.0, enter) + 0.25 * merge;

            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                SizedBox(
                  width: 320,
                  height: 220,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      if (t >= 0.52)
                        Opacity(
                          opacity: ((1 - ring) * 0.7).clamp(0.0, 1.0).toDouble(),
                          child: Container(
                            width: 90 + 190 * ring,
                            height: 90 + 190 * ring,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(color: palette.accent, width: 3),
                            ),
                          ),
                        ),
                      Transform.translate(
                        offset: Offset(-dist, 0),
                        child: _chip(Icons.pedal_bike_rounded, chipOpacity, chipScale),
                      ),
                      Transform.translate(
                        offset: Offset(dist, 0),
                        child: _chip(Icons.vrpano_rounded, chipOpacity, chipScale),
                      ),
                      Transform.scale(
                        scale: pop,
                        child: const BrandLogo(size: 124),
                      ),
                    ],
                  ),
                ),
                Opacity(
                  opacity: text,
                  child: Transform.translate(
                    offset: Offset(0, 12 * (1 - text)),
                    child: Column(
                      children: [
                        Text(
                          'DeliveryDash',
                          style: TextStyle(
                            fontSize: 30,
                            fontWeight: FontWeight.w900,
                            color: palette.ink,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Ride. Deliver. Progress.',
                          style: TextStyle(color: palette.muted, fontSize: 13),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
