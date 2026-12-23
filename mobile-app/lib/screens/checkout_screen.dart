import 'package:flutter/material.dart';

import '../api/client.dart';
import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import 'addresses_screen.dart';
import 'order_placed_screen.dart';
import 'payment.dart';

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  List<Address>? _addresses;
  Object? _error;
  String? _addressId;
  Map<String, dynamic>? _quote;
  Object? _quoteError;
  bool _quoting = false;
  String? _method;
  String? _prepayVia;
  final _notes = TextEditingController();
  bool _placing = false;
  int _quoteRequest = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadAddresses());
  }

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Address? get _address => _addresses?.where((a) => a.id == _addressId).firstOrNull;

  Future<void> _loadAddresses({String? select}) async {
    setState(() => _error = null);
    try {
      final list = await loadAddresses(AppScope.read(context));
      if (!mounted) return;
      setState(() {
        _addresses = list;
        final keep = select ?? _addressId;
        _addressId = list.any((a) => a.id == keep) ? keep : (list.where((a) => a.isDefault).firstOrNull ?? list.firstOrNull)?.id;
      });
      _loadQuote();
    } catch (error) {
      if (mounted) setState(() => _error = error);
    }
  }

  Future<void> _loadQuote() async {
    final address = _address;
    final request = ++_quoteRequest;
    setState(() {
      _quoting = true;
      _quoteError = null;
    });
    try {
      final data = asMap(await AppScope.read(context).api.post('checkout/quote', {'country_id': address?.countryId ?? '', 'state_id': address?.stateId ?? ''}));
      if (!mounted || request != _quoteRequest) return;
      final methods = asMapList(data['payments']).map(PaymentMethod.fromJson).toList();
      setState(() {
        _quote = data;
        _quoting = false;
        if (!methods.any((m) => m.id == _method && m.enough)) _method = methods.where((m) => m.enough).firstOrNull?.id;
        final online = asList(data['online']).map((e) => asStr(e)).toList();
        if (!online.contains(_prepayVia)) _prepayVia = online.firstOrNull;
      });
    } catch (error) {
      if (!mounted || request != _quoteRequest) return;
      setState(() {
        _quoteError = error;
        _quoting = false;
      });
    }
  }

  Future<void> _addAddress() async {
    final saved = await pushScreen<bool>('address', const AddressFormScreen());
    if (saved == true && mounted) {
      final before = _addresses?.map((a) => a.id).toSet() ?? {};
      final list = await loadAddresses(AppScope.read(context));
      final added = list.where((a) => !before.contains(a.id)).firstOrNull;
      await _loadAddresses(select: added?.id);
    }
  }

  Future<void> _place() async {
    final address = _address;
    if (address == null) {
      showMessage(context, 'Please add a delivery address.');
      return;
    }
    if (_method == null) {
      showMessage(context, 'Please choose how to pay.');
      return;
    }
    final state = AppScope.read(context);
    final codAdvance = asDouble(_quote?['codAdvance']);
    setState(() => _placing = true);
    try {
      final data = asMap(await state.api.post('checkout/place', {
        'address_id': address.id,
        'notes': _notes.text.trim(),
        'method': _method,
        'prepay_via': _method == 'cod' && codAdvance > 0 ? (_prepayVia ?? '') : '',
      }));
      final number = asStr(data['number']);
      final orderId = asStr(data['orderId']);
      state.setCartCount(0);
      if (!mounted) return;
      final outcome = await runPayment(context, orderId: orderId, payment: data['payment']);
      if (!mounted) return;
      await state.refreshStore();
      if (!mounted) return;
      Navigator.of(context).pushReplacement(screenRoute('order-placed', OrderPlacedScreen(number: number, outcome: outcome)));
    } on ApiException catch (error) {
      if (mounted) showMessage(context, error.message);
    } finally {
      if (mounted) setState(() => _placing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final state = AppScope.of(context);
    final addresses = _addresses;
    final quote = _quote;
    return Scaffold(
      appBar: AppBar(title: const Text('Checkout')),
      body: _error != null && addresses == null
          ? ErrorView(error: _error!, onRetry: _loadAddresses)
          : addresses == null
              ? const LoadingView()
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                  children: [
                    _title('Delivery address', action: TextButton.icon(onPressed: _addAddress, icon: const Icon(Icons.add, size: 18), label: const Text('Add'))),
                    if (addresses.isEmpty)
                      Card(
                        child: ListTile(
                          leading: const Icon(Icons.add_location_alt_outlined),
                          title: const Text('Add a delivery address'),
                          onTap: _addAddress,
                        ),
                      )
                    else
                      Card(
                        child: RadioGroup<String>(
                          groupValue: _addressId,
                          onChanged: (value) {
                            setState(() => _addressId = value);
                            _loadQuote();
                          },
                          child: Column(
                            children: [
                              for (final a in addresses)
                                RadioListTile<String>(
                                  value: a.id,
                                  title: Text(a.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                                  subtitle: Text('${a.summary}${a.phone.isEmpty ? '' : ' · ${a.phone}'}'),
                                ),
                            ],
                          ),
                        ),
                      ),
                    const SizedBox(height: 12),
                    if (_quoting && quote == null)
                      const LoadingView(padding: 24)
                    else if (_quoteError != null && quote == null)
                      ErrorView(error: _quoteError!, onRetry: _loadQuote)
                    else if (quote != null) ...[
                      _title('Order summary'),
                      _summary(quote, state, theme),
                      const SizedBox(height: 12),
                      _title('Payment'),
                      _payments(quote, state, theme),
                      const SizedBox(height: 12),
                      TextField(controller: _notes, decoration: const InputDecoration(labelText: 'Order notes (optional)'), maxLines: 3, minLines: 1),
                    ],
                  ],
                ),
      bottomNavigationBar: quote == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: FilledButton(
                  onPressed: _placing || _quoting || _address == null || _method == null ? null : _place,
                  child: _placing
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : Text('Place order · ${state.money(asDouble(quote['total']))}'),
                ),
              ),
            ),
    );
  }

  Widget _title(String text, {Widget? action}) => Padding(
        padding: const EdgeInsets.only(bottom: 6, top: 4),
        child: Row(children: [
          Expanded(child: Text(text, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
          ?action,
        ]),
      );

  Widget _summary(Map<String, dynamic> quote, AppState state, ThemeData theme) {
    final lines = asMapList(quote['lines']);
    final notices = asList(quote['notices']).map((e) => asStr(e)).where((e) => e.isNotEmpty);
    final coupon = asMap(quote['coupon']);
    Widget row(String label, String value, {bool bold = false, Color? color}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(children: [
            Expanded(child: Text(label, style: bold ? const TextStyle(fontWeight: FontWeight.w700, fontSize: 16) : null)),
            Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w500, fontSize: bold ? 16 : null, color: color)),
          ]),
        );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final line in lines)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(children: [
                  NetImage(asStrOrNull(line['image']), width: 44, height: 44, radius: BorderRadius.circular(8)),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(asStr(line['name']), maxLines: 1, overflow: TextOverflow.ellipsis),
                      Text('${asStr(line['variantName']).isEmpty ? '' : '${asStr(line['variantName'])} · '}Qty ${asInt(line['quantity'])}', style: theme.textTheme.bodySmall),
                    ]),
                  ),
                  Text(state.money(asDouble(line['total']))),
                ]),
              ),
            for (final notice in notices) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(notice, style: TextStyle(color: theme.colorScheme.error, fontSize: 12))),
            const Divider(height: 12),
            row('Subtotal', state.money(asDouble(quote['subtotal']))),
            if (asDouble(quote['discount']) > 0)
              row('Discount${coupon.isEmpty ? '' : ' (${asStr(coupon['code'])})'}', '-${state.money(asDouble(quote['discount']))}', color: Colors.green.shade600),
            if (asBool(quote['needsShipping'], true)) row('Shipping', asBool(quote['freeShipping']) || asDouble(quote['shipping']) == 0 ? 'Free' : state.money(asDouble(quote['shipping']))),
            if (asDouble(quote['tax']) > 0) row(asStrOrNull(quote['taxName']) ?? 'Tax', state.money(asDouble(quote['tax']))),
            const Divider(height: 16),
            row('Total', state.money(asDouble(quote['total'])), bold: true),
          ],
        ),
      ),
    );
  }

  Widget _payments(Map<String, dynamic> quote, AppState state, ThemeData theme) {
    final methods = asMapList(quote['payments']).map(PaymentMethod.fromJson).toList();
    final online = asList(quote['online']).map((e) => asStr(e)).where((e) => e.isNotEmpty).toList();
    final codAdvance = asDouble(quote['codAdvance']);
    if (methods.isEmpty) {
      return const Card(child: ListTile(leading: Icon(Icons.info_outline), title: Text('No payment methods are available right now.')));
    }
    IconData icon(String id) => switch (id) { 'cod' => Icons.payments_outlined, 'wallet' => Icons.account_balance_wallet_outlined, _ => Icons.credit_card };
    return Card(
      child: RadioGroup<String>(
        groupValue: _method,
        onChanged: (value) => setState(() => _method = value),
        child: Column(
          children: [
            for (final m in methods)
              RadioListTile<String>(
                value: m.id,
                enabled: m.enough,
                secondary: Icon(icon(m.id)),
                title: Text(m.name),
                subtitle: !m.enough
                    ? const Text('Not enough balance')
                    : (m.id == 'cod' && codAdvance > 0 ? Text('Pay ${state.money(codAdvance)} now, the rest on delivery') : null),
              ),
            if (_method == 'cod' && codAdvance > 0 && online.length > 1)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                child: DropdownButtonFormField<String>(
                  initialValue: _prepayVia,
                  decoration: const InputDecoration(labelText: 'Pay the advance with'),
                  items: [for (final id in online) DropdownMenuItem(value: id, child: Text(methods.where((m) => m.id == id).firstOrNull?.name ?? id))],
                  onChanged: (value) => setState(() => _prepayVia = value),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
