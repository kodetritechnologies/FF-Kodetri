import 'package:flutter/material.dart';

import 'api/json.dart';
import 'app_state.dart';
import 'preview/bridge.dart' as bridge;
import 'screens/account_screen.dart';
import 'screens/blogs_screen.dart';
import 'screens/cart_screen.dart';
import 'screens/categories_screen.dart';
import 'screens/custom_page_screen.dart';
import 'screens/form_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/product_screen.dart';
import 'screens/shop_screen.dart';
import 'screens/webview_screen.dart';
import 'screens/wishlist_screen.dart';

final navigatorKey = GlobalKey<NavigatorState>();

/// Keeps the slugs of pushed screens, so the live preview knows what is showing.
class SlugObserver extends NavigatorObserver {
  final List<String?> _stack = [];

  String? get top {
    for (final name in _stack.reversed) {
      if (name != null && name != '/') return name;
    }
    return null;
  }

  int get depth => _stack.length;

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) => _stack.add(route.settings.name);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) => _remove(route);

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) => _remove(route);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) {
    if (oldRoute != null) _remove(oldRoute);
    if (newRoute != null) _stack.add(newRoute.settings.name);
  }

  void _remove(Route<dynamic> route) {
    final index = _stack.lastIndexOf(route.settings.name);
    if (index >= 0) _stack.removeAt(index);
  }
}

final slugObserver = SlugObserver();

/// The built-in screens of the app (same list as the admin panel).
const builtinScreens = ['home', 'categories', 'category-details', 'shop', 'search', 'product-details', 'cart', 'wishlist', 'orders', 'account', 'blogs'];
const storeScreens = {'categories', 'category-details', 'shop', 'search', 'product-details', 'cart', 'wishlist', 'orders'};

List<String> tabSlugs(AppState state) => state.store ? const ['home', 'categories', 'cart', 'wishlist', 'account'] : const ['home', 'blogs', 'account'];

/// The slug of the screen on top right now.
String currentSlug(AppState state) {
  final pushed = slugObserver.top;
  return pushed ?? state.tabSlug;
}

Route<T> screenRoute<T>(String slug, Widget page) => MaterialPageRoute<T>(settings: RouteSettings(name: slug), builder: (_) => page);

Future<T?> pushScreen<T>(String slug, Widget page) async {
  final navigator = navigatorKey.currentState;
  if (navigator == null) return null;
  return navigator.push<T>(screenRoute<T>(slug, page));
}

/// Opens a screen by its slug: tabs switch, built-in screens open natively, others are custom pages.
Future<void> openScreen(String rawSlug, {String? arg, Map<String, String>? query, String? title}) async {
  final context = navigatorKey.currentContext;
  final navigator = navigatorKey.currentState;
  if (context == null || navigator == null) return;
  final state = AppScope.read(context);
  final slug = rawSlug.trim().toLowerCase();
  if (slug.isEmpty) return;
  if (!state.store && storeScreens.contains(slug)) return;
  if (tabSlugs(state).contains(slug) && arg == null && query == null) {
    navigator.popUntil((route) => route.isFirst);
    state.selectTab(slug);
    return;
  }
  final Widget page = switch (slug) {
    'home' => const CustomPageScreen(slug: 'home'),
    'categories' => const CategoriesScreen(),
    'category-details' => ShopScreen(slug: 'category-details', category: arg, title: title, query: query),
    'shop' => ShopScreen(slug: 'shop', query: query, title: title),
    'search' => SearchScreen(placeholder: title),
    'product-details' => ProductScreen(slug: arg),
    'cart' => const CartScreen(),
    'wishlist' => const WishlistScreen(),
    'orders' => const OrdersScreen(),
    'account' => const AccountScreen(),
    'blogs' => const BlogsScreen(),
    _ when slug.startsWith('form/') => FormScreen(slug: slug.substring(5), title: title),
    _ => CustomPageScreen(slug: slug, title: title),
  };
  await navigator.push(screenRoute(slug, page));
}

/// Opens an address: inside the app on phones, in a new tab on the web.
Future<void> openUrl(String url, {String? title}) async {
  final context = navigatorKey.currentContext;
  if (context == null) return;
  final state = AppScope.read(context);
  var full = url.trim();
  if (full.isEmpty) return;
  if (full.startsWith('/')) full = '${state.config.apiBase}$full';
  if (bridge.kWebBridge) {
    bridge.openInBrowser(full);
    return;
  }
  await pushScreen('webview', WebViewScreen(url: full, title: title));
}

/// Follows a widget link {link_type, link:{value,label}}.
void openLink(Map<String, dynamic> item) {
  final type = asStr(item['link_type']);
  final link = asMap(item['link']);
  final value = asStr(link['value']).trim();
  final label = asStrOrNull(link['label']);
  if (value.isEmpty) return;
  switch (type) {
    case 'product':
      openScreen('product-details', arg: value);
    case 'category':
      openScreen('category-details', arg: value, title: label);
    case 'mobile_page':
      openScreen(value, title: label);
    case 'url':
      openUrl(value, title: label);
  }
}

bool hasLink(Map<String, dynamic> item) => asStr(item['link_type']).isNotEmpty && asStr(asMap(item['link'])['value']).isNotEmpty;
