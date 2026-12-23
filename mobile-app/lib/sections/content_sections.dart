import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../navigation.dart';
import '../screens/blogs_screen.dart';
import '../widgets/common.dart';
import 'basic_sections.dart';
import 'media_sections.dart';

class BlogSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const BlogSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final blogs = asMapList(c['blogs']).map(BlogCard.fromJson).toList();
    if (blogs.isEmpty) return const SizedBox.shrink();
    final heading = asStr(c['heading']);
    final horizontal = asStr(c['view'], 'horizontal') != 'list';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (heading.isNotEmpty) SectionHeading(title: heading, action: 'View all', onAction: () => openScreen('blogs')),
        if (horizontal)
          SizedBox(
            height: 250,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              itemCount: blogs.length,
              separatorBuilder: (_, _) => const SizedBox(width: 12),
              itemBuilder: (context, index) => SizedBox(width: 240, child: BlogTile(blog: blogs[index])),
            ),
          )
        else
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Column(children: [for (final blog in blogs) Padding(padding: const EdgeInsets.only(bottom: 10), child: BlogRow(blog: blog))]),
          ),
      ],
    );
  }
}

class IconButtonSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const IconButtonSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final columns = asMapList(c['columns']);
    if (columns.isEmpty) return const SizedBox.shrink();
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final column in columns)
            Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: hasLink(column) ? () => openLink(column) : null,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
                  child: Column(
                    children: [
                      Container(
                        width: 56,
                        height: 56,
                        decoration: BoxDecoration(color: theme.colorScheme.surfaceContainer, borderRadius: BorderRadius.circular(16)),
                        padding: const EdgeInsets.all(10),
                        child: NetImage(imageOf(column['image'], context), fit: BoxFit.contain, icon: Icons.apps),
                      ),
                      const SizedBox(height: 6),
                      Text(asStr(column['link_text']),
                          textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelMedium),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class TrustBadgesSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const TrustBadgesSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final cards = asMapList(c['cards']).where((card) => asStr(card['heading']).isNotEmpty || asStr(card['text']).isNotEmpty || imageOf(card['image']) != null).toList();
    final eyebrow = asStr(c['eyebrow']);
    final title = asStr(c['title']);
    final subtitle = asStr(c['subtitle']);
    if (cards.isEmpty && title.isEmpty) return const SizedBox.shrink();
    final columns = asInt(c['no_of_columns'], 2).clamp(1, 4);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (eyebrow.isNotEmpty)
            Text(eyebrow.toUpperCase(),
                textAlign: TextAlign.center, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.primary, letterSpacing: 1.2)),
          if (title.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(title, textAlign: TextAlign.center, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
            ),
          if (subtitle.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(subtitle, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            ),
          const SizedBox(height: 12),
          LayoutBuilder(builder: (context, constraints) {
            const gap = 10.0;
            final cellWidth = (constraints.maxWidth - gap * (columns - 1)) / columns;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: [
                for (final card in cards)
                  SizedBox(
                    width: cellWidth,
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          children: [
                            if (imageOf(card['image']) != null) SizedBox(height: 44, width: 44, child: NetImage(imageOf(card['image'], context), fit: BoxFit.contain)),
                            if (asStr(card['heading']).isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 8),
                                child: Text(asStr(card['heading']), textAlign: TextAlign.center, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
                              ),
                            if (asStr(card['text']).isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 4),
                                child: Text(asStr(card['text']), textAlign: TextAlign.center, style: theme.textTheme.bodySmall),
                              ),
                            if (asStr(card['footer']).isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: Text(asStr(card['footer']),
                                    textAlign: TextAlign.center, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.primary)),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            );
          }),
        ],
      ),
    );
  }
}

class FaqSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const FaqSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final faqs = asMapList(c['faqs']).where((f) => asStr(f['question']).isNotEmpty).toList();
    if (faqs.isEmpty) return const SizedBox.shrink();
    final title = asBool(c['show_title'], true) ? asStr(c['title']) : '';
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title.isNotEmpty) SectionHeading(title: title),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Card(
            child: Column(
              children: [
                for (var i = 0; i < faqs.length; i++) ...[
                  if (i > 0) const Divider(height: 1),
                  Theme(
                    data: theme.copyWith(dividerColor: Colors.transparent),
                    child: ExpansionTile(
                      title: Text(asStr(faqs[i]['question']), style: theme.textTheme.bodyLarge?.copyWith(fontWeight: FontWeight.w500)),
                      childrenPadding: EdgeInsets.zero,
                      children: [HtmlBlock(asStr(faqs[i]['answer']), padding: const EdgeInsets.fromLTRB(16, 0, 16, 14))],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class ModuleSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const ModuleSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final items = asMapList(c['items']);
    if (items.isEmpty) return const SizedBox.shrink();
    final title = asBool(c['show_title'], true) ? (asStrOrNull(c['title']) ?? asStr(asMap(c['module'])['name'])) : '';
    final display = asStr(c['display_type'], 'card');
    final columns = asInt(c['columns'], 2).clamp(1, 4);
    final horizontal = asStr(c['list_type']) == 'horizontal';
    Widget body;
    if (display == 'grid') {
      body = GridView.builder(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: columns, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 0.78),
        itemCount: items.length,
        itemBuilder: (context, index) => _ModuleCard(item: items[index]),
      );
    } else if (horizontal) {
      body = SizedBox(
        height: display == 'list' ? 96 : 230,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(width: 10),
          itemBuilder: (context, index) => SizedBox(width: display == 'list' ? 280 : 200, child: display == 'list' ? _ModuleRow(item: items[index]) : _ModuleCard(item: items[index])),
        ),
      );
    } else {
      body = Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Column(
          children: [
            for (final item in items)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: display == 'list' ? _ModuleRow(item: item) : SizedBox(height: 260, child: _ModuleCard(item: item)),
              ),
          ],
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [if (title.isNotEmpty) SectionHeading(title: title), body]),
    );
  }
}

class _ModuleCard extends StatelessWidget {
  final Map<String, dynamic> item;
  const _ModuleCard({required this.item});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final url = asStrOrNull(item['url']);
    return Card(
      child: InkWell(
        onTap: url == null ? null : () => openUrl(url, title: asStr(item['title'])),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (imageOf(item['image']) != null) Expanded(child: NetImage(imageOf(item['image'], context))),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(asStr(item['title']), maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
                  if (asStr(item['text']).isNotEmpty)
                    Text(asStr(item['text']), maxLines: imageOf(item['image']) == null ? 6 : 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ModuleRow extends StatelessWidget {
  final Map<String, dynamic> item;
  const _ModuleRow({required this.item});

  @override
  Widget build(BuildContext context) {
    final url = asStrOrNull(item['url']);
    final image = imageOf(item['image'], context);
    return Card(
      child: ListTile(
        onTap: url == null ? null : () => openUrl(url, title: asStr(item['title'])),
        leading: image == null ? null : NetImage(image, width: 56, height: 56, radius: BorderRadius.circular(8)),
        title: Text(asStr(item['title']), maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: asStr(item['text']).isEmpty ? null : Text(asStr(item['text']), maxLines: 2, overflow: TextOverflow.ellipsis),
      ),
    );
  }
}
