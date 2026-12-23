import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import '../widgets/product_tile.dart';
import 'media_sections.dart';

class CategoriesSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const CategoriesSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final items = asMapList(c['categories']);
    if (items.isEmpty) return const SizedBox.shrink();
    final showImage = asBool(c['show_image'], true);
    final heading = asStr(c['heading']);
    final grid = asStr(c['view'], 'grid') == 'grid';
    final horizontal = asStr(c['list_view_type'], 'horizontal') == 'horizontal';
    Widget body;
    if (grid) {
      final columns = asInt(c['columns'], 4).clamp(1, 6);
      final limit = asInt(c['rows'], 2) * columns;
      final shown = items.take(limit).toList();
      body = GridView.builder(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: columns,
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: showImage ? (columns >= 4 ? 0.72 : 0.85) : 2.4,
        ),
        itemCount: shown.length,
        itemBuilder: (context, index) => _CategoryBubble(item: shown[index], showImage: showImage),
      );
    } else if (horizontal) {
      body = SizedBox(
        height: showImage ? 104 : 44,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(width: 12),
          itemBuilder: (context, index) => showImage
              ? SizedBox(width: 74, child: _CategoryBubble(item: items[index], showImage: true))
              : ActionChip(
                  label: Text(asStr(items[index]['name'])),
                  onPressed: () => openScreen('category-details', arg: asStr(items[index]['slug']), title: asStr(items[index]['name'])),
                ),
        ),
      );
    } else {
      body = Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Card(
          child: Column(
            children: [
              for (var i = 0; i < items.length; i++) ...[
                if (i > 0) const Divider(height: 1, indent: 16),
                ListTile(
                  leading: showImage ? NetImage(imageOf(items[i]['image'], context), width: 44, height: 44, radius: BorderRadius.circular(10), icon: Icons.category_outlined) : null,
                  title: Text(asStr(items[i]['name'])),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => openScreen('category-details', arg: asStr(items[i]['slug']), title: asStr(items[i]['name'])),
                ),
              ],
            ],
          ),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (heading.isNotEmpty) SectionHeading(title: heading, subtitle: asStr(c['subheading']), action: 'See all', onAction: () => openScreen('categories')),
          body,
        ],
      ),
    );
  }
}

class _CategoryBubble extends StatelessWidget {
  final Map<String, dynamic> item;
  final bool showImage;
  const _CategoryBubble({required this.item, required this.showImage});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final name = asStr(item['name']);
    void open() => openScreen('category-details', arg: asStr(item['slug']), title: name);
    if (!showImage) {
      return Material(
        color: theme.colorScheme.surfaceContainer,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: open,
          child: Center(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelLarge)),
        ),
      );
    }
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: open,
      child: Column(
        children: [
          AspectRatio(
            aspectRatio: 1,
            child: ClipOval(
              child: Container(color: theme.colorScheme.surfaceContainer, child: NetImage(imageOf(item['image'], context), icon: Icons.category_outlined)),
            ),
          ),
          const SizedBox(height: 6),
          Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: theme.textTheme.labelMedium),
        ],
      ),
    );
  }
}

class ProductsSection extends StatefulWidget {
  final Map<String, dynamic> c;
  const ProductsSection(this.c, {super.key});

  @override
  State<ProductsSection> createState() => _ProductsSectionState();
}

class _ProductsSectionState extends State<ProductsSection> {
  late List<ProductCard> _items;
  int _page = 1;
  bool _more = true;
  bool _loading = false;
  ScrollPosition? _position;

  Map<String, String>? get _query {
    final raw = widget.c['query'];
    if (raw is! Map) return null;
    return asMap(raw).map((key, value) => MapEntry(key, asStr(value)));
  }

  int get _count => asInt(widget.c['count'], 8).clamp(1, 50);
  bool get _infinite => asBool(widget.c['infinite_scroll']) && _query != null && !_horizontal;
  bool get _horizontal => asStr(widget.c['view'], 'grid') == 'list' && asStr(widget.c['list_view_type'], 'horizontal') == 'horizontal';

  @override
  void initState() {
    super.initState();
    _reset();
  }

  @override
  void didUpdateWidget(covariant ProductsSection oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.c != widget.c) _reset();
  }

  void _reset() {
    _items = ProductCard.list(widget.c['products']);
    _page = 1;
    _more = _items.length >= _count;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final position = Scrollable.maybeOf(context)?.position;
    if (position != _position) {
      _position?.removeListener(_onScroll);
      _position = position;
      _position?.addListener(_onScroll);
    }
  }

  @override
  void dispose() {
    _position?.removeListener(_onScroll);
    super.dispose();
  }

  void _onScroll() {
    final position = _position;
    if (position == null || !_infinite || !_more || _loading) return;
    if (position.extentAfter < 500) _loadMore();
  }

  Future<void> _loadMore() async {
    setState(() => _loading = true);
    try {
      final data = await AppScope.read(context).api.get('products', {...?_query, 'page': _page + 1, 'limit': _count});
      final page = Paged.fromJson(data, ProductCard.fromJson);
      if (!mounted) return;
      final seen = _items.map((p) => p.id).toSet();
      setState(() {
        _page = page.page;
        _items.addAll(page.items.where((p) => !seen.contains(p.id)));
        _more = page.page < page.pages && page.items.isNotEmpty;
      });
    } catch (_) {
      if (mounted) setState(() => _more = false);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    if (_items.isEmpty) return const SizedBox.shrink();
    final heading = asStr(c['heading']);
    final query = _query;
    final showAll = asBool(c['show_view_all'], true) && query != null;
    final spacing = asDouble(c['spacing'], 10);
    final grid = asStr(c['view'], 'grid') == 'grid';
    Widget body;
    if (grid) {
      body = GridView.builder(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: asInt(c['columns'], 2).clamp(1, 4),
          childAspectRatio: asDouble(c['aspect_ratio'], 0.68).clamp(0.3, 2).toDouble(),
          mainAxisSpacing: spacing,
          crossAxisSpacing: spacing,
        ),
        itemCount: _items.length,
        itemBuilder: (context, index) => ProductTile(product: _items[index]),
      );
    } else if (_horizontal) {
      body = SizedBox(
        height: 270,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          itemCount: _items.length,
          separatorBuilder: (_, _) => SizedBox(width: spacing),
          itemBuilder: (context, index) => ProductTile(product: _items[index], width: 165),
        ),
      );
    } else {
      body = Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Column(children: [for (final p in _items) Padding(padding: EdgeInsets.only(bottom: spacing), child: ProductRow(product: p))]),
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (heading.isNotEmpty || showAll)
            SectionHeading(
              title: heading,
              subtitle: asStr(c['subheading']),
              action: showAll ? 'View all' : null,
              onAction: showAll ? () => openScreen('shop', query: query, title: heading.isEmpty ? null : heading) : null,
            ),
          body,
          if (_loading) const LoadingView(padding: 16),
        ],
      ),
    );
  }
}

class PriceFilterSection extends StatefulWidget {
  final Map<String, dynamic> c;
  const PriceFilterSection(this.c, {super.key});

  @override
  State<PriceFilterSection> createState() => _PriceFilterSectionState();
}

class _PriceFilterSectionState extends State<PriceFilterSection> {
  RangeValues? _range;

  List<double> get _points {
    final list = asList(widget.c['price_points']).map((e) => asDouble(e, -1)).where((e) => e >= 0).toList()..sort();
    return list;
  }

  String _money(double value) {
    final symbol = asStrOrNull(widget.c['currency']) ?? AppScope.read(context).currencySymbol;
    return '$symbol${value.toStringAsFixed(0)}';
  }

  void _open(double? min, double? max) {
    openScreen('shop', query: {
      if (min != null && min > 0) 'min': min.toStringAsFixed(0),
      if (max != null) 'max': max.toStringAsFixed(0),
    }, title: asStrOrNull(widget.c['heading']));
  }

  @override
  Widget build(BuildContext context) {
    final points = _points;
    if (points.isEmpty) return const SizedBox.shrink();
    final kind = asStr(widget.c['filter_type'], 'below');
    final heading = asStr(widget.c['heading']);
    final chips = <({String label, double? min, double? max})>[];
    if (kind == 'below') {
      chips.add((label: 'Under ${_money(points.first)}', min: null, max: points.first));
    } else if (kind == 'range') {
      final low = points.first;
      final high = points.length > 1 ? points[1] : points.first;
      chips.add((label: '${_money(low)} – ${_money(high)}', min: low, max: high));
    } else {
      chips.add((label: 'Under ${_money(points.first)}', min: null, max: points.first));
      for (var i = 1; i < points.length; i++) {
        chips.add((label: '${_money(points[i - 1])} – ${_money(points[i])}', min: points[i - 1], max: points[i]));
      }
      chips.add((label: 'Above ${_money(points.last)}', min: points.last, max: null));
    }
    final slider = asBool(widget.c['show_slider']);
    final low = kind == 'below' ? 0.0 : points.first;
    final high = kind == 'below' ? points.first : points.last;
    final canSlide = slider && high > low;
    final range = _range ?? RangeValues(low, high);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (heading.isNotEmpty) SectionHeading(title: heading),
          if (canSlide) ...[
            RangeSlider(
              values: RangeValues(range.start.clamp(low, high), range.end.clamp(low, high)),
              min: low,
              max: high,
              labels: RangeLabels(_money(range.start), _money(range.end)),
              onChanged: (values) => setState(() => _range = values),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  Expanded(child: Text('${_money(range.start)} – ${_money(range.end)}', style: Theme.of(context).textTheme.bodyMedium)),
                  FilledButton.tonal(onPressed: () => _open(range.start, range.end), child: const Text('Show products')),
                ],
              ),
            ),
          ] else
            SizedBox(
              height: 44,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                itemCount: chips.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, index) => ActionChip(label: Text(chips[index].label), onPressed: () => _open(chips[index].min, chips[index].max)),
              ),
            ),
        ],
      ),
    );
  }
}
