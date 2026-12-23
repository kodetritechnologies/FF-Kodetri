import 'dart:convert';

import 'package:flutter/services.dart';

import 'api/json.dart';
import 'preview/bridge.dart' as bridge;

/// The eight colour keys an admin sets for each brightness.
const colorKeys = ['primary', 'onPrimary', 'secondary', 'onSecondary', 'background', 'onBackground', 'surface', 'onSurface'];

const _defaultLight = {
  'primary': '#F27F0C',
  'onPrimary': '#FFFFFF',
  'secondary': '#063F5C',
  'onSecondary': '#FFFFFF',
  'background': '#FFFFFF',
  'onBackground': '#1B1B1B',
  'surface': '#F6F6F6',
  'onSurface': '#1B1B1B',
};
const _defaultDark = {
  'primary': '#F59A3D',
  'onPrimary': '#1B1B1B',
  'secondary': '#7CC4E8',
  'onSecondary': '#0B1A22',
  'background': '#121212',
  'onBackground': '#F2F2F2',
  'surface': '#1E1E1E',
  'onSurface': '#F2F2F2',
};

/// Light and dark colour sets, always complete.
class AppColors {
  final Map<String, Color> light;
  final Map<String, Color> dark;
  const AppColors(this.light, this.dark);

  static Color? parseHex(Object? value) {
    var text = asStr(value).trim();
    if (text.startsWith('#')) text = text.substring(1);
    if (text.length == 3) text = text.split('').map((c) => '$c$c').join();
    if (text.length != 6) return null;
    final number = int.tryParse(text, radix: 16);
    return number == null ? null : Color(0xFF000000 | number);
  }

  static Map<String, Color> _set(Object? raw, Map<String, Object?> fallback) {
    final source = asMap(raw);
    return {for (final key in colorKeys) key: parseHex(source[key]) ?? parseHex(fallback[key]) ?? const Color(0xFF888888)};
  }

  /// Reads {light:{…}, dark:{…}}; missing or broken keys fall back to [base] (or the defaults).
  factory AppColors.fromJson(Object? raw, [AppColors? base]) {
    final map = asMap(raw);
    final lightBase = base == null ? _defaultLight : {for (final e in base.light.entries) e.key: _hex(e.value)};
    final darkBase = base == null ? _defaultDark : {for (final e in base.dark.entries) e.key: _hex(e.value)};
    return AppColors(_set(map['light'], lightBase), _set(map['dark'], darkBase));
  }

  static String _hex(Color color) {
    final value = color.toARGB32() & 0xFFFFFF;
    return '#${value.toRadixString(16).padLeft(6, '0')}';
  }

  static final AppColors fallback = AppColors.fromJson(null);
}

/// Where the app gets its server and key from.
class AppConfig {
  final String apiBase;
  final String apiKey;
  final String appName;
  final String version;
  final AppColors colors;

  const AppConfig({required this.apiBase, required this.apiKey, required this.appName, required this.version, required this.colors});

  bool get isConfigured => apiBase.isNotEmpty && apiKey.isNotEmpty;

  static const _defineBase = String.fromEnvironment('API_BASE');
  static const _defineKey = String.fromEnvironment('API_KEY');

  factory AppConfig.fromJson(Map<String, dynamic> json) {
    var base = asStr(json['api_base']).trim();
    while (base.endsWith('/')) {
      base = base.substring(0, base.length - 1);
    }
    return AppConfig(
      apiBase: _defineBase.isNotEmpty ? _defineBase.replaceAll(RegExp(r'/+$'), '') : base,
      apiKey: _defineKey.isNotEmpty ? _defineKey : asStr(json['api_key']).trim(),
      appName: asStrOrNull(json['app_name']) ?? 'Store',
      version: asStrOrNull(json['version']) ?? '1.0.0',
      colors: AppColors.fromJson(json['colors']),
    );
  }

  /// Web: `window.APP_CONFIG` first, then the bundled asset. Mobile: the asset.
  /// `--dart-define=API_BASE=… --dart-define=API_KEY=…` override both for local work.
  static Future<AppConfig> load() async {
    Map<String, dynamic> json = {};
    try {
      final text = await rootBundle.loadString('assets/app_config.json');
      json = asMap(jsonDecode(text));
    } catch (_) {}
    final web = bridge.readWebConfig();
    if (web != null) json = {...json, ...web};
    return AppConfig.fromJson(json);
  }
}
