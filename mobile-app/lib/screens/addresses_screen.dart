import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';

Future<List<Address>> loadAddresses(AppState state) async => asMapList(await state.api.get('addresses')).map(Address.fromJson).toList();

/// The customer's address book.
class AddressesScreen extends StatefulWidget {
  const AddressesScreen({super.key});

  @override
  State<AddressesScreen> createState() => _AddressesScreenState();
}

class _AddressesScreenState extends State<AddressesScreen> {
  int _version = 0;

  Future<void> _edit([Address? address]) async {
    final saved = await pushScreen<bool>('address', AddressFormScreen(address: address));
    if (saved == true) setState(() => _version++);
  }

  Future<void> _delete(Address address) async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete this address?'),
        content: Text(address.summary),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Keep')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Delete')),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    final ok = await guard(context, () => AppScope.read(context).api.post('addresses/delete', {'id': address.id}));
    if (ok) setState(() => _version++);
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Addresses')),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _edit(), icon: const Icon(Icons.add), label: const Text('Add address')),
      body: Loader<List<Address>>(
        reloadKey: _version,
        load: () => loadAddresses(state),
        builder: (context, list, reload) {
          if (list.isEmpty) return const MessageView(icon: Icons.location_on_outlined, title: 'No addresses yet', message: 'Add an address for faster checkout.');
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
              children: [
                for (final address in list)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Card(
                      child: ListTile(
                        contentPadding: const EdgeInsets.fromLTRB(16, 8, 4, 8),
                        title: Row(children: [
                          Flexible(child: Text(address.name, style: const TextStyle(fontWeight: FontWeight.w600))),
                          if (address.isDefault) ...[const SizedBox(width: 8), const Chip(label: Text('Default'), visualDensity: VisualDensity.compact)],
                        ]),
                        subtitle: Text('${address.summary}${address.phone.isEmpty ? '' : '\n${address.phone}'}'),
                        isThreeLine: address.phone.isNotEmpty,
                        trailing: PopupMenuButton<String>(
                          onSelected: (value) => value == 'edit' ? _edit(address) : _delete(address),
                          itemBuilder: (_) => const [PopupMenuItem(value: 'edit', child: Text('Edit')), PopupMenuItem(value: 'delete', child: Text('Delete'))],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Add or edit an address, with country and state pickers.
class AddressFormScreen extends StatefulWidget {
  final Address? address;
  const AddressFormScreen({super.key, this.address});

  @override
  State<AddressFormScreen> createState() => _AddressFormScreenState();
}

class _AddressFormScreenState extends State<AddressFormScreen> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.address?.name ?? AppScope.read(context).customer?['name']?.toString() ?? '');
  late final _phone = TextEditingController(text: widget.address?.phone ?? AppScope.read(context).customer?['phone']?.toString() ?? '');
  late final _line1 = TextEditingController(text: widget.address?.line1 ?? '');
  late final _landmark = TextEditingController(text: widget.address?.landmark ?? '');
  late final _city = TextEditingController(text: widget.address?.city ?? '');
  late final _pincode = TextEditingController(text: widget.address?.pincode ?? '');
  List<Region> _countries = [];
  List<Region> _states = [];
  String? _country;
  String? _state;
  late bool _default = widget.address?.isDefault ?? false;
  bool _loadingRegions = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _country = asStrOrNull(widget.address?.countryId);
    _state = asStrOrNull(widget.address?.stateId);
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadCountries());
  }

  @override
  void dispose() {
    for (final c in [_name, _phone, _line1, _landmark, _city, _pincode]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadCountries() async {
    final api = AppScope.read(context).api;
    try {
      final list = asMapList(await api.get('regions/countries')).map(Region.fromJson).toList();
      if (!mounted) return;
      setState(() {
        _countries = list;
        if (_country == null && list.length == 1) _country = list.first.id;
        if (_country != null && !list.any((r) => r.id == _country)) _country = null;
        _loadingRegions = false;
      });
      if (_country != null) await _loadStates(_country!, keep: true);
    } catch (error) {
      if (mounted) {
        setState(() => _loadingRegions = false);
        showMessage(context, error);
      }
    }
  }

  Future<void> _loadStates(String country, {bool keep = false}) async {
    final api = AppScope.read(context).api;
    setState(() {
      _states = [];
      if (!keep) _state = null;
    });
    try {
      final list = asMapList(await api.get('regions/$country/children')).map(Region.fromJson).toList();
      if (!mounted) return;
      setState(() {
        _states = list;
        if (_state != null && !list.any((r) => r.id == _state)) _state = null;
      });
    } catch (_) {}
  }

  Future<void> _save() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() => _saving = true);
    final ok = await guard(context, () async {
      await AppScope.read(context).api.post('addresses', {
        'id': widget.address?.id ?? '',
        'name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'line1': _line1.text.trim(),
        'landmark': _landmark.text.trim(),
        'city': _city.text.trim(),
        'pincode': _pincode.text.trim(),
        'country_id': _country ?? '',
        'state_id': _state ?? '',
        'type': widget.address?.type ?? 'both',
        'is_default': _default,
      });
    });
    if (!mounted) return;
    setState(() => _saving = false);
    if (ok) Navigator.pop(context, true);
  }

  String? _needed(String? value) => (value ?? '').trim().isEmpty ? 'Required' : null;

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: 12);
    return Scaffold(
      appBar: AppBar(title: Text(widget.address == null ? 'New address' : 'Edit address')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextFormField(controller: _name, decoration: const InputDecoration(labelText: 'Full name'), validator: _needed, textCapitalization: TextCapitalization.words),
            gap,
            TextFormField(controller: _phone, decoration: const InputDecoration(labelText: 'Phone'), keyboardType: TextInputType.phone, validator: _needed),
            gap,
            TextFormField(controller: _line1, decoration: const InputDecoration(labelText: 'Address (house, street, area)'), validator: _needed, maxLines: 2, minLines: 1),
            gap,
            TextFormField(controller: _landmark, decoration: const InputDecoration(labelText: 'Landmark (optional)')),
            gap,
            Row(children: [
              Expanded(child: TextFormField(controller: _city, decoration: const InputDecoration(labelText: 'City'), validator: _needed)),
              const SizedBox(width: 12),
              Expanded(child: TextFormField(controller: _pincode, decoration: const InputDecoration(labelText: 'PIN / ZIP code'), validator: _needed)),
            ]),
            gap,
            if (_loadingRegions)
              const LinearProgressIndicator()
            else ...[
              DropdownButtonFormField<String>(
                key: ValueKey('country_$_country'),
                initialValue: _country,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Country'),
                items: [for (final r in _countries) DropdownMenuItem(value: r.id, child: Text(r.name))],
                validator: (value) => value == null ? 'Choose a country' : null,
                onChanged: (value) {
                  if (value == null) return;
                  setState(() => _country = value);
                  _loadStates(value);
                },
              ),
              gap,
              DropdownButtonFormField<String>(
                key: ValueKey('state_${_country}_${_states.length}_$_state'),
                initialValue: _state,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'State'),
                items: [for (final r in _states) DropdownMenuItem(value: r.id, child: Text(r.name))],
                validator: (value) => _states.isNotEmpty && value == null ? 'Choose a state' : null,
                onChanged: (value) => setState(() => _state = value),
              ),
            ],
            gap,
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Use as my default address'),
              value: _default,
              onChanged: (value) => setState(() => _default = value),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Save address'),
            ),
          ],
        ),
      ),
    );
  }
}
