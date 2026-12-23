import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'json.dart';

/// A failed API call with the server's message.
class ApiException implements Exception {
  final String message;
  final String code;
  final int status;
  const ApiException(this.message, {this.code = '', this.status = 0});

  bool get unauthorized => status == 401 || code == 'unauthorized';

  @override
  String toString() => message;
}

/// Talks to /api/v1 with the API key, the customer's token and the guest cart key.
class ApiClient {
  final String base;
  final String apiKey;
  final http.Client _http;
  SharedPreferences? _prefs;
  String _token = '';
  String _cartKey = '';

  /// Called when the sign-in token changes (signed in or out).
  void Function(bool signedIn)? onAuthChanged;

  ApiClient({required this.base, required this.apiKey, http.Client? httpClient}) : _http = httpClient ?? http.Client();

  static const _tokenKey = 'auth_token';
  static const _cartKeyName = 'cart_key';

  bool get signedIn => _token.isNotEmpty;
  bool get configured => base.isNotEmpty && apiKey.isNotEmpty;

  Future<void> restore() async {
    try {
      _prefs = await SharedPreferences.getInstance();
      _token = _prefs?.getString(_tokenKey) ?? '';
      _cartKey = _prefs?.getString(_cartKeyName) ?? '';
    } catch (_) {}
  }

  Future<void> setToken(String token) async {
    final was = signedIn;
    _token = token;
    try {
      if (token.isEmpty) {
        await _prefs?.remove(_tokenKey);
      } else {
        await _prefs?.setString(_tokenKey, token);
      }
    } catch (_) {}
    if (was != signedIn) onAuthChanged?.call(signedIn);
  }

  Future<void> _setCartKey(String key) async {
    _cartKey = key;
    try {
      if (key.isEmpty) {
        await _prefs?.remove(_cartKeyName);
      } else {
        await _prefs?.setString(_cartKeyName, key);
      }
    } catch (_) {}
  }

  Map<String, String> _headers({bool json = false}) => {
        'x-api-key': apiKey,
        'Accept': 'application/json',
        if (json) 'Content-Type': 'application/json',
        if (_token.isNotEmpty) 'Authorization': 'Bearer $_token',
        if (_cartKey.isNotEmpty) 'x-cart-key': _cartKey,
      };

  Uri uri(String path, [Map<String, Object?>? query]) {
    final clean = <String, String>{};
    query?.forEach((key, value) {
      final text = value?.toString() ?? '';
      if (text.isNotEmpty) clean[key] = text;
    });
    final full = Uri.parse('$base/api/v1/${path.startsWith('/') ? path.substring(1) : path}');
    return clean.isEmpty ? full : full.replace(queryParameters: {...full.queryParameters, ...clean});
  }

  Future<dynamic> get(String path, [Map<String, Object?>? query]) => _send(() => _http.get(uri(path, query), headers: _headers()));

  Future<dynamic> post(String path, [Map<String, Object?>? body]) =>
      _send(() => _http.post(uri(path), headers: _headers(json: true), body: jsonEncode(body ?? const {})));

  /// GET of a full address (e.g. a form_url the server gave us).
  Future<dynamic> getUrl(String url) => _send(() => _http.get(Uri.parse(url), headers: _headers()));

  Future<dynamic> _send(Future<http.Response> Function() request) async {
    if (!configured) throw const ApiException('The app is not connected to a website yet.', code: 'not_configured');
    http.Response response;
    try {
      response = await request().timeout(const Duration(seconds: 30));
    } on TimeoutException {
      throw const ApiException('The server took too long to answer. Please try again.', code: 'timeout');
    } catch (_) {
      throw const ApiException('Could not reach the server. Check your connection and try again.', code: 'network');
    }
    final token = response.headers['x-auth-token'];
    if (token != null && token != _token) await setToken(token);
    final cart = response.headers['x-cart-key'];
    if (cart != null && cart != _cartKey) await _setCartKey(cart);

    dynamic body;
    try {
      body = jsonDecode(utf8.decode(response.bodyBytes));
    } catch (_) {
      throw ApiException(response.statusCode == 404 ? 'Not found.' : 'The server sent an unexpected answer (${response.statusCode}).', status: response.statusCode);
    }
    final map = asMap(body);
    if (map['ok'] == true) return map['data'];
    final error = asMap(map['error']);
    final code = asStr(error['code']);
    if ((response.statusCode == 401 || code == 'unauthorized') && _token.isNotEmpty) await setToken('');
    throw ApiException(asStrOrNull(error['message']) ?? 'Something went wrong (${response.statusCode}).', code: code, status: response.statusCode);
  }
}
