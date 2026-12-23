import 'package:flutter/material.dart';
import 'package:flutter_widget_from_html_core/flutter_widget_from_html_core.dart';

import '../api/json.dart';
import '../config.dart';
import '../navigation.dart';

class SpacerSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const SpacerSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) => SizedBox(height: asDouble(c['height'], 20).clamp(0, 400).toDouble());
}

class DividerSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const DividerSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final gap = asDouble(c['gap']);
    final indent = asDouble(c['indent']);
    return Padding(
      padding: EdgeInsets.symmetric(vertical: gap),
      child: Divider(
        height: asDouble(c['thickness'], 1),
        thickness: asDouble(c['thickness'], 1),
        indent: indent,
        endIndent: indent,
        color: AppColors.parseHex(c['color']) ?? Theme.of(context).dividerTheme.color,
      ),
    );
  }
}

class TextBlockSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const TextBlockSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final text = asStr(c['text']);
    if (text.trim().isEmpty) return const SizedBox.shrink();
    final align = switch (asStr(c['alignment'])) { 'center' => TextAlign.center, 'right' => TextAlign.right, _ => TextAlign.left };
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Text(
        text,
        textAlign: align,
        style: TextStyle(
          fontSize: asDouble(c['size'], 16).clamp(8, 72).toDouble(),
          fontWeight: asStr(c['weight']) == 'bold' ? FontWeight.bold : FontWeight.normal,
          color: AppColors.parseHex(c['color']) ?? Theme.of(context).colorScheme.onSurface,
          height: 1.35,
        ),
      ),
    );
  }
}

/// HTML from the admin panel; links open inside the app.
class HtmlBlock extends StatelessWidget {
  final String html;
  final EdgeInsets padding;
  const HtmlBlock(this.html, {super.key, this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 8)});

  @override
  Widget build(BuildContext context) {
    if (html.trim().isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: padding,
      child: HtmlWidget(
        html,
        textStyle: TextStyle(color: Theme.of(context).colorScheme.onSurface, height: 1.45),
        onTapUrl: (url) {
          openUrl(url);
          return true;
        },
        onErrorBuilder: (context, element, error) => const SizedBox.shrink(),
      ),
    );
  }
}

class RichTextSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const RichTextSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) => HtmlBlock(asStr(c['html_content']));
}

class SearchSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const SearchSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final placeholder = asStrOrNull(c['placeholder']) ?? 'Search products...';
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Material(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () => openScreen('search', title: placeholder),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            child: Row(
              children: [
                Icon(Icons.search, color: scheme.onSurfaceVariant),
                const SizedBox(width: 10),
                Expanded(child: Text(placeholder, style: TextStyle(color: scheme.onSurfaceVariant), overflow: TextOverflow.ellipsis)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
