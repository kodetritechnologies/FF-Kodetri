import 'package:flutter/material.dart';

import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import '../widgets/product_tile.dart';
import 'account_screen.dart';
import 'screen_sections.dart';

class WishlistScreen extends StatefulWidget {
  const WishlistScreen({super.key});

  @override
  State<WishlistScreen> createState() => _WishlistScreenState();
}

class _WishlistScreenState extends State<WishlistScreen> {
  int _refresh = 0;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Wishlist')),
      body: RefreshIndicator(
        onRefresh: () async => setState(() => _refresh++),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            ScreenSections(slug: 'wishlist', refresh: _refresh),
            if (!state.signedIn)
              const SignInPrompt(message: 'Sign in to save products you love.')
            else
              Loader<List<ProductCard>>(
                // Reload when hearts change elsewhere or on pull to refresh.
                reloadKey: '$_refresh|${state.wishlist.length}',
                load: () async => ProductCard.list(await state.api.get('wishlist')),
                builder: (context, list, _) {
                  final items = list.where((p) => state.wishlist.isEmpty || state.wishlist.contains(p.id)).toList();
                  if (items.isEmpty) {
                    return MessageView(
                      icon: Icons.favorite_border,
                      title: 'Your wishlist is empty',
                      message: 'Tap the heart on a product to save it here.',
                      actionLabel: 'Browse products',
                      onAction: () => openScreen('shop'),
                    );
                  }
                  return GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 240, childAspectRatio: 0.64, mainAxisSpacing: 12, crossAxisSpacing: 12),
                    itemCount: items.length,
                    itemBuilder: (context, index) => ProductTile(product: items[index]),
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}
