import 'package:flutter/material.dart';

import '../api/client.dart';
import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../sections/basic_sections.dart';
import '../widgets/common.dart';
import '../widgets/product_tile.dart';
import 'screen_sections.dart';

/// One product. Without a slug (live preview) the newest product is shown.
class ProductScreen extends StatelessWidget {
  final String? slug;
  const ProductScreen({super.key, this.slug});

  Future<ProductDetail> _load(AppState state) async {
    var target = slug;
    if (target == null || target.isEmpty) {
      final page = Paged.fromJson(await state.api.get('products', {'limit': 1}), ProductCard.fromJson);
      if (page.items.isEmpty) throw const ApiException('There are no products yet.');
      target = page.items.first.slug;
    }
    return ProductDetail.fromJson(asMap(await state.api.get('products/${Uri.encodeComponent(target)}')));
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return Loader<ProductDetail>(
      load: () => _load(state),
      loading: Scaffold(appBar: AppBar(), body: const LoadingView()),
      builder: (context, product, reload) => _ProductView(product: product, reload: reload),
    );
  }
}

class _ProductView extends StatefulWidget {
  final ProductDetail product;
  final Future<void> Function() reload;
  const _ProductView({required this.product, required this.reload});

  @override
  State<_ProductView> createState() => _ProductViewState();
}

class _ProductViewState extends State<_ProductView> {
  final Map<String, String> _selected = {};
  final _gallery = PageController();
  int _image = 0;
  int _quantity = 1;
  bool _adding = false;

  ProductDetail get p => widget.product;

  @override
  void initState() {
    super.initState();
    final start = p.variants.where((v) => v.inStock).firstOrNull ?? p.variants.firstOrNull;
    if (start != null) _selected.addAll(start.options);
    if (p.inWishlist) WidgetsBinding.instance.addPostFrameCallback((_) => AppScope.read(context).wishlist.add(p.card.id));
  }

  @override
  void dispose() {
    _gallery.dispose();
    super.dispose();
  }

  Variant? get _variant {
    if (p.variants.isEmpty) return null;
    if (p.attributes.isEmpty) return p.variants.first;
    for (final v in p.variants) {
      if (p.attributes.every((a) => v.options[a.name] == _selected[a.name])) return v;
    }
    return null;
  }

  bool _available(String attribute, String value) => p.variants.any((v) => v.options[attribute] == value);

  void _choose(String attribute, String value) {
    setState(() {
      _selected[attribute] = value;
      if (_variant == null) {
        final match = p.variants.where((v) => v.options[attribute] == value);
        final pick = match.where((v) => v.inStock).firstOrNull ?? match.firstOrNull;
        if (pick != null) {
          _selected
            ..clear()
            ..addAll(pick.options);
        }
      }
      _quantity = 1;
      final image = _variant?.image;
      if (image != null) {
        final index = p.images.indexOf(image);
        if (index >= 0 && _gallery.hasClients) _gallery.animateToPage(index, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      }
    });
  }

  Future<void> _add({bool thenCart = false}) async {
    final variant = _variant;
    if (variant == null) {
      showMessage(context, 'Please choose an option first.');
      return;
    }
    final state = AppScope.read(context);
    setState(() => _adding = true);
    final ok = await guard(context, () async {
      final data = asMap(await state.api.post('cart/add', {'variant': variant.id, 'quantity': _quantity}));
      if (data.containsKey('count')) {
        state.setCartCount(asInt(data['count']));
      } else {
        await state.refreshCartCount();
      }
      if (mounted && !thenCart) showMessage(context, asStrOrNull(data['message']) ?? 'Added to your cart.');
    });
    if (mounted) setState(() => _adding = false);
    if (ok && thenCart) openScreen('cart');
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final state = AppScope.of(context);
    final variant = _variant;
    final images = p.images;
    final price = variant?.price ?? p.card.priceMin;
    final mrp = variant?.mrp ?? p.card.mrp;
    final inStock = variant?.inStock ?? p.card.inStock;
    final maxQty = variant?.stock ?? 99;
    final width = MediaQuery.sizeOf(context).width;
    return Scaffold(
      appBar: AppBar(
        title: Text(p.card.name, maxLines: 1, overflow: TextOverflow.ellipsis),
        actions: [
          IconButton(
            tooltip: 'Cart',
            onPressed: () => openScreen('cart'),
            icon: Badge(isLabelVisible: state.cartCount > 0, label: Text('${state.cartCount}'), child: const Icon(Icons.shopping_bag_outlined)),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: widget.reload,
        child: ListView(
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            const ScreenSections(slug: 'product-details'),
            SizedBox(
              height: width.clamp(200, 520).toDouble(),
              child: Stack(
                children: [
                  PageView.builder(
                    controller: _gallery,
                    itemCount: images.isEmpty ? 1 : images.length,
                    onPageChanged: (index) => setState(() => _image = index),
                    itemBuilder: (context, index) => Container(
                      color: theme.colorScheme.surfaceContainer,
                      child: NetImage(images.isEmpty ? null : images[index], fit: BoxFit.contain, icon: Icons.shopping_bag_outlined),
                    ),
                  ),
                  Positioned(right: 12, top: 12, child: WishlistHeart(productId: p.card.id, size: 22)),
                  if (images.length > 1)
                    Positioned(
                      bottom: 10,
                      left: 0,
                      right: 0,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          for (var i = 0; i < images.length; i++)
                            Container(
                              margin: const EdgeInsets.symmetric(horizontal: 3),
                              width: i == _image ? 16 : 6,
                              height: 6,
                              decoration: BoxDecoration(color: i == _image ? theme.colorScheme.primary : Colors.black26, borderRadius: BorderRadius.circular(3)),
                            ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (p.card.brand.isNotEmpty)
                    Text(p.card.brand.toUpperCase(), style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.primary, letterSpacing: 1)),
                  Text(p.card.name, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 8),
                  PriceText(price: price, priceMax: variant == null && p.card.variable ? p.card.priceMax : null, mrp: mrp, size: 20),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(inStock ? Icons.check_circle : Icons.cancel, size: 16, color: inStock ? Colors.green.shade600 : theme.colorScheme.error),
                      const SizedBox(width: 6),
                      Text(
                        !inStock
                            ? 'Out of stock'
                            : (variant?.stock != null && variant!.stock! <= 5 ? 'Only ${variant.stock} left' : 'In stock'),
                        style: theme.textTheme.bodyMedium,
                      ),
                      if (variant != null && variant.sku.isNotEmpty) ...[
                        const Spacer(),
                        Text('SKU ${variant.sku}', style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                      ],
                    ],
                  ),
                  if (p.shortDescription.trim().isNotEmpty) ...[
                    const SizedBox(height: 12),
                    HtmlBlock(p.shortDescription, padding: EdgeInsets.zero),
                  ],
                  for (final attribute in p.attributes) ...[
                    const SizedBox(height: 16),
                    Text('${attribute.name}: ${_selected[attribute.name] ?? ''}', style: theme.textTheme.titleSmall),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final value in attribute.values)
                          ChoiceChip(
                            label: Text(value),
                            selected: _selected[attribute.name] == value,
                            onSelected: _available(attribute.name, value) ? (_) => _choose(attribute.name, value) : null,
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Text('Quantity', style: theme.textTheme.titleSmall),
                      const Spacer(),
                      QuantityStepper(
                        value: _quantity,
                        max: maxQty <= 0 ? 1 : maxQty,
                        onChanged: (value) => setState(() => _quantity = value),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            if (p.description.trim().isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                child: Card(
                  child: Theme(
                    data: theme.copyWith(dividerColor: Colors.transparent),
                    child: ExpansionTile(
                      initiallyExpanded: true,
                      title: const Text('Description', style: TextStyle(fontWeight: FontWeight.w600)),
                      children: [HtmlBlock(p.description, padding: const EdgeInsets.fromLTRB(16, 0, 16, 16))],
                    ),
                  ),
                ),
              ),
            if (p.categories.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final c in p.categories.where((c) => c.slug.isNotEmpty))
                      ActionChip(label: Text(c.name), onPressed: () => openScreen('category-details', arg: c.slug, title: c.name)),
                  ],
                ),
              ),
            if (p.related.isNotEmpty) ...[
              const SectionHeading(title: 'You may also like'),
              SizedBox(
                height: 270,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemCount: p.related.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 12),
                  itemBuilder: (context, index) => ProductTile(product: p.related[index], width: 165),
                ),
              ),
            ],
          ],
        ),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: !inStock || _adding ? null : () => _add(),
                  icon: const Icon(Icons.add_shopping_cart),
                  label: const Text('Add to cart'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: FilledButton(
                  onPressed: !inStock || _adding ? null : () => _add(thenCart: true),
                  child: _adding ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : Text(inStock ? 'Buy now' : 'Sold out'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class QuantityStepper extends StatelessWidget {
  final int value;
  final int max;
  final ValueChanged<int> onChanged;
  final bool busy;
  const QuantityStepper({super.key, required this.value, required this.onChanged, this.max = 99, this.busy = false});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(border: Border.all(color: scheme.outlineVariant), borderRadius: BorderRadius.circular(10)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(visualDensity: VisualDensity.compact, icon: const Icon(Icons.remove, size: 18), onPressed: busy || value <= 1 ? null : () => onChanged(value - 1)),
          SizedBox(width: 28, child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600))),
          IconButton(visualDensity: VisualDensity.compact, icon: const Icon(Icons.add, size: 18), onPressed: busy || value >= max ? null : () => onChanged(value + 1)),
        ],
      ),
    );
  }
}
