import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:delivery_dash/models/auth_user.dart';
import 'package:delivery_dash/services/auth_service.dart';

/// Foto profil pengguna: dipilih dari galeri atau diambil langsung dari kamera.
///
/// Foto diperkecil (maks 512 px) lalu disimpan terenkripsi per-akun di
/// penyimpanan aman perangkat, sehingga tetap ada setelah aplikasi ditutup.
class ProfilePhotoService extends ChangeNotifier {
  ProfilePhotoService._();
  static final ProfilePhotoService instance = ProfilePhotoService._();

  final ImagePicker _picker = ImagePicker();
  Uint8List? _bytes;
  String? _storageKey;

  Uint8List? get bytes => _bytes;
  bool get hasPhoto => _bytes != null;

  static String _keyFor(AuthUser user) =>
      'deliverydash.profile_photo.${user.id != 0 ? user.id : user.email}';

  /// Muat foto milik [user] (dipanggil saat masuk ke aplikasi).
  Future<void> load(AuthUser user) async {
    _storageKey = _keyFor(user);
    _bytes = null;
    notifyListeners();
    final raw = await AuthService.readSecureValue(_storageKey!);
    if (raw == null || raw.isEmpty) return;
    try {
      _bytes = base64Decode(raw);
    } catch (_) {
      _bytes = null;
    }
    notifyListeners();
  }

  /// Ambil foto dari [source]. Mengembalikan false jika dibatalkan.
  /// Melempar exception jika kamera/galeri tidak bisa dibuka.
  Future<bool> pick(ImageSource source) async {
    final key = _storageKey;
    if (key == null) return false;
    final file = await _picker.pickImage(
      source: source,
      maxWidth: 512,
      maxHeight: 512,
      imageQuality: 80,
      preferredCameraDevice: CameraDevice.front,
    );
    if (file == null) return false;
    final data = await file.readAsBytes();
    _bytes = data;
    notifyListeners();
    await AuthService.writeSecureValue(key, base64Encode(data));
    return true;
  }

  Future<void> remove() async {
    final key = _storageKey;
    _bytes = null;
    notifyListeners();
    if (key != null) await AuthService.deleteSecureValue(key);
  }

  /// Kosongkan dari memori saat logout (file tetap tersimpan untuk akun itu).
  void clear() {
    _bytes = null;
    _storageKey = null;
    notifyListeners();
  }
}
