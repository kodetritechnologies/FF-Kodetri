import 'package:flutter/material.dart';

import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import 'screen_sections.dart';

/// All product categories as a tree, under the admin's sections.
class CategoriesScreen extends StatefulWidget {
  final bool isTab;
  const CategoriesScreen({super.key, this.isTab = false});

  @override
  State<CategoriesScreen> createState() => _CategoriesScreenState();
}

class _CategoriesScreenState extends State<CategoriesScreen> {
  int _refresh = 0;

  @override
  Widget build(BuildContext context) {
    final api = AppScope.read(context).api;
    return Scaffold(
      appBar: AppBar(title: const Text('Categories'), actions: [IconButton(icon: const Icon(Icons.search), onPressed: () => openScreen('search'))]),
      body: RefreshIndicator(
        onRefresh: () async => setState(() => _refresh++),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            ScreenSections(slug: 'categories', refresh: _refresh),
            Loader<List<Category>>(
              reloadKey: _refresh,
              load: () async => (await api.get('categories', {'type': 'product', 'tree': '1'}) as List? ?? const [])
                  .whereType<Map>()
                  .map((e) => Category.fromJson(Map<String, dynamic>.from(e)))
                  .toList(),
              builder: (context, list, reload) {
                if (list.isEmpty) return const MessageView(icon: Icons.category_outlined, title: 'No categories yet');
                return Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  child: Column(children: [for (final category in list) Padding(padding: const EdgeInsets.only(bottom: 10), child: _CategoryCard(category: category))]),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _CategoryCard extends StatelessWidget {
  final Category category;
  const _CategoryCard({required this.category});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final leading = NetImage(category.image, width: 52, height: 52, radius: BorderRadius.circular(12), icon: Icons.category_outlined);
    void open(Category c) => openScreen('category-details', arg: c.slug, title: c.name);
    if (category.children.isEmpty) {
      return Card(
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          leading: leading,
          title: Text(category.name, style: const TextStyle(fontWeight: FontWeight.w600)),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => open(category),
        ),
      );
    }
    return Card(
      child: Theme(
        data: theme.copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          leading: leading,
          title: Text(category.name, style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text('${category.children.length} sub-categories', style: theme.textTheme.bodySmall),
          childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ActionChip(avatar: const Icon(Icons.grid_view, size: 16), label: Text('All ${category.name}'), onPressed: () => open(category)),
                for (final child in _descendants(category.children)) _chip(child, open),
              ],
            ),
          ],
        ),
      ),
    );
  }

  static Iterable<Category> _descendants(List<Category> list) sync* {
    for (final c in list) {
      yield c;
      yield* _descendants(c.children);
    }
  }

  Widget _chip(Category c, void Function(Category) open) => ActionChip(label: Text(c.name), onPressed: () => open(c));
}
