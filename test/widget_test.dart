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

  testWidgets('Navigasi tab utama dan halaman sekunder berfungsi', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(const DeliveryDashApp());
    await tester.pumpAndSettle();

    final previewButton = find.text('Mode Pratinjau (Offline)');
    await tester.ensureVisible(previewButton);
    await tester.tap(previewButton);
    await tester.pumpAndSettle();

    expect(find.text('Dashboard'), findsOneWidget);

    await tester.tap(find.text('Activity'));
    await tester.pumpAndSettle();
    expect(find.text('Activity History'), findsOneWidget);

    await tester.tap(find.text('Sensors'));
    await tester.pumpAndSettle();
    expect(find.text('Sensor Monitor'), findsOneWidget);

    await tester.tap(find.text('Control'));
    await tester.pumpAndSettle();
    expect(find.text('Device Control'), findsOneWidget);

    await tester.tap(find.text('Profile'));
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

    await openAndVerify('Calorie Calculator', 'Estimasi Kalori Terbakar');
    await openAndVerify('Device Control', 'Controlling Buzzer');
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
