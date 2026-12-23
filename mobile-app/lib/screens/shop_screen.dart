import 'dart:async';

import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import '../widgets/product_tile.dart';
import 'screen_sections.dart';

const _sorts = {'newest': 'Newest', 'price_asc': 'Price: low to high', 'price_desc': 'Price: high to low', 'name': 'Name'};

/// The shop, or one category's products, with sort and filters.
class ShopScreen extends StatelessWidget {
  final String slug;
  final String? category;
  final String? title;
  final Map<String, String>? query;

  const ShopScreen({super.key, required this.slug, this.category, this.title, this.query});

  @override
  Widget build(BuildContext context) {
    final base = <String, String>{...?query, if (category != null && category!.isNotEmpty) 'category': category!};
    return Scaffold(
      appBar: AppBar(
        title: Text(title ?? (slug == 'category-details' ? 'Category' : 'Shop')),
        actions: [
          IconButton(icon: const Icon(Icons.search), onPressed: () => openScreen('search')),
          const _CartAction(),
        ],
      ),
      body: ProductBrowser(baseQuery: base, header: ScreenSections(slug: slug)),
    );
  }
}

class _CartAction extends StatelessWidget {
  const _CartAction();

  @override
  Widget build(BuildContext context) {
    final count = AppScope.of(context).cartCount;
    return IconButton(
      tooltip: 'Cart',
      onPressed: () => openScreen('cart'),
      icon: Badge(isLabelVisible: count > 0, label: Text('$count'), child: const Icon(Icons.shopping_bag_outlined)),
    );
  }
}

/// Paged product grid with endless scrolling, sort and filter sheet.
class ProductBrowser extends StatefulWidget {
  final Map<String, String> baseQuery;
  final Widget? header;
  final bool showTools;
  const ProductBrowser({super.key, required this.baseQuery, this.header, this.showTools = true});

  @override
  State<ProductBrowser> createState() => _ProductBrowserState();
}

class _ProductBrowserState extends State<ProductBrowser> {
  final _scroll = ScrollController();
  final List<ProductCard> _items = [];
  Map<String, String> _filters = {};
  int _page = 0;
  int _pages = 1;
  int _total = 0;
  bool _loading = false;
  Object? _error;
  int _request = 0;
  int _refresh = 0;

  Map<String, String> get _query => {...widget.baseQuery, ..._filters};

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.extentAfter < 600) _next();
    });
    _reload();
  }

  @override
  void didUpdateWidget(covariant ProductBrowser oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.baseQuery.toString() != widget.baseQuery.toString()) _reload();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    _request++;
    setState(() {
      _items.clear();
      _page = 0;
      _pages = 1;
      _error = null;
      _loading = false;
    });
    await _next();
  }

  Future<void> _next() async {
    if (_loading || _page >= _pages || _error != null) return;
    final request = _request;
    setState(() => _loading = true);
    try {
      final data = await AppScope.read(context).api.get('products', {..._query, 'page': _page + 1, 'limit': 20});
      if (!mounted || request != _request) return;
      final page = Paged.fromJson(data, ProductCard.fromJson);
      setState(() {
        _items.addAll(page.items);
        _page = page.page;
        _pages = page.items.isEmpty ? page.page : page.pages;
        _total = page.total;
        _loading = false;
      });
    } catch (error) {
      if (!mounted || request != _request) return;
      setState(() {
        _error = error;
        _loading = false;
      });
    }
  }

  Future<void> _openFilters() async {
    final result = await showModalBottomSheet<Map<String, String>>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _FilterSheet(current: _filters, lockedCategory: widget.baseQuery['category']),
    );
    if (result != null) {
      final sort = _filters['sort'];
      _filters = {...result, 'sort': ?sort};
      _reload();
    }
  }

  Future<void> _openSort() async {
    final current = _filters['sort'] ?? widget.baseQuery['sort'] ?? 'newest';
    final picked = await showModalBottomSheet<String>(
      context: context,
      builder: (context) => SafeArea(
        child: RadioGroup<String>(
          groupValue: current,
          onChanged: (value) => Navigator.pop(context, value),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Padding(padding: EdgeInsets.only(bottom: 8), child: Text('Sort by', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16))),
              for (final entry in _sorts.entries) RadioListTile<String>(value: entry.key, title: Text(entry.value)),
            ],
          ),
        ),
      ),
    );
    if (picked != null && picked != current) {
      _filters = {..._filters, 'sort': picked};
      _reload();
    }
  }

  void _retry() {
    setState(() => _error = null);
    _next();
  }

  int get _activeFilters => _filters.keys.where((k) => k != 'sort').length;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return RefreshIndicator(
      onRefresh: () async {
        setState(() => _refresh++);
        await _reload();
      },
      child: CustomScrollView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (widget.header != null) SliverToBoxAdapter(child: KeyedSubtree(key: ValueKey(_refresh), child: widget.header!)),
          if (widget.showTools)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: Row(
                  children: [
                    Expanded(child: Text(_page == 0 ? '' : '$_total products', style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant))),
                    TextButton.icon(onPressed: _openSort, icon: const Icon(Icons.swap_vert, size: 18), label: const Text('Sort')),
                    TextButton.icon(
                      onPressed: _openFilters,
                      icon: Badge(isLabelVisible: _activeFilters > 0, label: Text('$_activeFilters'), child: const Icon(Icons.tune, size: 18)),
                      label: const Text('Filter'),
                    ),
                  ],
                ),
              ),
            ),
          if (_items.isEmpty && _error != null)
            SliverToBoxAdapter(child: ErrorView(error: _error!, onRetry: _retry))
          else if (_items.isEmpty && !_loading && _page > 0)
            SliverToBoxAdapter(
              child: MessageView(
                icon: Icons.search_off,
                title: 'No products found',
                message: _activeFilters > 0 ? 'Try removing some filters.' : null,
                actionLabel: _activeFilters > 0 ? 'Clear filters' : null,
                onAction: () {
                  _filters = {};
                  _reload();
                },
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 240, childAspectRatio: 0.64, mainAxisSpacing: 12, crossAxisSpacing: 12),
                delegate: SliverChildBuilderDelegate((context, index) => ProductTile(product: _items[index]), childCount: _items.length),
              ),
            ),
          SliverToBoxAdapter(
            child: _loading
                ? const LoadingView(padding: 24)
                : (_error != null && _items.isNotEmpty)
                    ? Center(child: TextButton(onPressed: _retry, child: const Text('Load more')))
                    : const SizedBox(height: 24),
          ),
        ],
      ),
    );
  }
}

class _FilterSheet extends StatefulWidget {
  final Map<String, String> current;
  final String? lockedCategory;
  const _FilterSheet({required this.current, this.lockedCategory});

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late final Map<String, String> _values = Map.of(widget.current)..remove('sort');
  RangeValues? _price;

  @override
  Widget build(BuildContext context) {
    final api = AppScope.read(context).api;
    final theme = Theme.of(context);
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.75,
      maxChildSize: 0.95,
      builder: (context, controller) => Loader<Map<String, dynamic>>(
        load: () async => asMap(await api.get('products/filters')),
        builder: (context, data, _) {
          final categories = asMapList(data['categories']);
          final brands = asMapList(data['brands']);
          final price = asMap(data['price']);
          final min = asDouble(price['min']);
          final max = asDouble(price['max']);
          final hasRange = max > min;
          final range = _price ??
              RangeValues(
                (asDoubleOrNull(_values['min']) ?? min).clamp(min, hasRange ? max : min + 1),
                (asDoubleOrNull(_values['max']) ?? max).clamp(min, hasRange ? max : min + 1),
              );
          final money = AppScope.read(context).money;
          Widget chips(String key, List<Map<String, dynamic>> list) => Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final item in list)
                    FilterChip(
                      label: Text('${asStr(item['name'])} (${asInt(item['count'])})'),
                      selected: _values[key] == asStr(item['slug']),
                      onSelected: (on) => setState(() => on ? _values[key] = asStr(item['slug']) : _values.remove(key)),
                    ),
                ],
              );
          return Column(
            children: [
              Expanded(
                child: ListView(
                  controller: controller,
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                  children: [
                    Text('Filters', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
                    if (hasRange) ...[
                      const SizedBox(height: 20),
                      Text('Price', style: theme.textTheme.titleSmall),
                      RangeSlider(
                        values: range,
                        min: min,
                        max: max,
                        divisions: (max - min).round().clamp(1, 100),
                        labels: RangeLabels(money(range.start), money(range.end)),
                        onChanged: (values) => setState(() => _price = values),
                      ),
                      Text('${money(range.start)} – ${money(range.end)}', style: theme.textTheme.bodySmall),
                    ],
                    if (categories.isNotEmpty && widget.lockedCategory == null) ...[
                      const SizedBox(height: 20),
                      Text('Category', style: theme.textTheme.titleSmall),
                      const SizedBox(height: 8),
                      chips('category', categories),
                    ],
                    if (brands.isNotEmpty) ...[
                      const SizedBox(height: 20),
                      Text('Brand', style: theme.textTheme.titleSmall),
                      const SizedBox(height: 8),
                      chips('brand', brands),
                    ],
                    const SizedBox(height: 12),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('On sale'),
                      value: _values['on_sale'] == '1',
                      onChanged: (on) => setState(() => on ? _values['on_sale'] = '1' : _values.remove('on_sale')),
                    ),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('In stock only'),
                      value: _values['in_stock'] == '1',
                      onChanged: (on) => setState(() => on ? _values['in_stock'] = '1' : _values.remove('in_stock')),
                    ),
                  ],
                ),
              ),
              SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                  child: Row(
                    children: [
                      Expanded(child: OutlinedButton(onPressed: () => Navigator.pop(context, <String, String>{}), child: const Text('Clear'))),
                      const SizedBox(width: 12),
                      Expanded(
                        child: FilledButton(
                          onPressed: () {
                            final result = Map.of(_values);
                            if (_price != null) {
                              result['min'] = _price!.start.floor().toString();
                              result['max'] = _price!.end.ceil().toString();
                              if (_price!.start <= min) result.remove('min');
                              if (_price!.end >= max) result.remove('max');
                            }
                            Navigator.pop(context, result);
                          },
                          child: const Text('Apply'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Product search, with the admin's sections shown before typing.
class SearchScreen extends StatefulWidget {
  final String? placeholder;
  const SearchScreen({super.key, this.placeholder});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _controller = TextEditingController();
  Timer? _debounce;
  String _query = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _changed(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _query = value.trim());
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: TextField(
          controller: _controller,
          autofocus: true,
          textInputAction: TextInputAction.search,
          onChanged: _changed,
          onSubmitted: (value) => setState(() => _query = value.trim()),
          decoration: InputDecoration(
            hintText: widget.placeholder ?? 'Search products...',
            filled: false,
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            suffixIcon: _controller.text.isEmpty
                ? null
                : IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () {
                      _controller.clear();
                      setState(() => _query = '');
                    },
                  ),
          ),
        ),
      ),
      body: _query.isEmpty
          ? ListView(children: const [
              ScreenSections(slug: 'search'),
              MessageView(icon: Icons.search, title: 'Find products', message: 'Type a product name to search.'),
            ])
          : ProductBrowser(key: ValueKey(_query), baseQuery: {'q': _query}),
    );
  }
}
