import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import 'account_screen.dart';
import 'payment.dart';
import 'screen_sections.dart';

String statusLabel(String status) => status.isEmpty ? '' : status.split('_').map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}').join(' ');

Color statusColor(String status) => switch (status) {
      'delivered' || 'completed' || 'paid' => Colors.green.shade600,
      'cancelled' || 'failed' || 'refunded' || 'returned' => Colors.red.shade400,
      'shipped' || 'processing' || 'confirmed' => Colors.blue.shade600,
      _ => Colors.orange.shade700,
    };

class StatusChip extends StatelessWidget {
  final String status;
  const StatusChip(this.status, {super.key});

  @override
  Widget build(BuildContext context) {
    if (status.isEmpty) return const SizedBox.shrink();
    final color = statusColor(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(6)),
      child: Text(statusLabel(status), style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

/// "My Orders", newest first, with endless scrolling.
class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  final List<Map<String, dynamic>> _orders = [];
  int _page = 0;
  int _pages = 1;
  bool _loading = false;
  Object? _error;
  int _refresh = 0;
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.extentAfter < 400) _next();
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _reload());
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() {
      _orders.clear();
      _page = 0;
      _pages = 1;
      _error = null;
    });
    await _next();
  }

  Future<void> _next() async {
    final state = AppScope.read(context);
    if (!state.signedIn || _loading || _page >= _pages) return;
    setState(() => _loading = true);
    try {
      final page = Paged.fromJson(await state.api.get('orders', {'page': _page + 1, 'limit': 20}), (j) => j);
      if (!mounted) return;
      setState(() {
        _orders.addAll(page.items);
        _page = page.page;
        _pages = page.items.isEmpty ? page.page : page.pages;
      });
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('My Orders')),
      body: RefreshIndicator(
        onRefresh: () async {
          setState(() => _refresh++);
          await _reload();
        },
        child: ListView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            ScreenSections(slug: 'orders', refresh: _refresh),
            if (!state.signedIn)
              SignInPrompt(message: 'Sign in to see your orders.', onSignedIn: _reload)
            else if (_orders.isEmpty && _error != null)
              ErrorView(error: _error!, onRetry: _reload)
            else if (_orders.isEmpty && !_loading && _page > 0)
              MessageView(icon: Icons.receipt_long_outlined, title: 'No orders yet', message: 'Your orders will show up here.', actionLabel: 'Start shopping', onAction: () => openScreen('shop'))
            else
              for (final order in _orders)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  child: Card(
                    child: InkWell(
                      onTap: () async {
                        await pushScreen('orders', OrderDetailScreen(number: asStr(order['number'])));
                        if (mounted) _reload();
                      },
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Row(children: [
                          NetImage(asStrOrNull(order['image']), width: 60, height: 60, radius: BorderRadius.circular(10), icon: Icons.receipt_long_outlined),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text('#${asStr(order['number'])}', style: const TextStyle(fontWeight: FontWeight.w700)),
                              const SizedBox(height: 2),
                              Text('${formatDate(order['date'])} · ${asInt(order['items'])} item${asInt(order['items']) == 1 ? '' : 's'}', style: theme.textTheme.bodySmall),
                              const SizedBox(height: 6),
                              Wrap(spacing: 6, runSpacing: 4, children: [StatusChip(asStr(order['status'])), StatusChip(asStr(order['paymentStatus']))]),
                            ]),
                          ),
                          Text(_money(state, order), style: const TextStyle(fontWeight: FontWeight.w700)),
                        ]),
                      ),
                    ),
                  ),
                ),
            if (_loading) const LoadingView(padding: 24),
          ],
        ),
      ),
    );
  }
}

String _money(AppState state, Map<String, dynamic> order, [String key = 'total']) {
  final symbol = asStr(asMap(order['currency'])['symbol']);
  final value = asDouble(order[key]);
  if (symbol.isEmpty || symbol == state.currencySymbol) return state.money(value);
  return '$symbol${value.toStringAsFixed(2)}';
}

class OrderDetailScreen extends StatefulWidget {
  final String number;
  const OrderDetailScreen({super.key, required this.number});

  @override
  State<OrderDetailScreen> createState() => _OrderDetailScreenState();
}

class _OrderDetailScreenState extends State<OrderDetailScreen> {
  int _version = 0;
  bool _busy = false;

  Future<void> _cancel() async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this order?'),
        content: const Text('This cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Keep order')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Cancel order')),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    setState(() => _busy = true);
    final ok = await guard(context, () async {
      final data = asMap(await AppScope.read(context).api.post('orders/${Uri.encodeComponent(widget.number)}/cancel'));
      if (mounted) showMessage(context, asStr(data['message'], 'Order cancelled.'));
    });
    if (!mounted) return;
    setState(() {
      _busy = false;
      if (ok) _version++;
    });
  }

  Future<void> _pay() async {
    setState(() => _busy = true);
    try {
      final data = asMap(await AppScope.read(context).api.post('orders/${Uri.encodeComponent(widget.number)}/pay'));
      if (!mounted) return;
      final outcome = await runPayment(context, orderId: asStr(data['orderId']), payment: data['payment']);
      if (!mounted) return;
      showMessage(context, switch (outcome) {
        PaymentOutcome.paid => 'Payment received. Thank you!',
        PaymentOutcome.failed => 'The payment did not go through.',
        PaymentOutcome.cancelled => 'Payment cancelled.',
        _ => 'We will update the order once the payment is confirmed.',
      });
    } catch (error) {
      if (mounted) showMessage(context, error);
    }
    if (mounted) {
      setState(() {
        _busy = false;
        _version++;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text('Order #${widget.number}')),
      body: Loader<Map<String, dynamic>>(
        reloadKey: _version,
        load: () async => asMap(await state.api.get('orders/${Uri.encodeComponent(widget.number)}')),
        builder: (context, order, reload) {
          final lines = asMapList(order['lines']);
          final address = asMap(order['address']);
          final tracking = asMap(order['tracking']);
          final history = asMapList(order['history']);
          final payments = asMapList(order['payments']);
          Widget row(String label, String value, {bool bold = false}) => Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(children: [
                  Expanded(child: Text(label, style: bold ? const TextStyle(fontWeight: FontWeight.w700) : null)),
                  Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w500)),
                ]),
              );
          Widget card(String title, List<Widget> children) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      Text(title, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 8),
                      ...children,
                    ]),
                  ),
                ),
              );
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Row(children: [
                  Expanded(child: Text('Placed on ${formatDate(order['date'])}', style: theme.textTheme.bodyMedium)),
                  StatusChip(asStr(order['status'])),
                  const SizedBox(width: 6),
                  StatusChip(asStr(order['paymentStatus'])),
                ]),
                const SizedBox(height: 12),
                card('Items', [
                  for (final line in lines)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Row(children: [
                        NetImage(asStrOrNull(line['image']), width: 52, height: 52, radius: BorderRadius.circular(8)),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(asStr(line['name']), maxLines: 2, overflow: TextOverflow.ellipsis),
                            Text('${asStr(line['variantName']).isEmpty ? '' : '${asStr(line['variantName'])} · '}${asInt(line['quantity'])} × ${state.money(asDouble(line['unitPrice']))}',
                                style: theme.textTheme.bodySmall),
                          ]),
                        ),
                        Text(state.money(asDouble(line['total']))),
                      ]),
                    ),
                ]),
                card('Summary', [
                  row('Subtotal', _money(state, order, 'subtotal')),
                  if (asDouble(order['discount']) > 0) row('Discount${asStr(order['coupon']).isEmpty ? '' : ' (${asStr(order['coupon'])})'}', '-${_money(state, order, 'discount')}'),
                  row('Shipping', asDouble(order['shipping']) == 0 ? 'Free' : _money(state, order, 'shipping')),
                  if (asDouble(order['tax']) > 0) row('Tax', _money(state, order, 'tax')),
                  const Divider(height: 14),
                  row('Total', _money(state, order), bold: true),
                  if (asDouble(order['due']) > 0) row('Still to pay', _money(state, order, 'due')),
                  if (asStr(order['paymentMethod']).isNotEmpty) row('Payment method', statusLabel(asStr(order['paymentMethod']))),
                ]),
                if (address.isNotEmpty)
                  card('Delivery address', [
                    Text(asStr(address['name']), style: const TextStyle(fontWeight: FontWeight.w600)),
                    Text([address['line1'], address['landmark'], address['city'], address['state'], address['pincode'], address['country']].map((e) => asStr(e)).where((e) => e.isNotEmpty).join(', ')),
                    if (asStr(address['phone']).isNotEmpty) Text(asStr(address['phone'])),
                  ]),
                if (tracking.isNotEmpty)
                  card('Tracking', [
                    if (asStr(tracking['carrier']).isNotEmpty) Text(asStr(tracking['carrier'])),
                    SelectableText(asStr(tracking['number'])),
                    if (asStr(tracking['url']).isNotEmpty) TextButton(onPressed: () => openUrl(asStr(tracking['url']), title: 'Tracking'), child: const Text('Track shipment')),
                  ]),
                if (payments.isNotEmpty)
                  card('Payments', [
                    for (final p in payments)
                      row('${statusLabel(asStr(p['gateway']))} · ${statusLabel(asStr(p['status']))}', state.money(asDouble(p['amount']))),
                  ]),
                if (history.isNotEmpty)
                  card('History', [
                    for (final h in history.reversed)
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(Icons.circle, size: 10, color: statusColor(asStr(h['status']))),
                        title: Text(statusLabel(asStr(h['status']))),
                        subtitle: Text([asStr(h['note']), formatDate(h['at'])].where((e) => e.isNotEmpty).join(' · ')),
                      ),
                  ]),
                if (asBool(order['canPay']) || asBool(order['canCancel'])) ...[
                  const SizedBox(height: 4),
                  Row(children: [
                    if (asBool(order['canCancel'])) Expanded(child: OutlinedButton(onPressed: _busy ? null : _cancel, child: const Text('Cancel order'))),
                    if (asBool(order['canPay']) && asBool(order['canCancel'])) const SizedBox(width: 12),
                    if (asBool(order['canPay'])) Expanded(child: FilledButton(onPressed: _busy ? null : _pay, child: const Text('Pay now'))),
                  ]),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}
