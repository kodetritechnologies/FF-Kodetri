import 'package:flutter/material.dart';

import '../app_state.dart';
import '../navigation.dart';
import 'account_screen.dart';
import 'blogs_screen.dart';
import 'cart_screen.dart';
import 'categories_screen.dart';
import 'custom_page_screen.dart';
import 'wishlist_screen.dart';

/// The bottom navigation and its tabs (fewer when the store is switched off).
class Shell extends StatelessWidget {
  const Shell({super.key});

  static const _icons = {
    'home': (Icons.home_outlined, Icons.home, 'Home'),
    'categories': (Icons.grid_view_outlined, Icons.grid_view_rounded, 'Categories'),
    'cart': (Icons.shopping_bag_outlined, Icons.shopping_bag, 'Cart'),
    'wishlist': (Icons.favorite_border, Icons.favorite, 'Wishlist'),
    'account': (Icons.person_outline, Icons.person, 'Account'),
    'blogs': (Icons.article_outlined, Icons.article, 'Blog'),
  };

  Widget _page(String slug) => switch (slug) {
        'categories' => const CategoriesScreen(isTab: true),
        'cart' => const CartScreen(),
        'wishlist' => const WishlistScreen(),
        'account' => const AccountScreen(),
        'blogs' => const BlogsScreen(),
        _ => const CustomPageScreen(slug: 'home', isTab: true),
      };

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final tabs = tabSlugs(state);
    final index = tabs.indexOf(state.tabSlug).clamp(0, tabs.length - 1);
    return PopScope(
      canPop: index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) state.selectTab('home');
      },
      child: Scaffold(
        body: IndexedStack(index: index, children: [for (final slug in tabs) KeyedSubtree(key: ValueKey('tab_$slug'), child: _page(slug))]),
        bottomNavigationBar: NavigationBar(
          selectedIndex: index,
          onDestinationSelected: (i) => state.selectTab(tabs[i]),
          destinations: [
            for (final slug in tabs)
              NavigationDestination(
                icon: _icon(slug, false, state),
                selectedIcon: _icon(slug, true, state),
                label: slug == 'account' && !state.store ? 'More' : _icons[slug]!.$3,
              ),
          ],
        ),
      ),
    );
  }

  Widget _icon(String slug, bool selected, AppState state) {
    final spec = _icons[slug]!;
    final icon = Icon(selected ? spec.$2 : spec.$1);
    if (slug == 'cart') return Badge(isLabelVisible: state.cartCount > 0, label: Text('${state.cartCount}'), child: icon);
    if (slug == 'account' && !state.store) return const Icon(Icons.more_horiz);
    return icon;
  }
}
