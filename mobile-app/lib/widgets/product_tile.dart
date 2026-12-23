import 'package:flutter/material.dart';

import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../screens/account_screen.dart';
import 'common.dart';

/// Price, with the MRP struck through when on sale.
class PriceText extends StatelessWidget {
  final double price;
  final double? priceMax;
  final double mrp;
  final double size;

  const PriceText({super.key, required this.price, this.priceMax, this.mrp = 0, this.size = 15});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final theme = Theme.of(context);
    final range = priceMax != null && priceMax! > price;
    final text = range ? '${state.money(price)} – ${state.money(priceMax!)}' : state.money(price);
    final showMrp = mrp > (priceMax ?? price) || (!range && mrp > price);
    final off = showMrp && mrp > 0 ? (((mrp - price) / mrp) * 100).round() : 0;
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 6,
      children: [
        Text(text, style: TextStyle(fontSize: size, fontWeight: FontWeight.w700, color: theme.colorScheme.onSurface)),
        if (showMrp)
          Text(state.money(mrp),
              style: TextStyle(fontSize: size * 0.8, decoration: TextDecoration.lineThrough, color: theme.colorScheme.onSurfaceVariant)),
        if (off > 0) Text('$off% off', style: TextStyle(fontSize: size * 0.8, color: Colors.green.shade600, fontWeight: FontWeight.w600)),
      ],
    );
  }
}

class WishlistHeart extends StatelessWidget {
  final String productId;
  final double size;
  const WishlistHeart({super.key, required this.productId, this.size = 20});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final saved = state.wishlist.contains(productId);
    return Material(
      color: Theme.of(context).colorScheme.surface.withValues(alpha: 0.9),
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: () => toggleSaved(context, productId),
        child: Padding(
          padding: const EdgeInsets.all(6),
          child: Icon(saved ? Icons.favorite : Icons.favorite_border, size: size, color: saved ? Colors.red.shade400 : Theme.of(context).colorScheme.onSurface),
        ),
      ),
    );
  }
}

Future<void> toggleSaved(BuildContext context, String productId) async {
  final state = AppScope.read(context);
  if (!state.signedIn) {
    final ok = await pushScreen<bool>('account', const SignInScreen());
    if (ok != true || !context.mounted) return;
  }
  if (!context.mounted) return;
  await guard(context, () async {
    final saved = await state.toggleWishlist(productId);
    if (context.mounted) showMessage(context, saved ? 'Saved to your wishlist' : 'Removed from your wishlist');
  });
}

/// A product card for grids.
class ProductTile extends StatelessWidget {
  final ProductCard product;
  final double? width;
  const ProductTile({super.key, required this.product, this.width});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final badge = !product.inStock ? 'Sold out' : (product.badges.isNotEmpty ? product.badges.first : (product.onSale ? 'Sale' : null));
    return SizedBox(
      width: width,
      child: Card(
        child: InkWell(
          onTap: () => openScreen('product-details', arg: product.slug),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    NetImage(product.image, icon: Icons.shopping_bag_outlined),
                    if (badge != null)
                      Positioned(
                        left: 8,
                        top: 8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: product.inStock ? theme.colorScheme.primary : Colors.grey.shade700,
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(badge,
                              style: TextStyle(color: product.inStock ? theme.colorScheme.onPrimary : Colors.white, fontSize: 11, fontWeight: FontWeight.w600)),
                        ),
                      ),
                    if (AppScope.of(context).store) Positioned(right: 6, top: 6, child: WishlistHeart(productId: product.id, size: 18)),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (product.brand.isNotEmpty)
                      Text(product.brand.toUpperCase(),
                          maxLines: 1, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, letterSpacing: 0.6)),
                    Text(product.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w500)),
                    const SizedBox(height: 4),
                    PriceText(price: product.priceMin, priceMax: product.variable ? product.priceMax : null, mrp: product.mrp, size: 14),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A product row for vertical lists.
class ProductRow extends StatelessWidget {
  final ProductCard product;
  const ProductRow({super.key, required this.product});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: InkWell(
        onTap: () => openScreen('product-details', arg: product.slug),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            children: [
              NetImage(product.image, width: 84, height: 84, radius: BorderRadius.circular(10), icon: Icons.shopping_bag_outlined),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(product.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyLarge?.copyWith(fontWeight: FontWeight.w500)),
                    const SizedBox(height: 6),
                    PriceText(price: product.priceMin, priceMax: product.variable ? product.priceMax : null, mrp: product.mrp),
                    if (!product.inStock)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text('Sold out', style: TextStyle(color: theme.colorScheme.error, fontSize: 12)),
                      ),
                  ],
                ),
              ),
              WishlistHeart(productId: product.id),
            ],
          ),
        ),
      ),
    );
  }
}
