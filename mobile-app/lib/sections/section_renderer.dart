import 'package:flutter/material.dart';

import '../api/json.dart';
import 'basic_sections.dart';
import 'content_sections.dart';
import 'form_section.dart';
import 'media_sections.dart';
import 'store_sections.dart';

/// Draws a screen's sections top to bottom.
class SectionList extends StatelessWidget {
  final List<Map<String, dynamic>> sections;
  const SectionList({super.key, required this.sections});

  @override
  Widget build(BuildContext context) {
    if (sections.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < sections.length; i++) SectionView(key: ValueKey(asStrOrNull(sections[i]['id']) ?? 'section_$i'), section: sections[i]),
      ],
    );
  }
}

/// One section by its widget type. Unknown types and broken sections draw nothing.
class SectionView extends StatelessWidget {
  final Map<String, dynamic> section;
  const SectionView({super.key, required this.section});

  @override
  Widget build(BuildContext context) {
    if (section['visible'] == false) return const SizedBox.shrink();
    final c = asMap(section['content_json']);
    if (asBool(c['error'])) return const SizedBox.shrink();
    final type = asStr(section['type']);
    final Widget? child = switch (type) {
      'spacer' => SpacerSection(c),
      'divider' => DividerSection(c),
      'text_block' => TextBlockSection(c),
      'rich_text' => RichTextSection(c),
      'search' => SearchSection(c),
      'slider' => SliderSection(c),
      'banner' => BannerSection(c),
      'blog' => BlogSection(c),
      'icon_button' => IconButtonSection(c),
      'trust_badges' => TrustBadgesSection(c),
      'categories' => CategoriesSection(c),
      'products' => ProductsSection(c),
      'price_filter' => PriceFilterSection(c),
      'faq' => FaqSection(c),
      'formbuilder' => FormBuilderSection(c),
      'modulebuilder' => ModuleSection(c),
      _ => null,
    };
    return child ?? const SizedBox.shrink();
  }
}
