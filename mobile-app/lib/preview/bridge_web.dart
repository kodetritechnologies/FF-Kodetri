/// Browser implementation of the bridge, using dart:js_interop.
library;

import 'dart:convert';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import '../api/json.dart';

const bool kWebBridge = true;

JSObject? _object(JSAny? value) => value != null && value.isA<JSObject>() ? value as JSObject : null;

Object? _toDart(JSAny? value) {
  if (value == null || value.isUndefinedOrNull) return null;
  if (value.isA<JSString>()) {
    final text = (value as JSString).toDart;
    try {
      return jsonDecode(text);
    } catch (_) {
      return text;
    }
  }
  final json = _object(globalContext['JSON']);
  if (json == null) return value.dartify();
  try {
    final text = json.callMethod<JSString>('stringify'.toJS, value).toDart;
    return jsonDecode(text);
  } catch (_) {
    return value.dartify();
  }
}

Map<String, dynamic>? readWebConfig() {
  try {
    final raw = _toDart(globalContext['APP_CONFIG']);
    final map = asMap(raw);
    return map.isEmpty ? null : map;
  } catch (_) {
    return null;
  }
}

bool isEmbedded() {
  try {
    final self = globalContext['self'];
    final parent = globalContext['parent'];
    if (parent == null || self == null) return false;
    return !self.strictEquals(parent).toDart;
  } catch (_) {
    return true;
  }
}

void postToParent(Map<String, Object?> message) {
  try {
    final parent = _object(globalContext['parent']);
    parent?.callMethod<JSAny?>('postMessage'.toJS, message.jsify(), '*'.toJS);
  } catch (_) {}
}

void listenToParent(void Function(Map<String, dynamic> message) onMessage) {
  void handler(JSObject event) {
    final data = _toDart(event['data']);
    if (data is Map) onMessage(asMap(data));
  }

  globalContext.callMethod<JSAny?>('addEventListener'.toJS, 'message'.toJS, handler.toJS);
}

bool openInBrowser(String url) {
  try {
    globalContext.callMethod<JSAny?>('open'.toJS, url.toJS, '_blank'.toJS);
    return true;
  } catch (_) {
    return false;
  }
}
