import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:delivery_dash/main.dart';
import 'package:delivery_dash/services/api_service.dart';
import 'package:delivery_dash/services/auth_service.dart';

void main() {
  tearDown(() async {
    AuthService.httpClient = http.Client();
    await AuthService.logout();
  });

  testWidgets('DeliveryDash menampilkan halaman login', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(const DeliveryDashApp());
    await tester.pumpAndSettle();

    expect(find.text('Log in to DeliveryDash'), findsOneWidget);
    expect(find.text('Bicycle activity monitor'), findsOneWidget);
  });

  testWidgets('Revisi Home, Bahasa, Tema, Kalkulator, Sensor Tabs, dan Tombol Sesi', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(const DeliveryDashApp());
    await tester.pumpAndSettle();

    final previewButton = find.text('Mode Pratinjau (Offline)');
    await tester.ensureVisible(previewButton);
    await tester.tap(previewButton);
    await tester.pumpAndSettle();

    // 1. Grafik heart rate & calorie burned di halaman home
    expect(find.text('Dashboard'), findsOneWidget);
    expect(find.text('Grafik Detak Jantung'), findsOneWidget);
    expect(find.text('Grafik Kalori Terbakar'), findsOneWidget);

    // 5. Tombol sesi bisa diklik ulang setelah sesi berakhir
    final workoutBtn = find.byKey(const Key('workout_session_button'));
    await tester.scrollUntilVisible(
      workoutBtn,
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Mulai workout'), findsOneWidget);
    await tester.tap(workoutBtn);
    await tester.pump();
    expect(find.text('Akhiri sesi'), findsOneWidget);

    await tester.tap(workoutBtn);
    await tester.pump();
    expect(find.text('Mulai workout'), findsOneWidget);

    // Klik lagi setelah sesi berakhir
    await tester.tap(workoutBtn);
    await tester.pump();
    expect(find.text('Akhiri sesi'), findsOneWidget);
    await tester.tap(workoutBtn);
    await tester.pump();

    // 2. Toggle bahasa (ID -> EN) & tema (Light -> Dark) di kanan atas
    expect(find.text('ID'), findsOneWidget);
    await tester.tap(find.byKey(const Key('language_toggle_button')));
    await tester.pumpAndSettle();
    expect(find.text('EN'), findsOneWidget);
    expect(find.text('Heart Rate Chart'), findsOneWidget);
    expect(find.text('Calories Burned Chart'), findsOneWidget);

    await tester.tap(find.byKey(const Key('theme_toggle_button')));
    await tester.pumpAndSettle();
    final scaffoldCtx = tester.element(find.text('Dashboard'));
    expect(Theme.of(scaffoldCtx).brightness, Brightness.dark);

    // Kembalikan ke ID untuk cek navigasi tab selanjutnya
    await tester.tap(find.byKey(const Key('language_toggle_button')));
    await tester.pumpAndSettle();

    // 3. Panel "Control" diganti menjadi "Kalkulator"
    expect(find.text('Control'), findsNothing);
    expect(find.text('Kalkulator'), findsOneWidget);

    await tester.tap(find.text('Aktivitas'));
    await tester.pumpAndSettle();
    expect(find.text('Activity History'), findsOneWidget);

    // 4. Tab Sensor memiliki tab terpisah untuk tiap sensor
    await tester.tap(find.text('Sensor'));
    await tester.pumpAndSettle();
    expect(find.text('Sensor Monitor'), findsOneWidget);
    expect(find.text('Heart Rate'), findsOneWidget);
    expect(find.text('Cadence'), findsOneWidget);
    expect(find.text('Speed'), findsOneWidget);
    expect(find.text('Weight'), findsOneWidget);
    expect(find.text('MQTT'), findsOneWidget);

    await tester.tap(find.text('Cadence'));
    await tester.pumpAndSettle();
    expect(find.text('Sensor Cadence'), findsOneWidget);

    await tester.tap(find.text('MQTT'));
    await tester.pumpAndSettle();
    expect(find.text('Status Koneksi IoT'), findsOneWidget);

    // Tab utama Kalkulator
    await tester.tap(find.text('Kalkulator'));
    await tester.pumpAndSettle();
    expect(find.text('Estimasi Kalori Terbakar'), findsOneWidget);

    // Tab Profil dan halaman sekunder
    await tester.tap(find.text('Profil'));
    await tester.pumpAndSettle();
    expect(find.text('My Profile'), findsOneWidget);

    Future<void> openAndVerify(String menuText, String expectedText) async {
      final item = find.text(menuText);
      await tester.scrollUntilVisible(
        item,
        200,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.tap(item);
      await tester.pumpAndSettle();
      expect(find.text(expectedText), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
    }

    await openAndVerify('IoT Control Room', 'Perangkat & Aktuator');
    await openAndVerify('Reports', 'Filter Periode Laporan');
    await openAndVerify('Admin Dashboard', 'Registrasi Kartu RFID');
    await openAndVerify('Pengaturan akun', 'Ubah password');
  });

  test('AuthService.loginManual mem-parsing respons backend dengan benar', () async {
    AuthService.httpClient = MockClient((request) async {
      expect(request.url.path, endsWith('/auth/login'));
      expect(request.method, 'POST');
      final body = jsonDecode(request.body) as Map<String, dynamic>;
      expect(body['email'], 'rider@deliverydash.id');
      expect(body['password'], 'secret123');

      return http.Response(
        jsonEncode({
          'id': 7,
          'name': 'Rider Satu',
          'email': 'rider@deliverydash.id',
          'role': 'USER',
          'token': 'jwt-token-xyz',
          'weightKg': 68.5,
        }),
        200,
      );
    });

    final user = await AuthService.loginManual(
      email: 'rider@deliverydash.id',
      password: 'secret123',
    );

    expect(user.id, 7);
    expect(user.name, 'Rider Satu');
    expect(user.token, 'jwt-token-xyz');
    expect(user.weightKg, 68.5);
    expect(user.isPreview, isFalse);
  });

  test('AuthService.loginManual melempar AuthException saat server menolak', () async {
    AuthService.httpClient = MockClient(
      (_) async => http.Response(
        jsonEncode({'message': 'Email atau password salah'}),
        401,
      ),
    );

    await expectLater(
      () => AuthService.loginManual(
        email: 'rider@deliverydash.id',
        password: 'wrong',
      ),
      throwsA(
        isA<AuthException>()
            .having((e) => e.statusCode, 'statusCode', 401)
            .having((e) => e.message, 'message', 'Email atau password salah'),
      ),
    );
  });

  test('ApiService.fetchLatestSensors membaca data sensor dari backend', () async {
    AuthService.httpClient = MockClient((request) async {
      expect(request.url.path, endsWith('/sensors/latest'));
      expect(request.method, 'GET');
      return http.Response(
        jsonEncode({
          'heartRate': 128,
          'cadence': 76,
          'speed': 22.4,
          'weightKg': 68.5,
          'calories': 310,
          'mqttConnected': true,
          'deviceConnected': true,
        }),
        200,
      );
    });

    final snap = await ApiService.fetchLatestSensors();
    expect(snap.heartRate, 128);
    expect(snap.cadence, 76);
    expect(snap.speed, 22.4);
    expect(snap.mqttConnected, isTrue);
    expect(snap.deviceConnected, isTrue);
  });
}
