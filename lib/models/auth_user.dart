class AuthUser {
  final int id;
  final String name;
  final String email;
  final String role;
  final String token;
  final double? weightKg;
  final double? heightCm;
  final String? birthDate;
  final String? gender;
  final String? message;

  const AuthUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.token,
    this.weightKg,
    this.heightCm,
    this.birthDate,
    this.gender,
    this.message,
  });

  /// Creates a local offline-preview user account.
  factory AuthUser.preview({String email = 'deliverydash.user'}) {
    return AuthUser(
      id: 0,
      name: 'Preview User',
      email: email.trim().isEmpty ? 'deliverydash.user' : email.trim(),
      role: 'PREVIEW',
      token: '',
    );
  }

  bool get isPreview => token.isEmpty || role.toUpperCase() == 'PREVIEW';

  bool get isAdmin => role.toUpperCase() == 'ADMIN';

  String get displayName => name.trim().isNotEmpty ? name.trim() : email;

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: int.tryParse('${json['id']}') ?? 0,
      name: json['name']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      role: json['role']?.toString() ?? '',
      token: json['token']?.toString() ?? '',
      weightKg: _toDouble(json['weightKg']),
      heightCm: _toDouble(json['heightCm']),
      birthDate: json['birthDate']?.toString(),
      gender: json['gender']?.toString(),
      message: json['message']?.toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'email': email,
      'role': role,
      'token': token,
      'weightKg': weightKg,
      'heightCm': heightCm,
      'birthDate': birthDate,
      'gender': gender,
      'message': message,
    };
  }

  static double? _toDouble(dynamic value) {
    if (value == null) return null;
    if (value is num) return value.toDouble();
    return double.tryParse(value.toString());
  }
}
