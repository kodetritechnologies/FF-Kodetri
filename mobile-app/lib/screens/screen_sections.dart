import 'package:flutter/material.dart';

import '../api/client.dart';
import '../api/json.dart';
import '../app_state.dart';
import '../sections/section_renderer.dart';
import '../widgets/common.dart';

/// The admin's sections for a screen: the saved page, or the live preview content when previewing.
class ScreenSections extends StatefulWidget {
  final String slug;

  /// Bump to load again (pull to refresh).
  final int refresh;

  /// Home and custom pages show errors and an empty state; built-in screens stay quiet.
  final bool standalone;
  final ValueChanged<String>? onName;

  const ScreenSections({super.key, required this.slug, this.refresh = 0, this.standalone = false, this.onName});

  @override
  State<ScreenSections> createState() => _ScreenSectionsState();
}

class _ScreenSectionsState extends State<ScreenSections> {
  List<Map<String, dynamic>>? _sections;
  Object? _error;
  bool _loading = true;
  int _request = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ScreenSections oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.slug != widget.slug || oldWidget.refresh != widget.refresh) _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    setState(() {
      _loading = _sections == null;
      _error = null;
    });
    try {
      final data = asMap(await AppScope.read(context).api.get('mobile/pages/${Uri.encodeComponent(widget.slug)}'));
      if (!mounted || request != _request) return;
      final name = asStrOrNull(data['name']);
      if (name != null) widget.onName?.call(name);
      setState(() {
        _sections = asMapList(data['sections']);
        _loading = false;
      });
    } catch (error) {
      if (!mounted || request != _request) return;
      setState(() {
        _error = error is ApiException && error.status == 404 && !widget.standalone ? null : error;
        _sections ??= const [];
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final preview = state.previewMode ? state.previewSections[widget.slug] : null;
    if (preview != null) return _content(preview);
    if (_loading) return widget.standalone ? const LoadingView() : const SizedBox.shrink();
    if (_error != null && widget.standalone && (_sections?.isEmpty ?? true)) return ErrorView(error: _error!, onRetry: _load);
    return _content(_sections ?? const []);
  }

  Widget _content(List<Map<String, dynamic>> sections) {
    if (sections.isEmpty && widget.standalone) {
      return const MessageView(icon: Icons.dashboard_customize_outlined, title: 'Nothing here yet', message: 'This screen has no sections yet.');
    }
    return SectionList(sections: sections);
  }
}
