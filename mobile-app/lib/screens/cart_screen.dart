import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import 'account_screen.dart';
import 'checkout_screen.dart';
import 'product_screen.dart';
import 'screen_sections.dart';

class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  CartView? _cart;
  Object? _error;
  bool _loading = true;
  final Set<String> _busy = {};
  final _coupon = TextEditingController();
  bool _couponBusy = false;
  int _refresh = 0;
  int? _seenCount;
  bool? _seenSignedIn;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final state = AppScope.of(context);
    if (_seenCount != state.cartCount || _seenSignedIn != state.signedIn) {
      final first = _seenCount == null;
      _seenCount = state.cartCount;
      _seenSignedIn = state.signedIn;
      if (first || _busy.isEmpty) _load();
    }
  }

  @override
  void dispose() {
    _coupon.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final state = AppScope.read(context);
    setState(() {
      _loading = _cart == null;
      _error = null;
    });
    try {
      final cart = CartView.fromJson(asMap(await state.api.get('cart')));
      if (!mounted) return;
      setState(() {
        _cart = cart;
        _loading = false;
      });
      _seenCount = cart.count;
      state.setCartCount(cart.count);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error;
        _loading = false;
      });
    }
  }

  Future<void> _setQuantity(CartLine line, int quantity) async {
    setState(() => _busy.add(line.variant));
    await guard(context, () async {
      await AppScope.read(context).api.post('cart/update', {'variant': line.variant, 'quantity': quantity});
    });
    if (!mounted) return;
    await _load();
    if (mounted) setState(() => _busy.remove(line.variant));
  }

  Future<void> _applyCoupon(String code) async {
    setState(() => _couponBusy = true);
    await guard(context, () async {
      final data = asMap(await AppScope.read(context).api.post('cart/coupon', {'code': code}));
      if (mounted) showMessage(context, asStr(data['message'], code.isEmpty ? 'Coupon removed.' : 'Coupon applied.'));
      _coupon.clear();
    });
    if (!mounted) return;
    await _load();
    if (mounted) setState(() => _couponBusy = false);
  }

  Future<void> _checkout() async {
    final state = AppScope.read(context);
    if (!state.signedIn) {
      final ok = await pushScreen<bool>('account', const SignInScreen(reason: 'Sign in to place your order.'));
      if (ok != true) return;
    }
    await pushScreen('checkout', const CheckoutScreen());
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final cart = _cart;
    return Scaffold(
      appBar: AppBar(title: Text(cart == null || cart.count == 0 ? 'Cart' : 'Cart (${cart.count})')),
      body: RefreshIndicator(
        onRefresh: () async {
          setState(() => _refresh++);
          await _load();
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            ScreenSections(slug: 'cart', refresh: _refresh),
            if (_loading)
              const LoadingView()
            else if (_error != null && cart == null)
              ErrorView(error: _error!, onRetry: _load)
            else if (cart == null || cart.lines.isEmpty)
              MessageView(
                icon: Icons.shopping_bag_outlined,
                title: 'Your cart is empty',
                message: 'Products you add will show up here.',
                actionLabel: 'Start shopping',
                onAction: () => openScreen('shop'),
              )
            else ...[
              for (final notice in cart.notices)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  child: Card(
                    color: Theme.of(context).colorScheme.errorContainer,
                    child: Padding(padding: const EdgeInsets.all(12), child: Text(notice, style: TextStyle(color: Theme.of(context).colorScheme.onErrorContainer))),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Column(children: [for (final line in cart.lines) _line(line, state)]),
              ),
              _couponCard(cart),
              _totals(cart, state),
            ],
          ],
        ),
      ),
      bottomNavigationBar: cart == null || cart.lines.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: FilledButton(
                  onPressed: _checkout,
                  child: Text('Checkout · ${state.money((cart.subtotal - cart.discount).clamp(0, double.infinity))}'),
                ),
              ),
            ),
    );
  }

  Widget _line(CartLine line, AppState state) {
    final theme = Theme.of(context);
    final busy = _busy.contains(line.variant);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                onTap: line.slug.isEmpty ? null : () => openScreen('product-details', arg: line.slug),
                child: NetImage(line.image, width: 80, height: 80, radius: BorderRadius.circular(10), icon: Icons.shopping_bag_outlined),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: Text(line.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyLarge?.copyWith(fontWeight: FontWeight.w500))),
                        InkWell(
                          onTap: busy ? null : () => _setQuantity(line, 0),
                          child: Padding(padding: const EdgeInsets.all(2), child: Icon(Icons.close, size: 18, color: theme.colorScheme.onSurfaceVariant)),
                        ),
                      ],
                    ),
                    if (line.variantName.isNotEmpty) Text(line.variantName, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(state.money(line.total), style: const TextStyle(fontWeight: FontWeight.w700)),
                              if (line.quantity > 1) Text('${state.money(line.unitPrice)} each', style: theme.textTheme.bodySmall),
                            ],
                          ),
                        ),
                        QuantityStepper(value: line.quantity, max: line.stock ?? 99, busy: busy, onChanged: (value) => _setQuantity(line, value)),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _couponCard(CartView cart) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: cart.coupon.isNotEmpty
              ? Row(
                  children: [
                    Icon(Icons.local_offer, color: theme.colorScheme.primary),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(cart.coupon, style: const TextStyle(fontWeight: FontWeight.w700)),
                          if (cart.couponLabel.isNotEmpty) Text(cart.couponLabel, style: theme.textTheme.bodySmall),
                          if (cart.couponMessage.isNotEmpty) Text(cart.couponMessage, style: TextStyle(color: theme.colorScheme.error, fontSize: 12)),
                        ],
                      ),
                    ),
                    TextButton(onPressed: _couponBusy ? null : () => _applyCoupon(''), child: const Text('Remove')),
                  ],
                )
              : Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _coupon,
                        textCapitalization: TextCapitalization.characters,
                        decoration: const InputDecoration(hintText: 'Coupon code', prefixIcon: Icon(Icons.local_offer_outlined), isDense: true),
                        onSubmitted: (value) => value.trim().isEmpty ? null : _applyCoupon(value.trim()),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton.tonal(
                      onPressed: _couponBusy
                          ? null
                          : () {
                              final code = _coupon.text.trim();
                              if (code.isNotEmpty) _applyCoupon(code);
                            },
                      child: const Text('Apply'),
                    ),
                  ],
                ),
        ),
      ),
    );
  }

  Widget _totals(CartView cart, AppState state) {
    final theme = Theme.of(context);
    Widget row(String label, String value, {bool bold = false, Color? color}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(
            children: [
              Expanded(child: Text(label, style: bold ? const TextStyle(fontWeight: FontWeight.w700, fontSize: 16) : null)),
              Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w500, fontSize: bold ? 16 : null, color: color)),
            ],
          ),
        );
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            children: [
              row('Subtotal', state.money(cart.subtotal)),
              if (cart.savings > 0) row('You save', state.money(cart.savings), color: Colors.green.shade600),
              if (cart.discount > 0) row('Coupon discount', '-${state.money(cart.discount)}', color: Colors.green.shade600),
              const Divider(height: 18),
              row('Total', state.money((cart.subtotal - cart.discount).clamp(0, double.infinity)), bold: true),
              Text('Shipping and tax are worked out at checkout.', style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            ],
          ),
        ),
      ),
    );
  }
}
