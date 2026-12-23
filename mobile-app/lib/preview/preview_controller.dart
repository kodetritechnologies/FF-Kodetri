import 'dart:async';

import 'package:flutter/widgets.dart';

import '../api/json.dart';
import '../app_state.dart';
import '../navigation.dart';
import 'bridge.dart' as bridge;

/// Live preview inside the admin panel (web, in an iframe): follows the editor's messages,
/// fills unsaved sections through /api/v1/mobile/preview and applies colours at once.
class PreviewController {
  final AppState state;
  Timer? _debounce;
  int _request = 0;

  PreviewController(this.state);

  static bool get available => bridge.kWebBridge && bridge.isEmbedded();

  void start() {
    if (!available) return;
    state.previewMode = true;
    bridge.listenToParent(_onMessage);
    bridge.postToParent({'type': 'mobile-ready'});
  }

  void _onMessage(Map<String, dynamic> message) {
    final type = asStr(message['type']);
    final slug = asStr(message['slug']).trim().toLowerCase();
    if (type == 'mobile-route') {
      if (slug.isNotEmpty) _go(slug);
    } else if (type == 'mobile-preview') {
      if (slug.isEmpty) return;
      final content = asMap(message['content']);
      _go(slug);
      state.setPreviewColors(content['theme_color']);
      _debounce?.cancel();
      _debounce = Timer(const Duration(milliseconds: 300), () => _fill(slug, content));
    }
  }

  void _go(String slug) {
    if (currentSlug(state) == slug) return;
    // Wait for the first frame if the navigator is not ready yet.
    if (navigatorKey.currentState == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _go(slug));
      return;
    }
    openScreen(slug);
  }

  Future<void> _fill(String slug, Map<String, dynamic> content) async {
    final request = ++_request;
    try {
      final data = asMap(await state.api.post('mobile/preview', {
        'sections': asList(content['sections']),
        if (content['theme_color'] != null) 'theme_color': content['theme_color'],
      }));
      if (request != _request) return;
      state.setPreview(slug, asMapList(data['sections']), data['theme_color'] ?? content['theme_color']);
    } catch (_) {
      // A failed preview keeps the last good one on screen.
    }
  }

  void dispose() => _debounce?.cancel();
}
