import 'package:flutter/material.dart';

import '../app_state.dart';
import '../navigation.dart';
import 'screen_sections.dart';

/// Home and custom app pages: the whole screen is the admin's sections.
class CustomPageScreen extends StatefulWidget {
  final String slug;
  final String? title;
  final bool isTab;
  const CustomPageScreen({super.key, required this.slug, this.title, this.isTab = false});

  @override
  State<CustomPageScreen> createState() => _CustomPageScreenState();
}

class _CustomPageScreenState extends State<CustomPageScreen> {
  int _refresh = 0;
  String? _name;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final home = widget.slug == 'home';
    final title = home ? state.appName : (_name ?? widget.title ?? '');
    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        actions: [
          if (state.store && home) IconButton(tooltip: 'Search', icon: const Icon(Icons.search), onPressed: () => openScreen('search')),
          if (state.store && home && !tabSlugs(state).contains('cart'))
            IconButton(tooltip: 'Cart', icon: const Icon(Icons.shopping_bag_outlined), onPressed: () => openScreen('cart')),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          setState(() => _refresh++);
          if (home) await state.refreshStore();
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            ScreenSections(
              slug: widget.slug,
              refresh: _refresh,
              standalone: true,
              onName: home ? null : (name) => WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted && _name != name) setState(() => _name = name);
              }),
            ),
          ],
        ),
      ),
    );
  }
}
