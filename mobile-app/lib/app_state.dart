import 'package:flutter/material.dart';

import 'api/client.dart';
import 'api/json.dart';
import 'api/models.dart';
import 'config.dart';

/// App-wide state: start-up info, store info, sign-in, cart badge and live preview content.
class AppState extends ChangeNotifier {
  final AppConfig config;
  final ApiClient api;

  AppState(this.config, this.api) {
    api.onAuthChanged = (_) {
      if (!api.signedIn) {
        customer = null;
        wishlist.clear();
      }
      notifyListeners();
    };
  }

  bool loading = true;
  String? loadError;
  late String appName = config.appName;
  late AppColors colors = config.colors;
  String? icon;
  bool store = true;
  String currencySymbol = '';
  List<ScreenInfo> screens = [];

  // Store start-up.
  String authMethod = 'email_password';
  List<PaymentMethod> payments = [];
  Map<String, dynamic>? customer;
  int cartCount = 0;
  String? logo;
  final Set<String> wishlist = {};

  // Live preview (web, inside the admin's iframe).
  bool previewMode = false;
  AppColors? previewColors;
  final Map<String, List<Map<String, dynamic>>> previewSections = {};
  int previewVersion = 0;

  /// The tab currently selected in the shell.
  String tabSlug = 'home';

  bool get signedIn => api.signedIn;
  AppColors get activeColors => previewColors ?? colors;

  String money(num value) {
    final fixed = value == value.roundToDouble() ? value.toStringAsFixed(0) : value.toStringAsFixed(2);
    final parts = fixed.split('.');
    final whole = parts[0].replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]},');
    return '$currencySymbol$whole${parts.length > 1 ? '.${parts[1]}' : ''}';
  }

  Future<void> start() async {
    loading = true;
    loadError = null;
    notifyListeners();
    await api.restore();
    try {
      final data = asMap(await api.get('mobile/app'));
      appName = asStrOrNull(data['name']) ?? config.appName;
      colors = AppColors.fromJson(data['colors'], config.colors);
      store = asBool(data['store'], true);
      currencySymbol = asStr(asMap(data['currency'])['symbol']);
      icon = asStrOrNull(data['icon']);
      screens = asMapList(data['screens']).map(ScreenInfo.fromJson).where((s) => s.slug.isNotEmpty).toList();
      if (store) await refreshStore();
    } on ApiException catch (error) {
      if (error.status == 404) {
        // An older server without the app endpoints: draw the store with default settings.
        await refreshStore();
      } else {
        loadError = error.message;
      }
    }
    loading = false;
    notifyListeners();
  }

  Future<void> refreshStore() async {
    if (!store) return;
    try {
      final data = asMap(await api.get('store'));
      authMethod = asStr(data['authMethod'], 'email_password');
      payments = asMapList(data['payments']).map(PaymentMethod.fromJson).toList();
      final customerJson = data['customer'];
      customer = customerJson is Map ? asMap(customerJson) : null;
      cartCount = asInt(data['cartCount']);
      logo = asStrOrNull(data['logo']);
      final symbol = asStr(asMap(data['currency'])['symbol']);
      if (symbol.isNotEmpty) currencySymbol = symbol;
      if (customer != null) await refreshWishlist(notify: false);
    } on ApiException catch (error) {
      // The store info is optional for drawing screens; a switched-off store hides store screens.
      if (error.code == 'store_off') store = false;
    }
    notifyListeners();
  }

  Future<void> refreshWishlist({bool notify = true}) async {
    if (!signedIn) return;
    try {
      final list = ProductCard.list(await api.get('wishlist'));
      wishlist
        ..clear()
        ..addAll(list.map((p) => p.id));
    } on ApiException catch (_) {}
    if (notify) notifyListeners();
  }

  void setCartCount(int count) {
    if (count == cartCount) return;
    cartCount = count;
    notifyListeners();
  }

  Future<void> refreshCartCount() async {
    if (!store) return;
    try {
      setCartCount(asInt(asMap(await api.get('cart'))['count']));
    } on ApiException catch (_) {}
  }

  /// Saves or removes a product; answers whether it is saved now.
  Future<bool> toggleWishlist(String productId) async {
    final data = asMap(await api.post('wishlist/toggle', {'product': productId}));
    final saved = asBool(data['saved'], !wishlist.contains(productId));
    if (saved) {
      wishlist.add(productId);
    } else {
      wishlist.remove(productId);
    }
    notifyListeners();
    return saved;
  }

  /// After a sign-in answer {token, customer}.
  Future<void> signedInWith(Object? data) async {
    final map = asMap(data);
    final token = asStr(map['token']);
    if (token.isNotEmpty) await api.setToken(token);
    final customerJson = map['customer'];
    if (customerJson is Map) customer = asMap(customerJson);
    await refreshStore();
  }

  Future<void> signOut() async {
    try {
      await api.post('auth/logout');
    } on ApiException catch (_) {}
    await api.setToken('');
    customer = null;
    wishlist.clear();
    await refreshStore();
  }

  void selectTab(String slug) {
    tabSlug = slug;
    notifyListeners();
  }

  void setPreview(String slug, List<Map<String, dynamic>> sections, Object? themeColor) {
    previewSections[slug] = sections;
    if (themeColor != null) previewColors = AppColors.fromJson(themeColor, colors);
    previewVersion++;
    notifyListeners();
  }

  void setPreviewColors(Object? themeColor) {
    if (themeColor == null) return;
    previewColors = AppColors.fromJson(themeColor, colors);
    notifyListeners();
  }
}

/// Gives every widget access to [AppState] and rebuilds dependants when it changes.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// Reads the state without listening for changes.
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
